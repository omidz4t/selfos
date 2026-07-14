//! Fetch and upsert wallet transaction history.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::SqlitePool;
use utoipa::ToSchema;

use crate::crypto_prices;
use crate::entities::wallet::{self, UpdateWallet, Wallet};
use crate::entities::wallet_transaction::{
    self, CreateWalletTransaction, WalletTransaction, WalletTransactionListParams,
};
use crate::error::{AppError, AppResult};
use crate::wallet_networks;

pub const DIRECTIONS: &[&str] = &["in", "out", "self", "unknown"];
pub const TX_STATUSES: &[&str] = &["confirmed", "pending", "failed"];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum TxDirection {
    In,
    Out,
    Self_,
    Unknown,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum TxStatus {
    Confirmed,
    Pending,
    Failed,
}

pub fn validated_direction(value: &str) -> AppResult<String> {
    let normalized = value.trim().to_lowercase();
    let normalized = match normalized.as_str() {
        "self_" => "self".to_string(),
        other => other.to_string(),
    };
    if DIRECTIONS.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(AppError::BadRequest(format!(
            "invalid tx direction `{value}` (expected: {})",
            DIRECTIONS.join(", ")
        )))
    }
}

pub fn validated_tx_status(value: &str) -> AppResult<String> {
    let normalized = value.trim().to_lowercase();
    if TX_STATUSES.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(AppError::BadRequest(format!(
            "invalid tx status `{value}` (expected: {})",
            TX_STATUSES.join(", ")
        )))
    }
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct SyncWalletResult {
    pub wallet_id: String,
    pub network: String,
    pub address: String,
    pub imported: usize,
    pub updated: usize,
    pub skipped: usize,
    pub native_balance: Option<String>,
    pub native_symbol: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone)]
struct FetchedTx {
    tx_hash: String,
    direction: String,
    amount: String,
    asset_symbol: String,
    amount_usd: Option<f64>,
    exchange_rate_usd: Option<f64>,
    asset_contract: Option<String>,
    from_address: Option<String>,
    to_address: Option<String>,
    fee_amount: Option<String>,
    status: String,
    block_height: Option<i64>,
    tx_timestamp: Option<String>,
    explorer_url: String,
    raw_json: Option<String>,
}

#[derive(Debug, Clone)]
struct FetchResult {
    balance: Option<String>,
    symbol: String,
    transactions: Vec<FetchedTx>,
}

/// Create or link a wallet from a person's primary `wallet_network` + `wallet_address`.
pub async fn ensure_wallet_for_person(
    pool: &SqlitePool,
    person_id: &str,
) -> AppResult<Option<Wallet>> {
    let person = crate::entities::person::find_by_id(pool, person_id).await?;
    let network_raw = person
        .wallet_network
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let address_raw = person
        .wallet_address
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    let (Some(network_raw), Some(address_raw)) = (network_raw, address_raw) else {
        return Ok(None);
    };

    let network = wallet_networks::validated(network_raw)?;
    let address = address_raw.to_string();
    wallet_networks::validate_address_shape(&network, &address)?;

    let existing = wallet::list(
        pool,
        &crate::entities::wallet::WalletListParams {
            network: Some(network.clone()),
            person_id: None,
            is_active: None,
        },
    )
    .await?;

    if let Some(found) = existing
        .into_iter()
        .find(|row| row.address.eq_ignore_ascii_case(&address))
    {
        if found.person_id != person_id {
            let updated = wallet::update(
                pool,
                &found.id,
                UpdateWallet {
                    name: None,
                    network: None,
                    address: None,
                    person_id: Some(person_id.to_string()),
                    is_active: None,
                    native_balance: None,
                    native_symbol: None,
                    last_synced_at: None,
                    explorer_url: None,
                    notes: None,
                },
            )
            .await?;
            return Ok(Some(updated));
        }
        return Ok(Some(found));
    }

    let explorer = wallet_networks::explorer_address_url(&network, &address);
    let name = format!(
        "{} · {}",
        person.full_name,
        wallet_networks::native_symbol(&network)
    );
    let created = wallet::create(
        pool,
        crate::entities::wallet::CreateWallet {
            name,
            network,
            address,
            person_id: Some(person_id.to_string()),
            is_active: Some(true),
            native_balance: None,
            native_symbol: Some(wallet_networks::native_symbol(network_raw).to_string()),
            last_synced_at: None,
            explorer_url: if explorer.is_empty() {
                None
            } else {
                Some(explorer)
            },
            notes: Some(format!("Linked from person {}", person.full_name)),
        },
    )
    .await?;
    Ok(Some(created))
}

pub async fn sync_wallet(pool: &SqlitePool, wallet_id: &str) -> AppResult<SyncWalletResult> {
    let wallet = wallet::find_by_id(pool, wallet_id).await?;
    let network = wallet_networks::validated(&wallet.network)?;
    wallet_networks::validate_address_shape(&network, &wallet.address)?;

    let client = reqwest::Client::builder()
        .user_agent("SelfOS-wallet-sync/0.1")
        .timeout(std::time::Duration::from_secs(45))
        .build()
        .map_err(|error| AppError::BadRequest(error.to_string()))?;

    let fetched = match network.as_str() {
        wallet_networks::BITCOIN => fetch_bitcoin(&client, &wallet).await?,
        wallet_networks::BITCOIN_CASH => fetch_bitcoin_cash(&client, &wallet).await?,
        wallet_networks::ETHEREUM
        | wallet_networks::POLYGON
        | wallet_networks::ARBITRUM
        | wallet_networks::OPTIMISM
        | wallet_networks::BASE
        | wallet_networks::BSC
        | wallet_networks::AVALANCHE => fetch_evm_blockscout(&client, &wallet, &network).await?,
        wallet_networks::SOLANA => fetch_solana(&client, &wallet).await?,
        wallet_networks::TRON => fetch_tron(&client, &wallet).await?,
        wallet_networks::TON => fetch_ton(&client, &wallet).await?,
        other => {
            return Err(AppError::BadRequest(format!(
                "history sync is not implemented yet for network `{other}` — you can still add transactions manually"
            )));
        }
    };

    let existing = wallet_transaction::list(
        pool,
        &WalletTransactionListParams {
            wallet_id: Some(wallet_id.to_string()),
            person_id: None,
            payout_id: None,
            direction: None,
            status: None,
        },
    )
    .await?;

    let mut transactions = fetched.transactions;
    enrich_usd_values(&client, &mut transactions).await;

    let mut imported = 0usize;
    let mut updated = 0usize;
    let mut skipped = 0usize;

    for tx in &transactions {
        match upsert_tx(pool, &wallet, tx, &existing).await? {
            UpsertKind::Created => imported += 1,
            UpsertKind::Updated => updated += 1,
            UpsertKind::Skipped => skipped += 1,
        }
    }

    // Reclassify any leftover `unknown` rows (e.g. older syncs with hex addresses).
    if network == wallet_networks::TRON {
        let fixed = reclassify_tron_unknowns(pool, &wallet).await?;
        updated += fixed;
    }

    let symbol = fetched.symbol;
    let now = crate::types::now();
    let explorer = wallet_networks::explorer_address_url(&network, &wallet.address);
    wallet::update(
        pool,
        wallet_id,
        UpdateWallet {
            name: None,
            network: None,
            address: None,
            person_id: None,
            is_active: None,
            native_balance: fetched.balance.clone(),
            native_symbol: Some(symbol.clone()),
            last_synced_at: Some(now),
            explorer_url: if explorer.is_empty() {
                None
            } else {
                Some(explorer)
            },
            notes: None,
        },
    )
    .await?;

    Ok(SyncWalletResult {
        wallet_id: wallet_id.to_string(),
        network,
        address: wallet.address,
        imported,
        updated,
        skipped,
        native_balance: fetched.balance,
        native_symbol: Some(symbol),
        message: format!("Synced history: {imported} new, {updated} updated, {skipped} unchanged"),
    })
}

enum UpsertKind {
    Created,
    Updated,
    Skipped,
}

