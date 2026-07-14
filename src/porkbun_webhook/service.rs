use std::env;

use axum::body::Bytes;
use axum::http::HeaderMap;
use hmac::{Hmac, Mac};
use serde::Deserialize;
use sha2::Sha256;
use sqlx::{Row, SqlitePool};

use crate::entities::{domain, porkbun_account};
use crate::error::{AppError, AppResult};
use crate::porkbun_wizard::billing::{ensure_renewal_invoice, mark_renewal_paid_and_schedule_next};
use crate::porkbun_wizard::client::{parse_usd_price, pb_date_to_iso, PorkbunClient};
use crate::porkbun_wizard::preview::resolve_auth;

type HmacSha256 = Hmac<Sha256>;

const MAX_WEBHOOK_AGE_SECS: i64 = 300;

#[derive(Debug, Deserialize)]
pub struct WebhookEnvelope {
    pub event: String,
    pub id: String,
    #[serde(default, rename = "createdAt")]
    pub created_at: Option<String>,
    #[serde(default)]
    pub data: serde_json::Value,
}

pub fn webhook_base_url() -> Option<String> {
    env::var("PORKBUN_WEBHOOK_BASE_URL")
        .ok()
        .map(|value| value.trim().trim_end_matches('/').to_string())
        .filter(|value| !value.is_empty())
}

pub fn webhook_url_for_account(base_url: &str, account_id: &str) -> String {
    format!("{base_url}/api/v1/porkbun/webhook/{account_id}")
}

pub fn verify_signature(
    secret: &str,
    timestamp: &str,
    raw_body: &[u8],
    signature: &str,
) -> AppResult<()> {
    let expected = {
        let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
            .map_err(|error| AppError::BadRequest(format!("invalid webhook secret: {error}")))?;
        mac.update(timestamp.as_bytes());
        mac.update(b".");
        mac.update(raw_body);
        format!("sha256={}", hex::encode(mac.finalize().into_bytes()))
    };

    if !constant_time_eq(expected.as_bytes(), signature.as_bytes()) {
        return Err(AppError::BadRequest(
            "Porkbun webhook signature mismatch".to_string(),
        ));
    }

    let ts = timestamp
        .parse::<i64>()
        .map_err(|_| AppError::BadRequest("invalid webhook timestamp".to_string()))?;
    let now = chrono::Utc::now().timestamp();
    if (now - ts).abs() > MAX_WEBHOOK_AGE_SECS {
        return Err(AppError::BadRequest(
            "Porkbun webhook timestamp is too old".to_string(),
        ));
    }

    Ok(())
}

pub async fn register_webhook(
    pool: &SqlitePool,
    account_id: &str,
    webhook_url: Option<String>,
) -> AppResult<(String, String)> {
    let account = porkbun_account::find_by_id(pool, account_id).await?;
    let auth = resolve_auth(pool, Some(account_id), None, None).await?;
    let client = PorkbunClient::new(auth);

    let base_url = webhook_url.or_else(webhook_base_url).ok_or_else(|| {
        AppError::BadRequest("Provide webhook_url or set PORKBUN_WEBHOOK_BASE_URL".to_string())
    })?;
    let url = webhook_url_for_account(&base_url, account_id);

    let (endpoint_id, secret) = client.create_webhook(&url, &["*"]).await?;

    porkbun_account::update(
        pool,
        account_id,
        porkbun_account::UpdatePorkbunAccount {
            webhook_endpoint_id: Some(endpoint_id.clone()),
            webhook_secret: Some(secret.clone()),
            ..Default::default()
        },
    )
    .await?;

    tracing::info!(
        account_id,
        account_email = %account.account_email,
        endpoint_id,
        "registered Porkbun webhook endpoint"
    );

    Ok((endpoint_id, secret))
}

pub async fn test_webhook(pool: &SqlitePool, account_id: &str) -> AppResult<()> {
    let account = porkbun_account::find_by_id(pool, account_id).await?;
    let endpoint_id = account
        .webhook_endpoint_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Porkbun account has no registered webhook endpoint".to_string())
        })?;

    let auth = resolve_auth(pool, Some(account_id), None, None).await?;
    PorkbunClient::new(auth).test_webhook(endpoint_id).await
}

