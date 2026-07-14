use chrono::{Datelike, NaiveDate};
use sqlx::{Row, SqlitePool};

use crate::entities::{
    domain::{self, UpdateDomain},
    domain_invoice::{self, CreateDomainInvoice, UpdateDomainInvoice},
    porkbun_account::{self, UpdatePorkbunAccount},
};

use super::client::PorkbunClient;
use super::jobs::PorkbunWizardJobManager;
const RENEWAL_PRICE_DELAY_MS: u64 = 11_000;

#[derive(Debug, Clone, Default)]
pub struct BillingSyncSummary {
    pub balance_display: Option<String>,
    pub invoices_created: usize,
    pub invoices_updated: usize,
    pub renewal_prices_fetched: usize,
    pub renewal_price_errors: usize,
}

pub async fn sync_account_billing(
    pool: &SqlitePool,
    porkbun_account_id: &str,
    client: &PorkbunClient,
    jobs: Option<(&PorkbunWizardJobManager, &str)>,
) -> Result<BillingSyncSummary, String> {
    let mut summary = BillingSyncSummary::default();

    if let Some((job_manager, job_id)) = jobs {
        job_manager
            .set_running(job_id, "Fetching Porkbun account balance…")
            .await;
    }

    match client.get_account_balance().await {
        Ok((cents, display)) => {
            summary.balance_display = Some(display.clone());
            porkbun_account::update(
                pool,
                porkbun_account_id,
                UpdatePorkbunAccount {
                    account_balance_cents: Some(cents),
                    account_balance_display: Some(display),
                    balance_synced_at: Some(chrono::Utc::now().to_rfc3339()),
                    ..Default::default()
                },
            )
            .await
            .map_err(|error| error.to_string())?;
        }
        Err(error) => {
            tracing::warn!(
                porkbun_account_id,
                error = %error,
                "failed to sync Porkbun account balance"
            );
        }
    }

    let domain_rows = sqlx::query(
        "SELECT id, name, expiry_date, renewal_price, renewal_currency
         FROM domains
         WHERE porkbun_account_id = ?
         ORDER BY name COLLATE NOCASE",
    )
    .bind(porkbun_account_id)
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;

    for (index, row) in domain_rows.iter().enumerate() {
        let domain_id: String = row.get("id");
        let domain_name: String = row.get("name");
        let expiry_date: Option<String> = row.get("expiry_date");
        let renewal_price: Option<f64> = row.get("renewal_price");
        let renewal_currency: String = row.get("renewal_currency");

        let mut price = renewal_price;
        if price.is_none() {
            if let Some((job_manager, job_id)) = jobs {
                job_manager
                    .set_running(
                        job_id,
                        &format!(
                            "Fetching renewal price for {domain_name} ({}/{})…",
                            index + 1,
                            domain_rows.len()
                        ),
                    )
                    .await;
            }

            match client.check_domain_renewal_price(&domain_name).await {
                Ok(Some(fetched)) => {
                    domain::update(
                        pool,
                        &domain_id,
                        UpdateDomain {
                            renewal_price: Some(fetched),
                            renewal_currency: Some("USD".to_string()),
                            ..Default::default()
                        },
                    )
                    .await
                    .map_err(|error| error.to_string())?;
                    price = Some(fetched);
                    summary.renewal_prices_fetched += 1;
                }
                Ok(None) => {}
                Err(error) => {
                    summary.renewal_price_errors += 1;
                    tracing::warn!(
                        domain = %domain_name,
                        error = %error,
                        "failed to fetch Porkbun renewal price"
                    );
                }
            }

            if index + 1 < domain_rows.len() {
                tokio::time::sleep(std::time::Duration::from_millis(RENEWAL_PRICE_DELAY_MS)).await;
            }
        }

        let Some(expiry_date) = expiry_date
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        else {
            continue;
        };

        match ensure_renewal_invoice(
            pool,
            &domain_id,
            &domain_name,
            expiry_date,
            price,
            &renewal_currency,
        )
        .await?
        {
            InvoiceSyncAction::Created => summary.invoices_created += 1,
            InvoiceSyncAction::Updated => summary.invoices_updated += 1,
            InvoiceSyncAction::Skipped => {}
        }
    }

    Ok(summary)
}

pub async fn mark_renewal_paid_and_schedule_next(
    pool: &SqlitePool,
    domain_id: &str,
    domain_name: &str,
    previous_expiry_date: Option<&str>,
    new_expiry_date: Option<&str>,
    amount: Option<f64>,
) -> Result<(), String> {
    if let Some(previous_expiry) = previous_expiry_date
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let invoice_number = renewal_invoice_number(domain_id, parse_year(previous_expiry)?);
        if let Some(invoice_id) = sqlx::query_scalar::<_, String>(
            "SELECT id FROM domain_invoices WHERE invoice_number = ?",
        )
        .bind(&invoice_number)
        .fetch_optional(pool)
        .await
        .map_err(|error| error.to_string())?
        {
            let mut update = UpdateDomainInvoice {
                status: Some("paid".to_string()),
                paid_date: Some(chrono::Utc::now().format("%Y-%m-%d").to_string()),
                ..Default::default()
            };
            if let Some(amount) = amount {
                update.amount = Some(amount);
            }
            domain_invoice::update(pool, &invoice_id, update)
                .await
                .map_err(|error| error.to_string())?;
        }
    }

    if let Some(new_expiry) = new_expiry_date
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        let domain = domain::find_by_id(pool, domain_id)
            .await
            .map_err(|error| error.to_string())?;
        let _ = ensure_renewal_invoice(
            pool,
            domain_id,
            domain_name,
            new_expiry,
            domain.renewal_price,
            &domain.renewal_currency,
        )
        .await?;
    }

    Ok(())
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum InvoiceSyncAction {
    Created,
    Updated,
    Skipped,
}

pub(crate) async fn ensure_renewal_invoice(
    pool: &SqlitePool,
    domain_id: &str,
    domain_name: &str,
    expiry_date: &str,
    renewal_price: Option<f64>,
    renewal_currency: &str,
) -> Result<InvoiceSyncAction, String> {
    let expiry = parse_date(expiry_date)?;
    let current_year = chrono::Utc::now().year();
    if expiry.year() < current_year {
        return Ok(InvoiceSyncAction::Skipped);
    }

    let invoice_number = renewal_invoice_number(domain_id, expiry.year());
    let period_start = subtract_one_year(expiry_date)?;
    let amount = renewal_price.unwrap_or(0.0);
    let description = format!("Porkbun renewal for {domain_name}");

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
        return Ok(InvoiceSyncAction::Updated);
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

    Ok(InvoiceSyncAction::Created)
}

fn renewal_invoice_number(domain_id: &str, expiry_year: i32) -> String {
    format!("pb-renewal:{domain_id}:{expiry_year}")
}

fn parse_year(value: &str) -> Result<i32, String> {
    Ok(parse_date(value)?.year())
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
    use super::{renewal_invoice_number, subtract_one_year};

    #[test]
    fn renewal_invoice_number_is_namespaced() {
        assert_eq!(
            renewal_invoice_number("dom_1", 2027),
            "pb-renewal:dom_1:2027"
        );
    }

    #[test]
    fn subtract_one_year_handles_leap_day() {
        assert_eq!(subtract_one_year("2024-02-29").expect("date"), "2023-02-28");
    }
}