async fn upsert_tx(
    pool: &SqlitePool,
    wallet: &Wallet,
    tx: &FetchedTx,
    existing: &[WalletTransaction],
) -> AppResult<UpsertKind> {
    // Prefer exact match; otherwise same hash+symbol so we can upgrade
    // direction from `unknown` → in/out (and refresh amount formatting) without
    // creating duplicate rows under the unique (hash, symbol, direction, amount) key.
    let found = existing
        .iter()
        .find(|row| {
            row.tx_hash == tx.tx_hash
                && row.asset_symbol == tx.asset_symbol
                && row.direction == tx.direction
                && row.amount == tx.amount
        })
        .or_else(|| {
            existing.iter().find(|row| {
                row.tx_hash == tx.tx_hash && row.asset_symbol == tx.asset_symbol
            })
        });

    if let Some(found) = found {
        // Preserve historical USD (at-tx valuation) once written; fill only if missing.
        let has_notes = found
            .notes
            .as_deref()
            .map(str::trim)
            .filter(|v| !v.is_empty())
            .is_some();
        let needs_usd = found.amount_usd.is_none() || found.exchange_rate_usd.is_none();
        let needs_direction =
            found.direction != tx.direction && !tx.direction.is_empty();
        let needs_addresses = found.from_address.is_none()
            || found.to_address.is_none()
            || found
                .from_address
                .as_deref()
                .is_some_and(|a| a.starts_with("41") && a.len() == 42);
        if has_notes && !needs_usd && !needs_direction && !needs_addresses && found.explorer_url.is_some()
        {
            return Ok(UpsertKind::Skipped);
        }
        let amount_usd = if found.amount_usd.is_none() {
            tx.amount_usd
        } else {
            None
        };
        let exchange_rate_usd = if found.exchange_rate_usd.is_none() {
            tx.exchange_rate_usd
        } else {
            None
        };
        wallet_transaction::update(
            pool,
            &found.id,
            crate::entities::wallet_transaction::UpdateWalletTransaction {
                wallet_id: None,
                person_id: None,
                payout_id: None,
                tx_hash: None,
                direction: if has_notes {
                    None
                } else {
                    Some(tx.direction.clone())
                },
                amount: if has_notes {
                    None
                } else {
                    Some(tx.amount.clone())
                },
                asset_symbol: if has_notes {
                    None
                } else {
                    Some(tx.asset_symbol.clone())
                },
                amount_usd,
                exchange_rate_usd,
                asset_contract: if has_notes {
                    None
                } else {
                    tx.asset_contract.clone()
                },
                from_address: if has_notes {
                    None
                } else {
                    tx.from_address.clone()
                },
                to_address: if has_notes {
                    None
                } else {
                    tx.to_address.clone()
                },
                fee_amount: if has_notes {
                    None
                } else {
                    tx.fee_amount.clone()
                },
                status: if has_notes {
                    None
                } else {
                    Some(tx.status.clone())
                },
                block_height: if has_notes { None } else { tx.block_height },
                tx_timestamp: if has_notes {
                    None
                } else {
                    tx.tx_timestamp.clone()
                },
                explorer_url: Some(tx.explorer_url.clone()),
                notes: None,
                category: None,
                // Never overwrite user spam/scam ignore flags on re-sync.
                ignored: None,
                raw_json: if has_notes { None } else { tx.raw_json.clone() },
            },
        )
        .await?;

        // Drop stale duplicates from earlier syncs (e.g. direction was `unknown`
        // and a second row was created once direction was fixed).
        for dup in existing.iter().filter(|row| {
            row.id != found.id
                && row.tx_hash == tx.tx_hash
                && row.asset_symbol == tx.asset_symbol
        }) {
            let _ = wallet_transaction::delete(pool, &dup.id).await;
        }

        return Ok(UpsertKind::Updated);
    }

    wallet_transaction::create(
        pool,
        CreateWalletTransaction {
            wallet_id: wallet.id.clone(),
            person_id: Some(wallet.person_id.clone()),
            payout_id: None,
            tx_hash: tx.tx_hash.clone(),
            direction: Some(tx.direction.clone()),
            amount: tx.amount.clone(),
            asset_symbol: Some(tx.asset_symbol.clone()),
            amount_usd: tx.amount_usd,
            exchange_rate_usd: tx.exchange_rate_usd,
            asset_contract: tx.asset_contract.clone(),
            from_address: tx.from_address.clone(),
            to_address: tx.to_address.clone(),
            fee_amount: tx.fee_amount.clone(),
            status: Some(tx.status.clone()),
            block_height: tx.block_height,
            tx_timestamp: tx.tx_timestamp.clone(),
            explorer_url: Some(tx.explorer_url.clone()),
            notes: None,
            category: None,
            ignored: Some(false),
            raw_json: tx.raw_json.clone(),
        },
    )
    .await?;
    Ok(UpsertKind::Created)
}

/// Value assets at the **transaction date** (historical CoinGecko when available).
/// Re-sync must not overwrite existing amount_usd — see upsert_tx.
async fn enrich_usd_values(client: &reqwest::Client, transactions: &mut [FetchedTx]) {
    let items: Vec<(String, Option<String>)> = transactions
        .iter()
        .map(|tx| (tx.asset_symbol.clone(), tx.tx_timestamp.clone()))
        .collect();
    let prices = crypto_prices::resolve_prices_for_transactions(client, &items).await;
    for tx in transactions.iter_mut() {
        let Some(rate) =
            crypto_prices::price_for(&prices, &tx.asset_symbol, tx.tx_timestamp.as_deref())
        else {
            continue;
        };
        let amount = tx.amount.replace(',', "").parse::<f64>().unwrap_or(0.0);
        tx.exchange_rate_usd = Some(rate);
        tx.amount_usd = Some(amount * rate);
    }
}

async fn fetch_bitcoin(client: &reqwest::Client, wallet: &Wallet) -> AppResult<FetchResult> {
    let address = wallet.address.trim();
    let url = format!("https://blockstream.info/api/address/{address}/txs");
    let response = client
        .get(&url)
        .send()
        .await
        .map_err(|error| AppError::BadRequest(format!("bitcoin fetch failed: {error}")))?;
    if !response.status().is_success() {
        return Err(AppError::BadRequest(format!(
            "bitcoin explorer returned HTTP {}",
            response.status()
        )));
    }
    let body: Value = response
        .json()
        .await
        .map_err(|error| AppError::BadRequest(format!("bitcoin JSON parse failed: {error}")))?;
    let list = body
        .as_array()
        .ok_or_else(|| AppError::BadRequest("unexpected bitcoin response".into()))?;

    let mut transactions = Vec::new();
    for item in list.iter().take(50) {
        let txid = item
            .get("txid")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        if txid.is_empty() {
            continue;
        }
        let status = item.get("status").cloned().unwrap_or(Value::Null);
        let confirmed = status
            .get("confirmed")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        let block_height = status.get("block_height").and_then(Value::as_i64);
        let block_time = status.get("block_time").and_then(Value::as_i64);
        let tx_timestamp = block_time.map(|ts| {
            chrono::DateTime::from_timestamp(ts, 0)
                .map(|dt| dt.to_rfc3339())
                .unwrap_or_else(|| ts.to_string())
        });

        let mut received = 0i64;
        let mut sent = 0i64;
        if let Some(vouts) = item.get("vout").and_then(Value::as_array) {
            for vout in vouts {
                let script = vout.get("scriptpubkey_address").and_then(Value::as_str);
                let value = vout.get("value").and_then(Value::as_i64).unwrap_or(0);
                if script == Some(address) {
                    received += value;
                }
            }
        }
        if let Some(vins) = item.get("vin").and_then(Value::as_array) {
            for vin in vins {
                let prev = vin.get("prevout");
                let script = prev
                    .and_then(|p| p.get("scriptpubkey_address"))
                    .and_then(Value::as_str);
                let value = prev
                    .and_then(|p| p.get("value"))
                    .and_then(Value::as_i64)
                    .unwrap_or(0);
                if script == Some(address) {
                    sent += value;
                }
            }
        }

        let (direction, amount_sats) = if received > 0 && sent == 0 {
            ("in", received)
        } else if sent > 0 && received == 0 {
            ("out", sent)
        } else if received > 0 || sent > 0 {
            if received >= sent {
                ("in", received.saturating_sub(sent))
            } else {
                ("out", sent.saturating_sub(received))
            }
        } else {
            ("unknown", 0)
        };

        let amount = format!("{:.8}", amount_sats as f64 / 100_000_000.0);
        transactions.push(FetchedTx {
            tx_hash: txid.clone(),
            direction: direction.to_string(),
            amount,
            asset_symbol: "BTC".into(),
            amount_usd: None,
            exchange_rate_usd: None,
            asset_contract: None,
            from_address: None,
            to_address: None,
            fee_amount: item
                .get("fee")
                .and_then(Value::as_i64)
                .map(|fee| format!("{:.8}", fee as f64 / 100_000_000.0)),
            status: if confirmed {
                "confirmed".into()
            } else {
                "pending".into()
            },
            block_height,
            tx_timestamp,
            explorer_url: wallet_networks::explorer_tx_url(wallet_networks::BITCOIN, &txid),
            raw_json: Some(item.to_string()),
        });
    }

    // Balance
    let bal_url = format!("https://blockstream.info/api/address/{address}");
    let bal_resp = client.get(&bal_url).send().await.ok();
    let balance = if let Some(resp) = bal_resp {
        if resp.status().is_success() {
            resp.json::<Value>().await.ok().and_then(|v| {
                let chain = v.get("chain_stats")?;
                let funded = chain.get("funded_txo_sum")?.as_i64()?;
                let spent = chain.get("spent_txo_sum")?.as_i64()?;
                Some(format!("{:.8}", (funded - spent) as f64 / 100_000_000.0))
            })
        } else {
            None
        }
    } else {
        None
    };

    Ok(FetchResult {
        balance,
        symbol: "BTC".into(),
        transactions,
    })
}