pub async fn handle_delivery(
    pool: &SqlitePool,
    account_id: &str,
    headers: &HeaderMap,
    raw_body: Bytes,
) -> AppResult<()> {
    let account = porkbun_account::find_by_id(pool, account_id).await?;
    let secret = account
        .webhook_secret
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(
                "Porkbun account has no webhook signing secret configured".to_string(),
            )
        })?;

    let timestamp = header_value(headers, "x-porkbun-webhook-timestamp")?;
    let signature = header_value(headers, "x-porkbun-signature")?;
    let event_type = header_value(headers, "x-porkbun-event")?;
    let webhook_id = header_value(headers, "x-porkbun-webhook-id")?;

    verify_signature(secret, &timestamp, &raw_body, &signature)?;

    if webhook_already_processed(pool, &webhook_id).await? {
        return Ok(());
    }

    let envelope: WebhookEnvelope = serde_json::from_slice(&raw_body)
        .map_err(|error| AppError::BadRequest(format!("invalid Porkbun webhook JSON: {error}")))?;

    store_webhook_event(pool, account_id, &webhook_id, &event_type, &raw_body).await?;
    process_event(pool, account_id, &envelope).await?;

    Ok(())
}

async fn webhook_already_processed(pool: &SqlitePool, webhook_id: &str) -> AppResult<bool> {
    let row = sqlx::query("SELECT id FROM porkbun_webhook_events WHERE id = ?")
        .bind(webhook_id)
        .fetch_optional(pool)
        .await?;
    Ok(row.is_some())
}

async fn store_webhook_event(
    pool: &SqlitePool,
    account_id: &str,
    webhook_id: &str,
    event_type: &str,
    raw_body: &[u8],
) -> AppResult<()> {
    let payload_json = std::str::from_utf8(raw_body)
        .map(ToString::to_string)
        .unwrap_or_else(|_| String::from_utf8_lossy(raw_body).into_owned());

    sqlx::query(
        "INSERT INTO porkbun_webhook_events (id, porkbun_account_id, event_type, payload_json)
         VALUES (?, ?, ?, ?)",
    )
    .bind(webhook_id)
    .bind(account_id)
    .bind(event_type)
    .bind(payload_json)
    .execute(pool)
    .await?;

    Ok(())
}

async fn process_event(
    pool: &SqlitePool,
    account_id: &str,
    envelope: &WebhookEnvelope,
) -> AppResult<()> {
    match envelope.event.as_str() {
        "domain.registered" | "domain.renewed" | "domain.transfer.completed" => {
            if let Some(domain_name) = envelope
                .data
                .get("domain")
                .and_then(|value| value.as_str())
                .map(str::trim)
                .filter(|value| !value.is_empty())
            {
                let previous_expiry = existing_domain_expiry(pool, domain_name).await?;
                let domain_id =
                    upsert_domain_from_webhook(pool, account_id, domain_name, &envelope.data)
                        .await?;
                let new_expiry = envelope
                    .data
                    .get("expireDate")
                    .and_then(|value| value.as_str())
                    .and_then(pb_date_to_iso);
                let amount = webhook_amount(&envelope.data);

                if envelope.event == "domain.renewed" {
                    mark_renewal_paid_and_schedule_next(
                        pool,
                        &domain_id,
                        domain_name,
                        previous_expiry.as_deref(),
                        new_expiry.as_deref(),
                        amount,
                    )
                    .await
                    .map_err(AppError::BadRequest)?;
                } else if let Some(expiry_date) = new_expiry.as_deref() {
                    let domain = domain::find_by_id(pool, &domain_id).await?;
                    ensure_renewal_invoice(
                        pool,
                        &domain_id,
                        domain_name,
                        expiry_date,
                        amount.or(domain.renewal_price),
                        &domain.renewal_currency,
                    )
                    .await
                    .map_err(AppError::BadRequest)?;
                }
            }
        }
        "domain.expiring" => {
            if let Some(domain_name) = envelope.data.get("domain").and_then(|value| value.as_str())
            {
                update_domain_expiry(pool, account_id, domain_name, &envelope.data).await?;
                if let Some(row) = sqlx::query(
                    "SELECT id, renewal_price, renewal_currency FROM domains
                     WHERE name = ? COLLATE NOCASE AND porkbun_account_id = ?",
                )
                .bind(domain_name)
                .bind(account_id)
                .fetch_optional(pool)
                .await?
                {
                    let domain_id: String = row.get("id");
                    let renewal_price: Option<f64> = row.get("renewal_price");
                    let renewal_currency: String = row.get("renewal_currency");
                    if let Some(expiry_date) = envelope
                        .data
                        .get("expireDate")
                        .and_then(|value| value.as_str())
                        .and_then(pb_date_to_iso)
                    {
                        ensure_renewal_invoice(
                            pool,
                            &domain_id,
                            domain_name,
                            &expiry_date,
                            renewal_price,
                            &renewal_currency,
                        )
                        .await
                        .map_err(AppError::BadRequest)?;
                    }
                }
            }
        }
        "dns.record.created" | "dns.record.updated" | "dns.record.deleted" => {
            tracing::info!(
                event = %envelope.event,
                account_id,
                "received Porkbun DNS webhook; sync account to refresh local DNS"
            );
        }
        "webhook.test" => {
            tracing::info!(account_id, "received Porkbun webhook.test event");
        }
        other => {
            tracing::info!(event = %other, account_id, "received unhandled Porkbun webhook event");
        }
    }
    Ok(())
}

