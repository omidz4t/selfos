//! Live / historical crypto USD prices (CoinGecko public API).

use std::collections::{HashMap, HashSet};

use chrono::{Datelike, NaiveDate, TimeZone, Utc};
use serde_json::Value;

use crate::error::{AppError, AppResult};

pub fn coingecko_id(symbol: &str) -> Option<&'static str> {
    match symbol.trim().to_uppercase().as_str() {
        "BTC" => Some("bitcoin"),
        "BCH" => Some("bitcoin-cash"),
        "ETH" => Some("ethereum"),
        "SOL" => Some("solana"),
        "BNB" => Some("binancecoin"),
        "POL" | "MATIC" => Some("matic-network"),
        "AVAX" => Some("avalanche-2"),
        "TRX" => Some("tron"),
        "TON" => Some("the-open-network"),
        "SUI" => Some("sui"),
        "ATOM" => Some("cosmos"),
        "NEAR" => Some("near"),
        "LTC" => Some("litecoin"),
        "DOGE" => Some("dogecoin"),
        "USDT" => Some("tether"),
        "USDC" => Some("usd-coin"),
        "DAI" => Some("dai"),
        "XRP" => Some("ripple"),
        "ADA" => Some("cardano"),
        "DOT" => Some("polkadot"),
        "LINK" => Some("chainlink"),
        _ => None,
    }
}

/// Symbols we can auto-refresh into `exchange_rates`.
pub const CRYPTO_USD_SYMBOLS: &[&str] = &[
    "BTC", "BCH", "ETH", "SOL", "BNB", "POL", "AVAX", "TRX", "TON", "SUI", "ATOM", "NEAR", "LTC",
    "DOGE", "USDT", "USDC", "XRP", "ADA", "DOT", "LINK",
];

pub fn http_client() -> AppResult<reqwest::Client> {
    reqwest::Client::builder()
        .user_agent("SelfOS-crypto-prices/0.1")
        .timeout(std::time::Duration::from_secs(45))
        .build()
        .map_err(|error| AppError::BadRequest(error.to_string()))
}

pub async fn fetch_usd_prices(
    client: &reqwest::Client,
    symbols: &[String],
) -> HashMap<String, f64> {
    let mut out = HashMap::new();
    for symbol in symbols {
        let upper = symbol.to_uppercase();
        if matches!(upper.as_str(), "USD" | "USDT" | "USDC" | "DAI") {
            out.insert(upper, 1.0);
        }
    }

    let mut ids: Vec<&str> = Vec::new();
    let mut id_to_symbol: HashMap<&str, String> = HashMap::new();
    for symbol in symbols {
        let upper = symbol.to_uppercase();
        if out.contains_key(&upper) {
            continue;
        }
        if let Some(id) = coingecko_id(&upper) {
            ids.push(id);
            id_to_symbol.insert(id, upper);
        }
    }
    if ids.is_empty() {
        return out;
    }
    ids.sort();
    ids.dedup();

    let url = format!(
        "https://api.coingecko.com/api/v3/simple/price?ids={}&vs_currencies=usd",
        ids.join(",")
    );
    let Ok(response) = client.get(&url).send().await else {
        return out;
    };
    if !response.status().is_success() {
        return out;
    }
    let Ok(body) = response.json::<Value>().await else {
        return out;
    };
    if let Some(obj) = body.as_object() {
        for (id, payload) in obj {
            if let Some(symbol) = id_to_symbol.get(id.as_str()) {
                if let Some(price) = payload.get("usd").and_then(Value::as_f64) {
                    if price > 0.0 {
                        out.insert(symbol.clone(), price);
                    }
                }
            }
        }
    }
    out
}