/// Bitcoin Cash history via public Haskoin API (CashAddr preferred).
async fn fetch_bitcoin_cash(client: &reqwest::Client, wallet: &Wallet) -> AppResult<FetchResult> {
    let address = wallet.address.trim();
    let api_address = normalize_bch_address_for_api(address);
    let encoded =
        url::form_urlencoded::byte_serialize(api_address.as_bytes()).collect::<String>();

    let tx_url =
        format!("https://api.haskoin.com/bch/address/{encoded}/transactions/full?limit=40");
    let response = client
        .get(&tx_url)
        .send()
        .await
        .map_err(|error| AppError::BadRequest(format!("BCH fetch failed: {error}")))?;
    if !response.status().is_success() {
        let status = response.status();
        let body = response.text().await.unwrap_or_default();
        return Err(AppError::BadRequest(format!(
            "BCH explorer returned HTTP {status}{}",
            if body.is_empty() {
                String::new()
            } else {
                format!(": {}", body.chars().take(160).collect::<String>())
            }
        )));
    }
    let list: Value = response
        .json()
        .await
        .map_err(|error| AppError::BadRequest(format!("BCH JSON parse failed: {error}")))?;
    let txs = list
        .as_array()
        .ok_or_else(|| AppError::BadRequest("unexpected BCH transaction response".into()))?;

    // Match wallet address in CashAddr forms returned by Haskoin.
    let wallet_forms = bch_address_match_keys(address);

    let mut transactions = Vec::new();
    for item in txs.iter().take(40) {
        let txid = item
            .get("txid")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        if txid.is_empty() {
            continue;
        }

        let mut received = 0i64;
        let mut sent = 0i64;
        let mut from_address: Option<String> = None;
        let mut to_address: Option<String> = None;

        if let Some(inputs) = item.get("inputs").and_then(Value::as_array) {
            for input in inputs {
                let value = input.get("value").and_then(Value::as_i64).unwrap_or(0);
                let addr = input.get("address").and_then(Value::as_str).unwrap_or("");
                if bch_addr_matches(&wallet_forms, addr) {
                    sent = sent.saturating_add(value);
                } else if from_address.is_none() && !addr.is_empty() {
                    from_address = Some(addr.to_string());
                }
            }
        }
        if let Some(outputs) = item.get("outputs").and_then(Value::as_array) {
            for output in outputs {
                let value = output.get("value").and_then(Value::as_i64).unwrap_or(0);
                let addr = output.get("address").and_then(Value::as_str).unwrap_or("");
                if bch_addr_matches(&wallet_forms, addr) {
                    received = received.saturating_add(value);
                    if to_address.is_none() {
                        to_address = Some(addr.to_string());
                    }
                } else if to_address.is_none() && !addr.is_empty() && sent > 0 {
                    to_address = Some(addr.to_string());
                }
            }
        }

        let (direction, amount_sats) = if received > 0 && sent == 0 {
            ("in", received)
        } else if sent > 0 && received == 0 {
            ("out", sent)
        } else if received > 0 || sent > 0 {
            if received >= sent {
                ("in", received.saturating_sub(sent))
            } else {
                ("out", sent.saturating_sub(received))
            }
        } else {
            ("unknown", 0)
        };

        let block_height = item.pointer("/block/height").and_then(Value::as_i64);
        let time = item.get("time").and_then(Value::as_i64);
        let tx_timestamp =
            time.and_then(|ts| chrono::DateTime::from_timestamp(ts, 0).map(|dt| dt.to_rfc3339()));
        let confirmed = block_height.is_some();
        let fee = item.get("fee").and_then(Value::as_i64);

        transactions.push(FetchedTx {
            tx_hash: txid.clone(),
            direction: direction.to_string(),
            amount: sats_to_coin(amount_sats),
            asset_symbol: "BCH".into(),
            amount_usd: None,
            exchange_rate_usd: None,
            asset_contract: None,
            from_address,
            to_address,
            fee_amount: fee.map(sats_to_coin),
            status: if confirmed {
                "confirmed".into()
            } else {
                "pending".into()
            },
            block_height,
            tx_timestamp,
            explorer_url: wallet_networks::explorer_tx_url(wallet_networks::BITCOIN_CASH, &txid),
            raw_json: Some(item.to_string()),
        });
    }

    let bal_url = format!("https://api.haskoin.com/bch/address/{encoded}/balance");
    let balance = match client.get(&bal_url).send().await {
        Ok(resp) if resp.status().is_success() => resp.json::<Value>().await.ok().map(|v| {
            let confirmed = v.get("confirmed").and_then(Value::as_i64).unwrap_or(0);
            let unconfirmed = v.get("unconfirmed").and_then(Value::as_i64).unwrap_or(0);
            sats_to_coin(confirmed.saturating_add(unconfirmed))
        }),
        _ => None,
    };

    Ok(FetchResult {
        balance,
        symbol: "BCH".into(),
        transactions,
    })
}

/// Prefer CashAddr with `bitcoincash:` prefix for Haskoin.
fn normalize_bch_address_for_api(address: &str) -> String {
    let trimmed = address.trim();
    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("bitcoincash:") {
        return lower;
    }
    // Bare CashAddr payload (q… / p… / r…)
    if lower.starts_with('q') || lower.starts_with('p') || lower.starts_with('r') {
        return format!("bitcoincash:{lower}");
    }
    trimmed.to_string()
}

fn bch_address_match_keys(address: &str) -> Vec<String> {
    let api = normalize_bch_address_for_api(address);
    let mut keys = vec![api.clone(), api.to_ascii_lowercase()];
    if let Some(rest) = api
        .strip_prefix("bitcoincash:")
        .or_else(|| api.strip_prefix("BITCOINCASH:"))
    {
        keys.push(rest.to_string());
        keys.push(rest.to_ascii_lowercase());
    }
    keys.sort();
    keys.dedup();
    keys
}

fn bch_addr_matches(forms: &[String], candidate: &str) -> bool {
    if candidate.is_empty() {
        return false;
    }
    let cand = candidate.trim();
    let cand_lower = cand.to_ascii_lowercase();
    forms.iter().any(|form| {
        form == cand
            || form.eq_ignore_ascii_case(cand)
            || form == &cand_lower
            || form.strip_prefix("bitcoincash:") == Some(cand_lower.as_str())
            || cand_lower.strip_prefix("bitcoincash:") == Some(form.as_str())
            || cand_lower.strip_prefix("bitcoincash:")
                == form.strip_prefix("bitcoincash:")
    })
}