async fn existing_domain_expiry(pool: &SqlitePool, domain_name: &str) -> AppResult<Option<String>> {
    let row = sqlx::query("SELECT expiry_date FROM domains WHERE name = ? COLLATE NOCASE")
        .bind(domain_name)
        .fetch_optional(pool)
        .await?;
    Ok(row.and_then(|row| row.get::<Option<String>, _>("expiry_date")))
}

fn webhook_amount(data: &serde_json::Value) -> Option<f64> {
    ["cost", "price", "amount"]
        .iter()
        .find_map(|field| data.get(*field))
        .and_then(|value| {
            if let Some(number) = value.as_f64() {
                if number > 100.0 {
                    Some(number / 100.0)
                } else {
                    Some(number)
                }
            } else {
                value.as_str().and_then(parse_usd_price)
            }
        })
}

async fn upsert_domain_from_webhook(
    pool: &SqlitePool,
    account_id: &str,
    domain_name: &str,
    data: &serde_json::Value,
) -> AppResult<String> {
    let existing = sqlx::query("SELECT id FROM domains WHERE name = ? COLLATE NOCASE")
        .bind(domain_name)
        .fetch_optional(pool)
        .await?;

    let expiry_date = data
        .get("expireDate")
        .and_then(|value| value.as_str())
        .and_then(pb_date_to_iso);
    let purchase_amount = webhook_amount(data);

    if let Some(row) = existing {
        let domain_id: String = row.get("id");
        domain::update(
            pool,
            &domain_id,
            domain::UpdateDomain {
                porkbun_account_id: Some(account_id.to_string()),
                registrar: Some("Porkbun".to_string()),
                dns_provider: Some("Porkbun".to_string()),
                expiry_date: expiry_date.clone(),
                renewal_price: purchase_amount,
                status: Some("active".to_string()),
                ..Default::default()
            },
        )
        .await?;
        return Ok(domain_id);
    }

    let created = domain::create(
        pool,
        domain::CreateDomain {
            name: domain_name.to_string(),
            owner_person_id: None,
            purchased_for_person_id: None,
            purchased_from_website_id: None,
            managed_by_website_id: None,
            registrar: Some("Porkbun".to_string()),
            registrar_account: None,
            registrar_provider_account_id: None,
            purchase_date: None,
            purchase_price: purchase_amount,
            purchase_currency: Some("USD".to_string()),
            renewal_price: purchase_amount,
            renewal_currency: None,
            expiry_date,
            auto_renew: None,
            registration_years: None,
            nameservers: None,
            cloudflare_account_id: None,
            cloudflare_zone_id: None,
            porkbun_account_id: Some(account_id.to_string()),
            arvan_account_id: None,
            dns_provider: Some("Porkbun".to_string()),
            whois_privacy: None,
            status: Some("active".to_string()),
            notes: Some("Created from Porkbun webhook".to_string()),
        },
    )
    .await?;

    Ok(created.id)
}

async fn update_domain_expiry(
    pool: &SqlitePool,
    account_id: &str,
    domain_name: &str,
    data: &serde_json::Value,
) -> AppResult<()> {
    let Some(row) = sqlx::query(
        "SELECT id FROM domains WHERE name = ? COLLATE NOCASE AND porkbun_account_id = ?",
    )
    .bind(domain_name)
    .bind(account_id)
    .fetch_optional(pool)
    .await?
    else {
        return Ok(());
    };

    let domain_id: String = row.get("id");
    let expiry_date = data
        .get("expireDate")
        .and_then(|value| value.as_str())
        .and_then(pb_date_to_iso);

    domain::update(
        pool,
        &domain_id,
        domain::UpdateDomain {
            expiry_date,
            ..Default::default()
        },
    )
    .await?;

    Ok(())
}

fn header_value(headers: &HeaderMap, name: &str) -> AppResult<String> {
    headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .ok_or_else(|| AppError::BadRequest(format!("missing {name} header")))
}

fn constant_time_eq(left: &[u8], right: &[u8]) -> bool {
    if left.len() != right.len() {
        return false;
    }
    left.iter()
        .zip(right.iter())
        .fold(0_u8, |acc, (a, b)| acc | (a ^ b))
        == 0
}

mod hex {
    pub fn encode(bytes: impl AsRef<[u8]>) -> String {
        bytes
            .as_ref()
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect()
    }
}
