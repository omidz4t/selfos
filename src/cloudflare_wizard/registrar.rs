use chrono::{Datelike, NaiveDate};
use sqlx::SqlitePool;

use crate::entities::{
    domain_invoice::{self, CreateDomainInvoice, UpdateDomainInvoice},
    provider::{self, CreateProvider},
    provider_account::{self, CreateProviderAccount},
};

use super::preview::ZonePreview;

const CLOUDFLARE_PROVIDER_NAME: &str = "Cloudflare";

pub(crate) fn has_cloudflare_registrar_metadata(zone: &ZonePreview) -> bool {
    zone.source == "registrar"
        || zone.zone_id.is_empty()
        || zone.registrar_purchase_date.is_some()
        || zone.registrar_expiry_date.is_some()
}

pub(crate) async fn resolve_cloudflare_registrar_provider_account(
    pool: &SqlitePool,
    account_email: &str,
) -> Result<String, String> {
    let email = account_email.trim();
    if email.is_empty() {
        return Err("Cloudflare account email is required".to_string());
    }

    if let Some(existing) = sqlx::query_scalar::<_, String>(
        "SELECT registrar_provider_account_id FROM domains
         WHERE registrar = ?
           AND registrar_provider_account_id IS NOT NULL
           AND TRIM(registrar_provider_account_id) != ''
         LIMIT 1",
    )
    .bind(CLOUDFLARE_PROVIDER_NAME)
    .fetch_optional(pool)
    .await
    .map_err(|error| error.to_string())?
    {
        return Ok(existing);
    }

    let provider_id = match sqlx::query_scalar::<_, String>(
        "SELECT id FROM providers WHERE LOWER(name) = LOWER(?) LIMIT 1",
    )
    .bind(CLOUDFLARE_PROVIDER_NAME)
    .fetch_optional(pool)
    .await
    .map_err(|error| error.to_string())?
    {
        Some(id) => id,
        None => {
            let created = provider::create(
                pool,
                CreateProvider {
                    name: CLOUDFLARE_PROVIDER_NAME.to_string(),
                    website: Some("https://www.cloudflare.com".to_string()),
                    api_base_url: Some("https://api.cloudflare.com/client/v4".to_string()),
                    favicon: None,
                    site_title: None,
                    site_description: None,
                },
            )
            .await
            .map_err(|error| error.to_string())?;
            created.id
        }
    };

    if let Some(existing) = sqlx::query_scalar::<_, String>(
        "SELECT id FROM provider_accounts
         WHERE provider_id = ?
           AND LOWER(account_email) = LOWER(?)
         LIMIT 1",
    )
    .bind(&provider_id)
    .bind(email)
    .fetch_optional(pool)
    .await
    .map_err(|error| error.to_string())?
    {
        return Ok(existing);
    }

    let created = provider_account::create(
        pool,
        CreateProviderAccount {
            provider_id: Some(provider_id),
            account_email: email.to_string(),
            account_name: Some(email.to_string()),
            api_key: None,
            api_secret: None,
            totp_secret: None,
            totp_enabled: None,
            is_active: Some(true),
            notes: Some("Linked from Cloudflare account sync".to_string()),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(created.id)
}

pub(crate) fn registrar_for_zone(
    zone: &ZonePreview,
    existing_registrar: Option<&str>,
) -> Option<String> {
    if !has_cloudflare_registrar_metadata(zone) {
        return None;
    }

    match existing_registrar
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        None => Some(CLOUDFLARE_PROVIDER_NAME.to_string()),
        Some(CLOUDFLARE_PROVIDER_NAME) => Some(CLOUDFLARE_PROVIDER_NAME.to_string()),
        Some(_) => None,
    }
}

pub(crate) fn registrar_provider_account_for_domain(
    existing_provider_account_id: Option<&str>,
    resolved_provider_account_id: Option<&str>,
) -> Option<String> {
    if existing_provider_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .is_some()
    {
        return None;
    }

    resolved_provider_account_id.map(str::to_string)
}

pub(crate) async fn ensure_renewal_invoice(
    pool: &SqlitePool,
    domain_id: &str,
    domain_name: &str,
    expiry_date: &str,
    renewal_price: Option<f64>,
    renewal_currency: &str,
) -> Result<bool, String> {
    let expiry = parse_date(expiry_date)?;
    let current_year = chrono::Utc::now().year();
    if expiry.year() < current_year {
        return Ok(false);
    }

    let invoice_number = renewal_invoice_number(domain_id, expiry.year());
    let period_start = subtract_one_year(expiry_date)?;
    let amount = renewal_price.unwrap_or(0.0);
    let description = format!("Cloudflare Registrar renewal for {domain_name}");

    let existing_id: Option<String> =
        sqlx::query_scalar("SELECT id FROM domain_invoices WHERE invoice_number = ?")
            .bind(&invoice_number)
            .fetch_optional(pool)
            .await
            .map_err(|error| error.to_string())?;

    if let Some(existing_id) = existing_id {
        domain_invoice::update(
            pool,
            &existing_id,
            UpdateDomainInvoice {
                period_start: Some(period_start),
                period_end: Some(expiry_date.to_string()),
                amount: Some(amount),
                currency: Some(renewal_currency.to_string()),
                due_date: Some(expiry_date.to_string()),
                description: Some(description),
                ..Default::default()
            },
        )
        .await
        .map_err(|error| error.to_string())?;
        return Ok(false);
    }

    domain_invoice::create(
        pool,
        CreateDomainInvoice {
            domain_id: domain_id.to_string(),
            person_id: None,
            period_start: Some(period_start),
            period_end: Some(expiry_date.to_string()),
            amount,
            currency: Some(renewal_currency.to_string()),
            due_date: Some(expiry_date.to_string()),
            paid_date: None,
            status: Some("pending".to_string()),
            description: Some(description),
            invoice_number: Some(invoice_number),
            invoice_url: None,
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(true)
}

fn renewal_invoice_number(domain_id: &str, expiry_year: i32) -> String {
    format!("cf-renewal:{domain_id}:{expiry_year}")
}

fn parse_date(value: &str) -> Result<NaiveDate, String> {
    NaiveDate::parse_from_str(value.trim(), "%Y-%m-%d")
        .map_err(|error| format!("invalid date {value}: {error}"))
}

fn subtract_one_year(value: &str) -> Result<String, String> {
    let date = parse_date(value)?;
    let year = date.year() - 1;
    let month = date.month();
    let day = date.day();

    let adjusted_day = if month == 2 && day == 29 { 28 } else { day };

    NaiveDate::from_ymd_opt(year, month, adjusted_day)
        .ok_or_else(|| format!("could not subtract one year from {value}"))
        .map(|date| date.format("%Y-%m-%d").to_string())
}

#[cfg(test)]
mod tests {
    use super::{
        has_cloudflare_registrar_metadata, registrar_for_zone, subtract_one_year, ZonePreview,
    };

    fn sample_zone() -> ZonePreview {
        ZonePreview {
            zone_id: "zone-1".into(),
            name: "example.com".into(),
            status: "active".into(),
            source: "zone".into(),
            dns_fetch_error: None,
            fetched_dns_count: 0,
            fetched_dns_records: vec![],
            domain_exists: false,
            existing_domain_id: None,
            will_create_domain: true,
            dns_to_create: vec![],
            dns_existing_count: 0,
            registrar_purchase_date: None,
            registrar_expiry_date: None,
            registrar_auto_renew: None,
        }
    }

    #[test]
    fn detects_registrar_metadata_from_expiry_date() {
        let mut zone = sample_zone();
        zone.registrar_expiry_date = Some("2026-10-08".into());
        assert!(has_cloudflare_registrar_metadata(&zone));
    }

    #[test]
    fn registrar_for_zone_fills_missing_registrar_only() {
        let mut zone = sample_zone();
        zone.registrar_expiry_date = Some("2026-10-08".into());

        assert_eq!(
            registrar_for_zone(&zone, None).as_deref(),
            Some("Cloudflare")
        );
        assert_eq!(
            registrar_for_zone(&zone, Some("Cloudflare")).as_deref(),
            Some("Cloudflare")
        );
        assert!(registrar_for_zone(&zone, Some("Namecheap")).is_none());
    }

    #[test]
    fn subtract_one_year_handles_leap_day() {
        assert_eq!(subtract_one_year("2024-02-29").expect("date"), "2023-02-28");
        assert_eq!(subtract_one_year("2026-10-08").expect("date"), "2025-10-08");
    }
}