/// 1 BCH/BTC = 100_000_000 satoshis.
fn sats_to_coin(sats: i64) -> String {
    let sign = if sats < 0 { "-" } else { "" };
    let abs = sats.unsigned_abs();
    let whole = abs / 100_000_000;
    let frac = abs % 100_000_000;
    let mut frac_str = format!("{frac:08}");
    while frac_str.ends_with('0') && frac_str.len() > 1 {
        frac_str.pop();
    }
    if frac_str == "0" {
        format!("{sign}{whole}")
    } else {
        format!("{sign}{whole}.{frac_str}")
    }
}

async fn fetch_evm_blockscout(
    client: &reqwest::Client,
    wallet: &Wallet,
    network: &str,
) -> AppResult<FetchResult> {
    let address = wallet.address.trim();
    let base = match network {
        wallet_networks::ETHEREUM => "https://eth.blockscout.com",
        wallet_networks::POLYGON => "https://polygon.blockscout.com",
        wallet_networks::ARBITRUM => "https://arbitrum.blockscout.com",
        wallet_networks::OPTIMISM => "https://optimism.blockscout.com",
        wallet_networks::BASE => "https://base.blockscout.com",
        wallet_networks::BSC => "https://bsc.blockscout.com",
        wallet_networks::AVALANCHE => "https://avalanche.blockscout.com",
        _ => {
            return Err(AppError::BadRequest(
                "unsupported EVM network for sync".into(),
            ));
        }
    };

    let symbol = wallet_networks::native_symbol(network).to_string();
    let tx_url = format!(
        "{base}/api?module=account&action=txlist&address={address}&sort=desc&page=1&offset=40"
    );
    let response = client
        .get(&tx_url)
        .send()
        .await
        .map_err(|error| AppError::BadRequest(format!("EVM history fetch failed: {error}")))?;
    let body: Value = response
        .json()
        .await
        .map_err(|error| AppError::BadRequest(format!("EVM JSON parse failed: {error}")))?;

    let status = body.get("status").and_then(Value::as_str).unwrap_or("0");
    let message = body.get("message").and_then(Value::as_str).unwrap_or("");
    let result = body.get("result");

    let mut transactions = Vec::new();
    if status == "1" {
        if let Some(list) = result.and_then(Value::as_array) {
            for item in list {
                let hash = item
                    .get("hash")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
                if hash.is_empty() {
                    continue;
                }
                let from = item
                    .get("from")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
                let to = item
                    .get("to")
                    .and_then(Value::as_str)
                    .unwrap_or_default()
                    .to_string();
                let value_wei = item
                    .get("value")
                    .and_then(Value::as_str)
                    .unwrap_or("0")
                    .to_string();
                let amount = wei_to_eth(&value_wei);
                let direction = direction_for_address(address, &from, &to);
                let timestamp = item
                    .get("timeStamp")
                    .and_then(Value::as_str)
                    .and_then(|s| s.parse::<i64>().ok())
                    .and_then(|ts| {
                        chrono::DateTime::from_timestamp(ts, 0).map(|dt| dt.to_rfc3339())
                    });
                let block_height = item
                    .get("blockNumber")
                    .and_then(Value::as_str)
                    .and_then(|s| s.parse::<i64>().ok());
                let is_error = item.get("isError").and_then(Value::as_str).unwrap_or("0") == "1";

                transactions.push(FetchedTx {
                    tx_hash: hash.clone(),
                    direction,
                    amount,
                    asset_symbol: symbol.clone(),
                    amount_usd: None,
                    exchange_rate_usd: None,
                    asset_contract: None,
                    from_address: Some(from),
                    to_address: Some(to),
                    fee_amount: None,
                    status: if is_error {
                        "failed".into()
                    } else {
                        "confirmed".into()
                    },
                    block_height,
                    tx_timestamp: timestamp,
                    explorer_url: wallet_networks::explorer_tx_url(network, &hash),
                    raw_json: Some(item.to_string()),
                });
            }
        }
    } else if message != "No transactions found" && !message.is_empty() && status != "0" {
        return Err(AppError::BadRequest(format!(
            "EVM explorer error: {message}"
        )));
    }

    // Balance
    let bal_url = format!("{base}/api?module=account&action=balance&address={address}");
    let balance = match client.get(&bal_url).send().await {
        Ok(resp) if resp.status().is_success() => resp.json::<Value>().await.ok().and_then(|v| {
            let result = v.get("result")?.as_str()?;
            Some(wei_to_eth(result))
        }),
        _ => None,
    };

    Ok(FetchResult {
        balance,
        symbol,
        transactions,
    })
}

async fn fetch_solana(client: &reqwest::Client, wallet: &Wallet) -> AppResult<FetchResult> {
    let address = wallet.address.trim();
    let rpc = "https://api.mainnet-beta.solana.com";

    // Signatures
    let sig_body = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getSignaturesForAddress",
        "params": [address, { "limit": 30 }]
    });
    let sig_resp = client
        .post(rpc)
        .json(&sig_body)
        .send()
        .await
        .map_err(|error| AppError::BadRequest(format!("solana signatures failed: {error}")))?;
    let sig_json: Value = sig_resp.json().await.map_err(|error| {
        AppError::BadRequest(format!("solana signatures parse failed: {error}"))
    })?;
    let signatures = sig_json
        .get("result")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut transactions = Vec::new();
    for item in signatures.iter().take(25) {
        let signature = item
            .get("signature")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_string();
        if signature.is_empty() {
            continue;
        }
        let err = item.get("err");
        let status = if err.is_none() || err == Some(&Value::Null) {
            "confirmed"
        } else {
            "failed"
        };
        let block_time = item.get("blockTime").and_then(Value::as_i64);
        let tx_timestamp = block_time
            .and_then(|ts| chrono::DateTime::from_timestamp(ts, 0).map(|dt| dt.to_rfc3339()));
        let slot = item.get("slot").and_then(Value::as_i64);

        transactions.push(FetchedTx {
            tx_hash: signature.clone(),
            direction: "unknown".into(),
            amount: "0".into(),
            asset_symbol: "SOL".into(),
            amount_usd: None,
            exchange_rate_usd: None,
            asset_contract: None,
            from_address: None,
            to_address: None,
            fee_amount: None,
            status: status.into(),
            block_height: slot,
            tx_timestamp,
            explorer_url: wallet_networks::explorer_tx_url(wallet_networks::SOLANA, &signature),
            raw_json: Some(item.to_string()),
        });
    }

    // Balance (lamports)
    let bal_body = serde_json::json!({
        "jsonrpc": "2.0",
        "id": 1,
        "method": "getBalance",
        "params": [address]
    });
    let balance = match client.post(rpc).json(&bal_body).send().await {
        Ok(resp) if resp.status().is_success() => resp.json::<Value>().await.ok().and_then(|v| {
            let lamports = v.pointer("/result/value")?.as_u64()?;
            Some(format!("{:.9}", lamports as f64 / 1_000_000_000.0))
        }),
        _ => None,
    };

    Ok(FetchResult {
        balance,
        symbol: "SOL".into(),
        transactions,
    })
}