/// Parse tx timestamp into a calendar date (UTC) for historical pricing.
pub fn parse_tx_date(tx_timestamp: &str) -> Option<NaiveDate> {
    let trimmed = tx_timestamp.trim();
    if trimmed.is_empty() {
        return None;
    }
    if let Ok(dt) = chrono::DateTime::parse_from_rfc3339(trimmed) {
        return Some(dt.with_timezone(&Utc).date_naive());
    }
    if let Ok(n) = trimmed.parse::<i64>() {
        let secs = if n > 1_000_000_000_000 {
            n / 1000
        } else {
            n
        };
        return Utc
            .timestamp_opt(secs, 0)
            .single()
            .map(|dt| dt.date_naive());
    }
    // YYYY-MM-DD
    NaiveDate::parse_from_str(&trimmed[..trimmed.len().min(10)], "%Y-%m-%d").ok()
}

fn history_date_param(date: NaiveDate) -> String {
    format!(
        "{:02}-{:02}-{:04}",
        date.day(),
        date.month(),
        date.year()
    )
}

/// Historical USD price for one asset on one day (CoinGecko free history endpoint).
pub async fn fetch_historical_usd_price(
    client: &reqwest::Client,
    symbol: &str,
    date: NaiveDate,
) -> Option<f64> {
    let upper = symbol.to_uppercase();
    if matches!(upper.as_str(), "USD" | "USDT" | "USDC" | "DAI") {
        return Some(1.0);
    }
    let id = coingecko_id(&upper)?;
    // Free API is rate-limited; small delay helps batch callers.
    tokio::time::sleep(std::time::Duration::from_millis(250)).await;
    let url = format!(
        "https://api.coingecko.com/api/v3/coins/{id}/history?date={}&localization=false",
        history_date_param(date)
    );
    let response = client.get(&url).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    let body: Value = response.json().await.ok()?;
    body.pointer("/market_data/current_price/usd")
        .and_then(Value::as_f64)
        .filter(|price| *price > 0.0)
}

/// Resolve prices for (symbol, date) pairs. Uses current price when history fails.
pub async fn resolve_prices_for_transactions(
    client: &reqwest::Client,
    items: &[(String, Option<String>)], // (symbol, optional tx_timestamp)
) -> HashMap<(String, Option<NaiveDate>), f64> {
    let mut symbols: HashSet<String> = HashSet::new();
    let mut dated: HashSet<(String, NaiveDate)> = HashSet::new();
    for (symbol, ts) in items {
        let upper = symbol.to_uppercase();
        symbols.insert(upper.clone());
        if let Some(ts) = ts {
            if let Some(date) = parse_tx_date(ts) {
                dated.insert((upper, date));
            }
        }
    }

    let symbol_list: Vec<String> = symbols.into_iter().collect();
    let current = fetch_usd_prices(client, &symbol_list).await;

    let mut out: HashMap<(String, Option<NaiveDate>), f64> = HashMap::new();
    for (symbol, price) in &current {
        out.insert((symbol.clone(), None), *price);
    }

    // Cap historical lookups to avoid long free-API stalls (sync-crypto does its own backfill).
    let mut historical_done = 0usize;
    const MAX_HISTORICAL: usize = 60;
    for (symbol, date) in dated {
        if historical_done >= MAX_HISTORICAL {
            if let Some(price) = current.get(&symbol) {
                out.insert((symbol, Some(date)), *price);
            }
            continue;
        }
        if let Some(price) = fetch_historical_usd_price(client, &symbol, date).await {
            out.insert((symbol.clone(), Some(date)), price);
            historical_done += 1;
        } else if let Some(price) = current.get(&symbol) {
            out.insert((symbol, Some(date)), *price);
        }
    }

    out
}

pub fn price_for(
    prices: &HashMap<(String, Option<NaiveDate>), f64>,
    symbol: &str,
    tx_timestamp: Option<&str>,
) -> Option<f64> {
    let upper = symbol.to_uppercase();
    if let Some(ts) = tx_timestamp {
        if let Some(date) = parse_tx_date(ts) {
            if let Some(price) = prices.get(&(upper.clone(), Some(date))) {
                return Some(*price);
            }
        }
    }
    prices.get(&(upper, None)).copied()
}
