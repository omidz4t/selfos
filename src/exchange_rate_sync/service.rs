//! Sync live + historical crypto/USD rates into `exchange_rates`, and
//! backfill `wallet_transactions.amount_usd` when a rate is available.

use std::collections::{HashMap, HashSet};

use chrono::NaiveDate;
use serde::Serialize;
use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::crypto_prices::{self, CRYPTO_USD_SYMBOLS};
use crate::entities::exchange_rate::{
    self, CreateExchangeRate, ExchangeRate, ExchangeRateListParams, UpdateExchangeRate,
};
use crate::error::AppResult;
use crate::types;

/// Max historical CoinGecko day lookups per refresh (rate-limit friendly).
const MAX_HISTORICAL_LOOKUPS: usize = 80;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CryptoRateSyncResult {
    pub updated: usize,
    pub created: usize,
    pub failed: usize,
    /// Historical day rates inserted for transaction dates.
    pub historical_created: usize,
    /// Historical day rates that already existed (skipped).
    pub historical_skipped: usize,
    /// Historical fetches that failed (provider / unknown symbol).
    pub historical_failed: usize,
    /// Wallet txs that received amount_usd from newly available rates.
    pub txs_repriced: usize,
    pub rate_date: String,
    pub rates: Vec<CryptoRateRow>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CryptoRateRow {
    pub symbol: String,
    pub rate: f64,
    pub action: String,
}

pub async fn sync_crypto_usd_rates(pool: &SqlitePool) -> AppResult<CryptoRateSyncResult> {
    let client = crypto_prices::http_client()?;
    let symbols: Vec<String> = CRYPTO_USD_SYMBOLS
        .iter()
        .map(|symbol| (*symbol).to_string())
        .collect();
    let prices = crypto_prices::fetch_usd_prices(&client, &symbols).await;
    let rate_date = UtcDate::today();

    let mut created = 0usize;
    let mut updated = 0usize;
    let mut failed = 0usize;
    let mut rates = Vec::new();

    for symbol in CRYPTO_USD_SYMBOLS {
        let Some(rate) = prices.get(*symbol).copied() else {
            failed += 1;
            continue;
        };

        let existing = exchange_rate::list(
            pool,
            &ExchangeRateListParams {
                from_currency: Some((*symbol).to_string()),
                to_currency: Some("USD".to_string()),
            },
        )
        .await?;

        // Prefer updating today's row for the pair; else create a new daily snapshot.
        let today_row = existing
            .iter()
            .find(|row| row.rate_date.starts_with(&rate_date));
        let action = if let Some(row) = today_row {
            exchange_rate::update(
                pool,
                &row.id,
                UpdateExchangeRate {
                    from_currency: None,
                    to_currency: None,
                    rate: Some(rate),
                    rate_date: Some(rate_date.clone()),
                    source: Some("coingecko".to_string()),
                    notes: Some("Auto-updated crypto rate".to_string()),
                },
            )
            .await?;
            updated += 1;
            "updated"
        } else {
            create_rate(
                pool,
                symbol,
                rate,
                &rate_date,
                "Auto-updated crypto rate",
            )
            .await?;
            created += 1;
            "created"
        };

        rates.push(CryptoRateRow {
            symbol: (*symbol).to_string(),
            rate,
            action: action.to_string(),
        });
    }

    let historical = backfill_historical_rates_for_transactions(pool, &client).await?;
    let txs_repriced = reprice_wallet_transactions_missing_usd(pool).await?;

    Ok(CryptoRateSyncResult {
        updated,
        created,
        failed,
        historical_created: historical.created,
        historical_skipped: historical.skipped,
        historical_failed: historical.failed,
        txs_repriced,
        rate_date,
        rates,
        message: format!(
            "Crypto rates: {created} created, {updated} updated, {failed} missing · \
             historical: {} new, {} already had, {} failed · \
             {txs_repriced} txs re-priced",
            historical.created, historical.skipped, historical.failed
        ),
    })
}

struct HistoricalBackfill {
    created: usize,
    skipped: usize,
    failed: usize,
}

/// For each wallet-tx (symbol, calendar day) that has no exchange_rates row,
/// fetch CoinGecko history and insert CRYPTO→USD for that day.
async fn backfill_historical_rates_for_transactions(
    pool: &SqlitePool,
    client: &reqwest::Client,
) -> AppResult<HistoricalBackfill> {
    let needed = collect_tx_rate_needs(pool).await?;
    if needed.is_empty() {
        return Ok(HistoricalBackfill {
            created: 0,
            skipped: 0,
            failed: 0,
        });
    }

    // Existing rate keys: "TRX|2026-01-02"
    let existing_keys = load_existing_rate_day_keys(pool).await?;

    let mut created = 0usize;
    let mut skipped = 0usize;
    let mut failed = 0usize;
    let mut lookups = 0usize;

    // Prefer dates that still have unpriced txs, then newest dates first.
    let mut ordered = needed;
    ordered.sort_by(|a, b| {
        b.priority
            .cmp(&a.priority)
            .then_with(|| b.date.cmp(&a.date))
            .then_with(|| a.symbol.cmp(&b.symbol))
    });

    for need in ordered {
        let day = need.date.format("%Y-%m-%d").to_string();
        let key = format!("{}|{day}", need.symbol);
        if existing_keys.contains(&key) {
            skipped += 1;
            continue;
        }
        if lookups >= MAX_HISTORICAL_LOOKUPS {
            failed += 1;
            continue;
        }
        lookups += 1;

        match crypto_prices::fetch_historical_usd_price(client, &need.symbol, need.date).await {
            Some(rate) if rate > 0.0 => {
                create_rate(
                    pool,
                    &need.symbol,
                    rate,
                    &day,
                    &format!(
                        "Historical rate for wallet txs on {day} (auto backfill)"
                    ),
                )
                .await?;
                created += 1;
            }
            _ => {
                failed += 1;
            }
        }
    }

    Ok(HistoricalBackfill {
        created,
        skipped,
        failed,
    })
}

#[derive(Debug, Clone)]
struct RateNeed {
    symbol: String,
    date: NaiveDate,
    /// Higher = more urgent (missing amount_usd on txs).
    priority: u8,
}

async fn collect_tx_rate_needs(pool: &SqlitePool) -> AppResult<Vec<RateNeed>> {
    let rows = sqlx::query(
        "SELECT asset_symbol, tx_timestamp, amount_usd, exchange_rate_usd
         FROM wallet_transactions
         WHERE tx_timestamp IS NOT NULL
           AND TRIM(tx_timestamp) != ''
           AND asset_symbol IS NOT NULL
           AND TRIM(asset_symbol) != ''",
    )
    .fetch_all(pool)
    .await?;

    let known: HashSet<&str> = CRYPTO_USD_SYMBOLS.iter().copied().collect();
    let mut best: HashMap<(String, NaiveDate), u8> = HashMap::new();

    for row in rows {
        let symbol: String = row.get::<String, _>("asset_symbol").trim().to_uppercase();
        if symbol.is_empty() || !known.contains(symbol.as_str()) {
            continue;
        }
        let ts: String = row.get("tx_timestamp");
        let Some(date) = crypto_prices::parse_tx_date(&ts) else {
            continue;
        };
        let amount_usd: Option<f64> = row.get("amount_usd");
        let exchange_rate_usd: Option<f64> = row.get("exchange_rate_usd");
        let missing_price = amount_usd.map(|v| v <= 0.0).unwrap_or(true)
            || exchange_rate_usd.map(|v| v <= 0.0).unwrap_or(true);
        let priority = if missing_price { 2 } else { 1 };
        let entry = best.entry((symbol, date)).or_insert(0);
        *entry = (*entry).max(priority);
    }

    Ok(best
        .into_iter()
        .map(|((symbol, date), priority)| RateNeed {
            symbol,
            date,
            priority,
        })
        .collect())
}

async fn load_existing_rate_day_keys(pool: &SqlitePool) -> AppResult<HashSet<String>> {
    let rows = sqlx::query(
        "SELECT from_currency, rate_date FROM exchange_rates WHERE to_currency = 'USD'",
    )
    .fetch_all(pool)
    .await?;

    let mut keys = HashSet::new();
    for row in rows {
        let symbol: String = row.get::<String, _>("from_currency").trim().to_uppercase();
        let rate_date: String = row.get("rate_date");
        let day = rate_date.trim().chars().take(10).collect::<String>();
        if symbol.is_empty() || day.len() < 10 {
            continue;
        }
        keys.insert(format!("{symbol}|{day}"));
    }
    Ok(keys)
}

/// Fill amount_usd / exchange_rate_usd for txs that still lack pricing, using
/// stored exchange_rates (today + historical day rows).
async fn reprice_wallet_transactions_missing_usd(pool: &SqlitePool) -> AppResult<usize> {
    let rate_rows = sqlx::query(
        "SELECT from_currency, rate, rate_date FROM exchange_rates WHERE to_currency = 'USD'",
    )
    .fetch_all(pool)
    .await?;

    // symbol -> (date_key -> rate), plus "latest" as max date
    let mut by_symbol_day: HashMap<String, HashMap<String, f64>> = HashMap::new();
    for row in rate_rows {
        let symbol: String = row.get::<String, _>("from_currency").trim().to_uppercase();
        let rate: f64 = row.get("rate");
        let rate_date: String = row.get("rate_date");
        if rate <= 0.0 {
            continue;
        }
        let day = rate_date.trim().chars().take(10).collect::<String>();
        if day.len() < 10 {
            continue;
        }
        by_symbol_day
            .entry(symbol)
            .or_default()
            .insert(day, rate);
    }

    let txs = sqlx::query(
        "SELECT id, asset_symbol, amount, tx_timestamp, amount_usd, exchange_rate_usd
         FROM wallet_transactions
         WHERE asset_symbol IS NOT NULL AND TRIM(asset_symbol) != ''
           AND amount IS NOT NULL AND TRIM(amount) != ''
           AND (
             amount_usd IS NULL OR amount_usd <= 0
             OR exchange_rate_usd IS NULL OR exchange_rate_usd <= 0
           )",
    )
    .fetch_all(pool)
    .await?;

    let mut repriced = 0usize;
    for row in txs {
        let id: String = row.get("id");
        let symbol: String = row.get::<String, _>("asset_symbol").trim().to_uppercase();
        let amount_raw: String = row.get("amount");
        let amount = amount_raw.replace(',', "").parse::<f64>().unwrap_or(0.0);
        if amount == 0.0 {
            continue;
        }
        let ts: Option<String> = row.get("tx_timestamp");
        let day = ts
            .as_deref()
            .and_then(crypto_prices::parse_tx_date)
            .map(|d| d.format("%Y-%m-%d").to_string());

        let Some(day_map) = by_symbol_day.get(&symbol) else {
            continue;
        };
        let rate = day
            .as_ref()
            .and_then(|d| day_map.get(d).copied())
            .or_else(|| {
                // nearest earlier day
                day.as_ref().and_then(|d| {
                    day_map
                        .iter()
                        .filter(|(k, _)| k.as_str() <= d.as_str())
                        .max_by(|a, b| a.0.cmp(b.0))
                        .map(|(_, r)| *r)
                })
            })
            .or_else(|| {
                day_map
                    .iter()
                    .max_by(|a, b| a.0.cmp(b.0))
                    .map(|(_, r)| *r)
            });

        let Some(rate) = rate.filter(|r| *r > 0.0) else {
            continue;
        };

        let amount_usd = amount * rate;
        sqlx::query(
            "UPDATE wallet_transactions
             SET amount_usd = ?,
                 exchange_rate_usd = ?,
                 updated_at = datetime('now')
             WHERE id = ?",
        )
        .bind(amount_usd)
        .bind(rate)
        .bind(&id)
        .execute(pool)
        .await?;
        repriced += 1;
    }

    Ok(repriced)
}

async fn create_rate(
    pool: &SqlitePool,
    symbol: &str,
    rate: f64,
    rate_date: &str,
    notes: &str,
) -> AppResult<ExchangeRate> {
    exchange_rate::create(
        pool,
        CreateExchangeRate {
            from_currency: symbol.to_string(),
            to_currency: "USD".to_string(),
            rate,
            rate_date: rate_date.to_string(),
            source: Some("coingecko".to_string()),
            notes: Some(notes.to_string()),
        },
    )
    .await
}

struct UtcDate;

impl UtcDate {
    fn today() -> String {
        types::now()[..10.min(types::now().len())].to_string()
    }
}