async fn fetch_tron(client: &reqwest::Client, wallet: &Wallet) -> AppResult<FetchResult> {
    let address = wallet.address.trim();
    // TronGrid accepts base58; normalize 0x… / 41… into T… when possible.
    let wallet_hex = tron_address_to_hex(address).unwrap_or_else(|| address.to_ascii_lowercase());
    let wallet_base58 = if address.starts_with('T') {
        address.to_string()
    } else {
        tron_hex_to_base58(&wallet_hex).unwrap_or_else(|| address.to_string())
    };
    // Prefer base58 for API paths; fall back to original if conversion failed.
    let api_address = if wallet_base58.starts_with('T') {
        wallet_base58.as_str()
    } else {
        address
    };

    let encoded =
        url::form_urlencoded::byte_serialize(api_address.as_bytes()).collect::<String>();

    // Fetch inbound and outbound separately so direction is unambiguous.
    // Paginate with TronGrid fingerprints — a single `limit=50` page only covers
    // recent history (e.g. TWA2 only_to page1 stops at 2026-02, missing Jan income).
    let mut by_hash: std::collections::HashMap<String, FetchedTx> =
        std::collections::HashMap::new();

    for (only_param, forced_direction) in [("only_to=true", "in"), ("only_from=true", "out")] {
        let base_url = format!(
            "https://api.trongrid.io/v1/accounts/{encoded}/transactions?limit={TRON_TX_PAGE_SIZE}&only_confirmed=true&{only_param}"
        );
        let list = tron_fetch_all_tx_pages(client, &base_url).await?;
        for item in list {
            if let Some(mut tx) = parse_tron_transfer_tx(
                &item,
                &wallet_hex,
                &wallet_base58,
                Some(forced_direction),
            ) {
                if let Some(existing) = by_hash.get_mut(&tx.tx_hash) {
                    // Appears as both to and from → self-transfer.
                    if existing.direction != tx.direction {
                        existing.direction = "self".into();
                    }
                } else {
                    // Prefer human-readable base58 for stored addresses.
                    if let Some(from) = tx.from_address.as_mut() {
                        if let Some(b58) = tron_hex_to_base58(from) {
                            *from = b58;
                        }
                    }
                    if let Some(to) = tx.to_address.as_mut() {
                        if let Some(b58) = tron_hex_to_base58(to) {
                            *to = b58;
                        }
                    }
                    by_hash.insert(tx.tx_hash.clone(), tx);
                }
            }
        }
    }

    // General feed as a light backfill for edge cases not in only_to/from.
    let general_url = format!(
        "https://api.trongrid.io/v1/accounts/{encoded}/transactions?limit={TRON_TX_PAGE_SIZE}&only_confirmed=true"
    );
    if let Ok(list) = tron_fetch_all_tx_pages(client, &general_url).await {
        for item in list {
            let Some(mut tx) =
                parse_tron_transfer_tx(&item, &wallet_hex, &wallet_base58, None)
            else {
                continue;
            };
            if by_hash.contains_key(&tx.tx_hash) {
                continue;
            }
            if let Some(from) = tx.from_address.as_mut() {
                if let Some(b58) = tron_hex_to_base58(from) {
                    *from = b58;
                }
            }
            if let Some(to) = tx.to_address.as_mut() {
                if let Some(b58) = tron_hex_to_base58(to) {
                    *to = b58;
                }
            }
            by_hash.insert(tx.tx_hash.clone(), tx);
        }
    }

    let mut transactions: Vec<FetchedTx> = by_hash.into_values().collect();
    transactions.sort_by(|a, b| b.tx_timestamp.cmp(&a.tx_timestamp));

    // Balance in sun (1 TRX = 1e6 sun).
    let bal_url = format!("https://api.trongrid.io/v1/accounts/{encoded}");
    let balance = match client.get(&bal_url).send().await {
        Ok(resp) if resp.status().is_success() => resp.json::<Value>().await.ok().and_then(|v| {
            let account = v.get("data")?.as_array()?.first()?;
            let sun = account.get("balance").map(json_i64).unwrap_or(0);
            Some(sun_to_trx(sun))
        }),
        _ => None,
    };

    Ok(FetchResult {
        balance,
        symbol: "TRX".into(),
        transactions,
    })
}

/// TronGrid page size (max commonly accepted).
const TRON_TX_PAGE_SIZE: u32 = 50;
/// Hard cap so a busy address cannot hang sync forever (~2k txs per feed).
const TRON_TX_MAX_PAGES: u32 = 40;

struct TronTxPage {
    data: Vec<Value>,
    fingerprint: Option<String>,
}

async fn tron_fetch_tx_page(client: &reqwest::Client, url: &str) -> AppResult<TronTxPage> {
    let mut last_status = None;
    for attempt in 0..4u32 {
        if attempt > 0 {
            tokio::time::sleep(std::time::Duration::from_millis(400 * u64::from(attempt))).await;
        }
        let response = client
            .get(url)
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("tron fetch failed: {error}")))?;
        let status = response.status();
        if status.as_u16() == 429 {
            last_status = Some(status);
            continue;
        }
        if !status.is_success() {
            return Err(AppError::BadRequest(format!(
                "tron API returned HTTP {status}"
            )));
        }
        let body: Value = response
            .json()
            .await
            .map_err(|error| AppError::BadRequest(format!("tron JSON parse failed: {error}")))?;
        let data = body
            .get("data")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let fingerprint = body
            .pointer("/meta/fingerprint")
            .and_then(Value::as_str)
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_string);
        return Ok(TronTxPage { data, fingerprint });
    }
    Err(AppError::BadRequest(format!(
        "tron API rate limited{}",
        last_status
            .map(|s| format!(" (HTTP {s})"))
            .unwrap_or_default()
    )))
}

/// Walk TronGrid fingerprint pages until exhausted or [`TRON_TX_MAX_PAGES`].
async fn tron_fetch_all_tx_pages(
    client: &reqwest::Client,
    base_url: &str,
) -> AppResult<Vec<Value>> {
    let mut all = Vec::new();
    let mut fingerprint: Option<String> = None;
    for page_idx in 0..TRON_TX_MAX_PAGES {
        let url = if let Some(fp) = fingerprint.as_deref() {
            let encoded_fp: String =
                url::form_urlencoded::byte_serialize(fp.as_bytes()).collect();
            format!("{base_url}&fingerprint={encoded_fp}")
        } else {
            base_url.to_string()
        };
        let page = tron_fetch_tx_page(client, &url).await?;
        if page.data.is_empty() {
            break;
        }
        let batch_len = page.data.len();
        all.extend(page.data);
        // Stop when API returns no next cursor or a short final page.
        match page.fingerprint {
            Some(fp) if batch_len >= TRON_TX_PAGE_SIZE as usize => {
                fingerprint = Some(fp);
            }
            _ => break,
        }
        // Gentle pacing after the first page to reduce 429s on busy wallets.
        if page_idx + 1 < TRON_TX_MAX_PAGES {
            tokio::time::sleep(std::time::Duration::from_millis(120)).await;
        }
    }
    Ok(all)
}

fn parse_tron_transfer_tx(
    item: &Value,
    wallet_hex: &str,
    wallet_base58: &str,
    forced_direction: Option<&str>,
) -> Option<FetchedTx> {
    let hash = item.get("txID").and_then(Value::as_str)?.to_string();
    if hash.is_empty() {
        return None;
    }

    let contracts = item
        .pointer("/raw_data/contract")
        .and_then(Value::as_array)?;
    let contract = contracts.first()?;
    let contract_type = contract.get("type").and_then(Value::as_str).unwrap_or("");
    let value = contract.pointer("/parameter/value")?;

    // Native TRX TransferContract only (TRC10/TRC20 left out of primary TRX totals).
    if contract_type != "TransferContract" {
        return None;
    }
    value.get("amount")?;

    let amount_sun = value.get("amount").map(json_i64).unwrap_or(0);
    let owner = value
        .get("owner_address")
        .and_then(Value::as_str)
        .unwrap_or("");
    let to = value
        .get("to_address")
        .and_then(Value::as_str)
        .unwrap_or("");

    let owner_is_wallet = tron_addr_eq(owner, wallet_hex, wallet_base58);
    let to_is_wallet = tron_addr_eq(to, wallet_hex, wallet_base58);

    let direction = if let Some(forced) = forced_direction {
        if owner_is_wallet && to_is_wallet {
            "self".to_string()
        } else {
            forced.to_string()
        }
    } else if owner_is_wallet && to_is_wallet {
        "self".to_string()
    } else if to_is_wallet {
        "in".to_string()
    } else if owner_is_wallet {
        "out".to_string()
    } else {
        "unknown".to_string()
    };

    let ts_ms = item.get("block_timestamp").and_then(Value::as_i64);
    let tx_timestamp =
        ts_ms.and_then(|ms| chrono::DateTime::from_timestamp(ms / 1000, 0).map(|dt| dt.to_rfc3339()));

    let ret_ok = item
        .pointer("/ret/0/contractRet")
        .and_then(Value::as_str)
        .map(|s| s == "SUCCESS")
        .unwrap_or(true);

    Some(FetchedTx {
        tx_hash: hash.clone(),
        direction,
        amount: sun_to_trx(amount_sun),
        asset_symbol: "TRX".into(),
        amount_usd: None,
        exchange_rate_usd: None,
        asset_contract: None,
        from_address: if owner.is_empty() {
            None
        } else {
            Some(owner.to_string())
        },
        to_address: if to.is_empty() {
            None
        } else {
            Some(to.to_string())
        },
        fee_amount: None,
        status: if ret_ok {
            "confirmed".into()
        } else {
            "failed".into()
        },
        block_height: item.get("blockNumber").and_then(Value::as_i64),
        tx_timestamp,
        explorer_url: wallet_networks::explorer_tx_url(wallet_networks::TRON, &hash),
        raw_json: Some(item.to_string()),
    })
}

/// Fix historical TRON rows that still have direction=`unknown` by matching
/// from/to against the wallet (base58 or hex `41…` form).
async fn reclassify_tron_unknowns(pool: &SqlitePool, wallet: &Wallet) -> AppResult<usize> {
    let wallet_hex = tron_address_to_hex(&wallet.address)
        .unwrap_or_else(|| wallet.address.to_ascii_lowercase());
    let wallet_base58 = if wallet.address.starts_with('T') {
        wallet.address.clone()
    } else {
        tron_hex_to_base58(&wallet_hex).unwrap_or_else(|| wallet.address.clone())
    };

    let rows = wallet_transaction::list(
        pool,
        &WalletTransactionListParams {
            wallet_id: Some(wallet.id.clone()),
            person_id: None,
            payout_id: None,
            direction: Some("unknown".into()),
            status: None,
        },
    )
    .await?;

    let mut fixed = 0usize;
    for row in rows {
        let from = row.from_address.as_deref().unwrap_or("");
        let to = row.to_address.as_deref().unwrap_or("");
        let from_is = tron_addr_eq(from, &wallet_hex, &wallet_base58);
        let to_is = tron_addr_eq(to, &wallet_hex, &wallet_base58);
        let direction = if from_is && to_is {
            "self"
        } else if to_is {
            "in"
        } else if from_is {
            "out"
        } else {
            continue;
        };

        let from_b58 = tron_hex_to_base58(from).or_else(|| {
            if from.is_empty() {
                None
            } else {
                Some(from.to_string())
            }
        });
        let to_b58 = tron_hex_to_base58(to).or_else(|| {
            if to.is_empty() {
                None
            } else {
                Some(to.to_string())
            }
        });

        wallet_transaction::update(
            pool,
            &row.id,
            crate::entities::wallet_transaction::UpdateWalletTransaction {
                wallet_id: None,
                person_id: None,
                payout_id: None,
                tx_hash: None,
                direction: Some(direction.into()),
                amount: None,
                asset_symbol: None,
                amount_usd: None,
                exchange_rate_usd: None,
                asset_contract: None,
                from_address: from_b58,
                to_address: to_b58,
                fee_amount: None,
                status: None,
                block_height: None,
                tx_timestamp: None,
                explorer_url: None,
                notes: None,
                category: None,
                ignored: None,
                raw_json: None,
            },
        )
        .await?;
        fixed += 1;
    }
    Ok(fixed)
}

fn sun_to_trx(sun: i64) -> String {
    // 1 TRX = 1_000_000 sun
    let sign = if sun < 0 { "-" } else { "" };
    let abs = sun.unsigned_abs();
    let whole = abs / 1_000_000;
    let frac = abs % 1_000_000;
    let mut frac_str = format!("{frac:06}");
    while frac_str.ends_with('0') && frac_str.len() > 1 {
        frac_str.pop();
    }
    if frac_str == "0" {
        format!("{sign}{whole}")
    } else {
        format!("{sign}{whole}.{frac_str}")
    }
}

fn tron_addr_eq(candidate: &str, wallet_hex: &str, wallet_base58: &str) -> bool {
    let c = candidate.trim();
    if c.is_empty() {
        return false;
    }
    if c.eq_ignore_ascii_case(wallet_hex) || c == wallet_base58 {
        return true;
    }
    // candidate may be hex while wallet is base58 (or vice versa)
    if let Some(hex) = tron_address_to_hex(c) {
        if hex.eq_ignore_ascii_case(wallet_hex) {
            return true;
        }
    }
    if let Some(b58) = tron_hex_to_base58(c) {
        if b58 == wallet_base58 {
            return true;
        }
    }
    false
}

/// Decode TRON base58check (`T…`) to hex (`41…`), or normalize hex / `0x` forms.
fn tron_address_to_hex(address: &str) -> Option<String> {
    let addr = address.trim();
    if addr.is_empty() {
        return None;
    }
    // Full TRON hex (21 bytes, mainnet prefix 0x41).
    if addr.starts_with("41") && addr.len() == 42 && addr.chars().all(|c| c.is_ascii_hexdigit()) {
        return Some(addr.to_ascii_lowercase());
    }
    // EVM-style 20-byte hex used by some wallets/tools — prefix mainnet 41.
    if addr.starts_with("0x") && addr.len() == 42 && addr[2..].chars().all(|c| c.is_ascii_hexdigit())
    {
        return Some(format!("41{}", addr[2..].to_ascii_lowercase()));
    }
    // Bare 40-char hex payload (no 0x / 41).
    if addr.len() == 40 && addr.chars().all(|c| c.is_ascii_hexdigit()) {
        return Some(format!("41{}", addr.to_ascii_lowercase()));
    }
    if !addr.starts_with('T') {
        return None;
    }
    let decoded = base58_decode(addr)?;
    if decoded.len() < 5 {
        return None;
    }
    let (payload, checksum) = decoded.split_at(decoded.len() - 4);
    let hash = sha2_double(payload);
    if hash[..4] != checksum[..] {
        return None;
    }
    Some(payload.iter().map(|b| format!("{b:02x}")).collect())
}

fn tron_hex_to_base58(hex_addr: &str) -> Option<String> {
    let hex = hex_addr.trim().trim_start_matches("0x");
    if hex.len() != 42 || !hex.starts_with("41") {
        return None;
    }
    let mut bytes = Vec::with_capacity(21);
    for i in (0..hex.len()).step_by(2) {
        bytes.push(u8::from_str_radix(&hex[i..i + 2], 16).ok()?);
    }
    let hash = sha2_double(&bytes);
    bytes.extend_from_slice(&hash[..4]);
    Some(base58_encode(&bytes))
}

fn sha2_double(data: &[u8]) -> [u8; 32] {
    use sha2::{Digest, Sha256};
    let first = Sha256::digest(data);
    let second = Sha256::digest(first);
    let mut out = [0u8; 32];
    out.copy_from_slice(&second);
    out
}

const B58_ALPHABET: &[u8] = b"123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

fn base58_encode(data: &[u8]) -> String {
    if data.is_empty() {
        return String::new();
    }
    let mut digits = vec![0u8];
    for &byte in data {
        let mut carry = u32::from(byte);
        for digit in digits.iter_mut() {
            carry += u32::from(*digit) << 8;
            *digit = (carry % 58) as u8;
            carry /= 58;
        }
        while carry > 0 {
            digits.push((carry % 58) as u8);
            carry /= 58;
        }
    }
    let mut zeros = 0usize;
    for &b in data {
        if b == 0 {
            zeros += 1;
        } else {
            break;
        }
    }
    let mut out = String::with_capacity(zeros + digits.len());
    for _ in 0..zeros {
        out.push('1');
    }
    for digit in digits.into_iter().rev() {
        out.push(B58_ALPHABET[digit as usize] as char);
    }
    out
}

fn base58_decode(input: &str) -> Option<Vec<u8>> {
    if input.is_empty() {
        return Some(Vec::new());
    }
    let mut bytes = vec![0u8];
    for ch in input.chars() {
        let value = B58_ALPHABET.iter().position(|&c| c as char == ch)? as u32;
        let mut carry = value;
        for byte in bytes.iter_mut() {
            carry += u32::from(*byte) * 58;
            *byte = (carry & 0xff) as u8;
            carry >>= 8;
        }
        while carry > 0 {
            bytes.push((carry & 0xff) as u8);
            carry >>= 8;
        }
    }
    let mut zeros = 0usize;
    for ch in input.chars() {
        if ch == '1' {
            zeros += 1;
        } else {
            break;
        }
    }
    let mut out = vec![0u8; zeros];
    out.extend(bytes.into_iter().rev());
    Some(out)
}

/// TON history via public TON Center HTTP API (no API key required for light use).
/// Amounts are in nanotons (1 TON = 1e9 nanotons).
///
/// Note: TON Center sometimes embeds non-UTF-8 bytes inside BOC `data` fields.
/// We read bytes and lossily decode before JSON parse.
async fn fetch_ton(client: &reqwest::Client, wallet: &Wallet) -> AppResult<FetchResult> {
    let address = wallet.address.trim();
    let encoded = url::form_urlencoded::byte_serialize(address.as_bytes()).collect::<String>();
    // Resolve address forms + balance first (cheaper) before the heavy history call.
    let wallet_forms = ton_address_forms(client, address).await;
    let balance = ton_fetch_balance(client, &encoded).await;

    let tx_url = format!(
        "https://toncenter.com/api/v2/getTransactions?address={encoded}&limit=40"
    );
    let body = ton_center_get_json(client, &tx_url).await?;

    if body.get("ok").and_then(Value::as_bool) == Some(false) {
        let error = body
            .get("error")
            .and_then(Value::as_str)
            .unwrap_or("unknown TON Center error");
        return Err(AppError::BadRequest(format!("TON Center error: {error}")));
    }

    let list = body
        .get("result")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();

    let mut transactions = Vec::new();
    for item in list {
        let hash_b64 = item
            .pointer("/transaction_id/hash")
            .and_then(Value::as_str)
            .unwrap_or_default();
        if hash_b64.is_empty() {
            continue;
        }
        let tx_hash = ton_tx_id_for_storage(hash_b64);
        let explorer_hash = ton_tx_hash_for_explorer(hash_b64);

        let utime = item.get("utime").and_then(Value::as_i64);
        let tx_timestamp =
            utime.and_then(|ts| chrono::DateTime::from_timestamp(ts, 0).map(|dt| dt.to_rfc3339()));

        // Prefer raw account id from the tx when present for address matching.
        let account_raw = item
            .get("account")
            .and_then(Value::as_str)
            .unwrap_or("");
        let account_bounceable = item
            .pointer("/address/account_address")
            .and_then(Value::as_str)
            .unwrap_or("");

        let in_msg = item.get("in_msg");
        let in_source = in_msg
            .and_then(|m| m.get("source"))
            .and_then(Value::as_str)
            .unwrap_or("");
        let in_dest = in_msg
            .and_then(|m| m.get("destination"))
            .and_then(Value::as_str)
            .unwrap_or("");
        let in_value = in_msg
            .and_then(|m| m.get("value"))
            .map(json_i64)
            .unwrap_or(0);

        let out_msgs = item
            .get("out_msgs")
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();

        let mut out_value = 0i64;
        let mut out_dest: Option<String> = None;
        let mut out_source: Option<String> = None;
        for msg in &out_msgs {
            let value = msg.get("value").map(json_i64).unwrap_or(0);
            out_value = out_value.saturating_add(value);
            if out_dest.is_none() {
                out_dest = msg
                    .get("destination")
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string);
            }
            if out_source.is_none() {
                out_source = msg
                    .get("source")
                    .and_then(Value::as_str)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string);
            }
        }

        let wallet_is_in_dest = ton_forms_match(&wallet_forms, in_dest)
            || ton_forms_match(&wallet_forms, account_bounceable) && in_value > 0;
        let wallet_is_in_source = ton_forms_match(&wallet_forms, in_source);
        let wallet_sends = out_value > 0
            && (out_source
                .as_deref()
                .map(|s| ton_forms_match(&wallet_forms, s))
                .unwrap_or(false)
                || ton_forms_match(&wallet_forms, account_raw)
                || ton_forms_match(&wallet_forms, account_bounceable)
                || out_msgs.iter().any(|msg| {
                    msg.get("source")
                        .and_then(Value::as_str)
                        .map(|s| ton_forms_match(&wallet_forms, s))
                        .unwrap_or(false)
                }));

        let (direction, amount_nano) = if in_value > 0 && wallet_is_in_dest && !wallet_sends {
            ("in", in_value)
        } else if wallet_sends && out_value > 0 {
            ("out", out_value)
        } else if in_value > 0 && wallet_is_in_dest {
            ("in", in_value)
        } else if out_value > 0 {
            ("out", out_value)
        } else if wallet_is_in_source && in_value > 0 {
            ("out", in_value)
        } else {
            ("unknown", in_value.max(out_value))
        };

        let from_address = if direction == "in" {
            Some(in_source)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string)
                .or(out_source)
        } else {
            out_source.or_else(|| {
                Some(in_source)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
            })
        };
        let to_address = if direction == "out" {
            out_dest.or_else(|| {
                Some(in_dest)
                    .filter(|s| !s.is_empty())
                    .map(ToString::to_string)
            })
        } else {
            Some(in_dest)
                .filter(|s| !s.is_empty())
                .map(ToString::to_string)
                .or(out_dest)
        };

        let fee_nano = item.get("fee").map(json_i64).unwrap_or(0);
        let lt = item
            .pointer("/transaction_id/lt")
            .and_then(|v| v.as_str().and_then(|s| s.parse::<i64>().ok()).or_else(|| v.as_i64()));

        // Avoid re-serializing huge BOC blobs that may contain invalid UTF-8.
        let raw_json = {
            let mut slim = item.clone();
            if let Some(obj) = slim.as_object_mut() {
                obj.remove("data");
            }
            Some(slim.to_string())
        };

        transactions.push(FetchedTx {
            tx_hash,
            direction: direction.to_string(),
            amount: nanotons_to_ton(amount_nano),
            asset_symbol: "TON".into(),
            amount_usd: None,
            exchange_rate_usd: None,
            asset_contract: None,
            from_address,
            to_address,
            fee_amount: if fee_nano > 0 {
                Some(nanotons_to_ton(fee_nano))
            } else {
                None
            },
            status: "confirmed".into(),
            block_height: lt,
            tx_timestamp,
            explorer_url: wallet_networks::explorer_tx_url(wallet_networks::TON, &explorer_hash),
            raw_json,
        });
    }

    Ok(FetchResult {
        balance,
        symbol: "TON".into(),
        transactions,
    })
}

async fn ton_fetch_balance(client: &reqwest::Client, encoded_address: &str) -> Option<String> {
    // Prefer full account state (includes balance); fall back to dedicated balance endpoint.
    let info_url =
        format!("https://toncenter.com/api/v2/getAddressInformation?address={encoded_address}");
    if let Ok(v) = ton_center_get_json(client, &info_url).await {
        if v.get("ok").and_then(Value::as_bool) != Some(false) {
            if let Some(nano) = v
                .pointer("/result/balance")
                .map(json_i64)
                .filter(|n| *n >= 0)
            {
                return Some(nanotons_to_ton(nano));
            }
        }
    }

    let bal_url =
        format!("https://toncenter.com/api/v2/getAddressBalance?address={encoded_address}");
    let v = ton_center_get_json(client, &bal_url).await.ok()?;
    if v.get("ok").and_then(Value::as_bool) == Some(false) {
        return None;
    }
    match v.get("result") {
        Some(Value::String(s)) => s.parse::<i64>().ok().map(nanotons_to_ton),
        Some(Value::Number(n)) => n.as_i64().map(nanotons_to_ton),
        _ => None,
    }
}

/// GET toncenter JSON, tolerating non-UTF-8 bytes in the body.
async fn ton_center_get_json(client: &reqwest::Client, url: &str) -> AppResult<Value> {
    let mut last_status = None;
    for attempt in 0..4u32 {
        if attempt > 0 {
            // Public TON Center rate-limits freely; back off briefly and retry.
            tokio::time::sleep(std::time::Duration::from_millis(350 * u64::from(attempt))).await;
        }
        let response = client
            .get(url)
            .header(reqwest::header::ACCEPT, "application/json")
            .header(reqwest::header::ACCEPT_ENCODING, "identity")
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("TON fetch failed: {error}")))?;
        let status = response.status();
        if status.as_u16() == 429 {
            last_status = Some(status);
            continue;
        }
        if !status.is_success() {
            return Err(AppError::BadRequest(format!(
                "TON Center returned HTTP {status}"
            )));
        }
        let bytes = response
            .bytes()
            .await
            .map_err(|error| AppError::BadRequest(format!("TON body read failed: {error}")))?;
        let text = String::from_utf8_lossy(&bytes);
        return serde_json::from_str(text.as_ref()).map_err(|error| {
            AppError::BadRequest(format!(
                "TON JSON parse failed: {error} ({} bytes)",
                bytes.len()
            ))
        });
    }
    Err(AppError::BadRequest(format!(
        "TON Center rate limited{}",
        last_status
            .map(|s| format!(" (HTTP {s})"))
            .unwrap_or_default()
    )))
}

/// Resolve bounceable / non-bounceable / raw forms so UQ… and EQ… match the same wallet.
async fn ton_address_forms(client: &reqwest::Client, address: &str) -> Vec<String> {
    let mut forms = vec![address.trim().to_string()];
    let encoded = url::form_urlencoded::byte_serialize(address.as_bytes()).collect::<String>();
    let url = format!("https://toncenter.com/api/v2/detectAddress?address={encoded}");
    let Ok(body) = ton_center_get_json(client, &url).await else {
        return forms;
    };
    if body.get("ok").and_then(Value::as_bool) != Some(true) {
        return forms;
    }
    let result = body.get("result");
    for path in [
        "/raw_form",
        "/bounceable/b64",
        "/bounceable/b64url",
        "/non_bounceable/b64",
        "/non_bounceable/b64url",
    ] {
        if let Some(value) = result.and_then(|r| r.pointer(path)).and_then(Value::as_str) {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                forms.push(trimmed.to_string());
            }
        }
    }
    forms.sort();
    forms.dedup();
    forms
}

fn ton_forms_match(forms: &[String], candidate: &str) -> bool {
    let candidate = candidate.trim();
    if candidate.is_empty() {
        return false;
    }
    forms.iter().any(|form| ton_addr_eq(form, candidate))
}

fn json_i64(value: &Value) -> i64 {
    match value {
        Value::Number(n) => n.as_i64().unwrap_or(0),
        Value::String(s) => s.parse().unwrap_or(0),
        _ => 0,
    }
}

/// 1 TON = 1_000_000_000 nanotons.
fn nanotons_to_ton(nano: i64) -> String {
    let sign = if nano < 0 { "-" } else { "" };
    let abs = nano.unsigned_abs();
    let whole = abs / 1_000_000_000;
    let frac = abs % 1_000_000_000;
    let mut frac_str = format!("{frac:09}");
    while frac_str.ends_with('0') && frac_str.len() > 1 {
        frac_str.pop();
    }
    if frac_str == "0" {
        format!("{sign}{whole}")
    } else {
        format!("{sign}{whole}.{frac_str}")
    }
}

fn ton_addr_eq(left: &str, right: &str) -> bool {
    let left = left.trim();
    let right = right.trim();
    if left.is_empty() || right.is_empty() {
        return false;
    }
    left.eq_ignore_ascii_case(right)
}

fn ton_tx_id_for_storage(hash_b64: &str) -> String {
    // Prefer hex when decodable (stable explorer links); fall back to raw base64.
    ton_tx_hash_for_explorer(hash_b64)
}

fn ton_tx_hash_for_explorer(hash_b64: &str) -> String {
    use base64::Engine;

    let trimmed = hash_b64.trim();
    let decoded = base64::engine::general_purpose::STANDARD
        .decode(trimmed)
        .or_else(|_| base64::engine::general_purpose::URL_SAFE.decode(trimmed))
        .or_else(|_| base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(trimmed));

    match decoded {
        Ok(bytes) if !bytes.is_empty() => bytes.iter().map(|b| format!("{b:02x}")).collect(),
        _ => trimmed.to_string(),
    }
}

fn direction_for_address(wallet: &str, from: &str, to: &str) -> String {
    let wallet = wallet.to_lowercase();
    let from = from.to_lowercase();
    let to = to.to_lowercase();
    if from == wallet && to == wallet {
        "self".into()
    } else if to == wallet {
        "in".into()
    } else if from == wallet {
        "out".into()
    } else {
        "unknown".into()
    }
}

fn wei_to_eth(wei: &str) -> String {
    let Ok(value) = wei.parse::<u128>() else {
        return "0".into();
    };
    let whole = value / 1_000_000_000_000_000_000;
    let frac = value % 1_000_000_000_000_000_000;
    let mut frac_str = format!("{frac:018}");
    while frac_str.ends_with('0') && frac_str.len() > 1 {
        frac_str.pop();
    }
    if frac_str == "0" {
        whole.to_string()
    } else {
        format!("{whole}.{frac_str}")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nanotons_to_ton_formats_fraction() {
        assert_eq!(nanotons_to_ton(0), "0");
        assert_eq!(nanotons_to_ton(1_000_000_000), "1");
        assert_eq!(nanotons_to_ton(100_000), "0.0001");
        assert_eq!(nanotons_to_ton(1_500_000_000), "1.5");
        assert_eq!(nanotons_to_ton(-2_000_000_000), "-2");
    }

    #[test]
    fn ton_tx_hash_decodes_base64_to_hex() {
        let hex = ton_tx_hash_for_explorer("Nnz6ghR6t0cCFT1cvagrpKdpic2EzQQGL5PtdfxH+b0=");
        assert_eq!(hex.len(), 64);
        assert!(hex.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn ton_addr_eq_trims() {
        assert!(ton_addr_eq(
            " EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N ",
            "EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N"
        ));
        assert!(!ton_addr_eq("EQAAA", ""));
    }

    #[test]
    fn bch_address_normalized_for_haskoin() {
        assert_eq!(
            normalize_bch_address_for_api("qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a"),
            "bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a"
        );
        assert_eq!(
            normalize_bch_address_for_api(
                "bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a"
            ),
            "bitcoincash:qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a"
        );
    }

    #[test]
    fn sats_to_coin_formats() {
        assert_eq!(sats_to_coin(0), "0");
        assert_eq!(sats_to_coin(100_000_000), "1");
        assert_eq!(sats_to_coin(12_345_678), "0.12345678");
    }

    #[test]
    fn tron_base58_roundtrip() {
        let base58 = "TCW6UvARfyKqrJV4oGGu6iSWakArUAqHth";
        let hex = tron_address_to_hex(base58).expect("decode");
        assert_eq!(hex, "411bc7b43b0e0edb3f223496d43fe970b4eb9bd8ce");
        let back = tron_hex_to_base58(&hex).expect("encode");
        assert_eq!(back, base58);
    }

    #[test]
    fn tron_0x_evm_style_converts() {
        // 0x + 20 bytes → 41-prefixed hex → base58
        let hex = tron_address_to_hex("0x1bc7b43b0e0edb3f223496d43fe970b4eb9bd8ce")
            .expect("0x form");
        assert_eq!(hex, "411bc7b43b0e0edb3f223496d43fe970b4eb9bd8ce");
        let b58 = tron_hex_to_base58(&hex).expect("base58");
        assert_eq!(b58, "TCW6UvARfyKqrJV4oGGu6iSWakArUAqHth");
    }

    #[test]
    fn sun_to_trx_formats() {
        assert_eq!(sun_to_trx(0), "0");
        assert_eq!(sun_to_trx(1_000_000), "1");
        assert_eq!(sun_to_trx(515_674_311), "515.674311");
        assert_eq!(sun_to_trx(2), "0.000002");
    }
}
