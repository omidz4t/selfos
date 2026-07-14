use chrono::{Datelike, NaiveDate, Utc};
use sqlx::{Row, SqlitePool};

use crate::entities::server_invoice::{self, CreateServerInvoice, UpdateServerInvoice};

use super::client::{monthly_price_for_server, HetznerClient};

#[derive(Debug, Clone, Default)]
pub struct InvoiceSyncSummary {
    pub invoices_created: usize,
    pub invoices_updated: usize,
    pub invoices_skipped: usize,
}

pub async fn sync_invoices_for_account(
    pool: &SqlitePool,
    hetzner_account_id: &str,
    client: &HetznerClient,
) -> Result<InvoiceSyncSummary, String> {
    let servers = load_account_servers(pool, hetzner_account_id).await?;
    if servers.is_empty() {
        return Ok(InvoiceSyncSummary::default());
    }

    let pricing = client.pricing().await.map_err(|error| error.to_string())?;
    let through = Utc::now().date_naive();
    let mut summary = InvoiceSyncSummary::default();

    for server in servers {
        let Some((amount, currency)) =
            monthly_price_for_server(&pricing, &server.server_type, &server.region)
        else {
            summary.invoices_skipped += 1;
            continue;
        };

        let periods = billing_periods_for_server(&server.purchase_date, through);
        if periods.is_empty() {
            summary.invoices_skipped += 1;
            continue;
        }

        for period in periods {
            match upsert_monthly_invoice(pool, &server, amount, &currency, &period).await? {
                UpsertAction::Created => summary.invoices_created += 1,
                UpsertAction::Updated => summary.invoices_updated += 1,
            }
        }
    }

    Ok(summary)
}

pub fn billing_periods_for_server(
    purchase_date: &Option<String>,
    through: NaiveDate,
) -> Vec<String> {
    let start = purchase_date
        .as_deref()
        .and_then(parse_billing_start_month)
        .unwrap_or_else(current_billing_period);

    billing_periods_between(&start, &month_period(through))
}

pub fn billing_periods_between(start: &str, end: &str) -> Vec<String> {
    let Some((start_year, start_month)) = parse_year_month(start) else {
        return vec![current_billing_period()];
    };
    let Some((end_year, end_month)) = parse_year_month(end) else {
        return vec![current_billing_period()];
    };

    if (start_year, start_month) > (end_year, end_month) {
        return vec![end.to_string()];
    }

    let mut periods = Vec::new();
    let mut year = start_year;
    let mut month = start_month;

    loop {
        periods.push(format!("{year:04}-{month:02}"));
        if year == end_year && month == end_month {
            break;
        }
        month += 1;
        if month > 12 {
            month = 1;
            year += 1;
        }
    }

    periods
}

pub fn count_billing_records_for_servers(
    servers: &[super::client::HetznerServer],
    pricing: &super::client::HetznerPricing,
) -> usize {
    let through = Utc::now().date_naive();
    servers
        .iter()
        .filter(|server| {
            monthly_price_for_server(pricing, &server.server_type.name, &server.location.name)
                .is_some()
        })
        .map(|server| billing_periods_for_server(&Some(server.created.clone()), through).len())
        .sum()
}

#[derive(Debug, Clone)]
struct AccountServer {
    id: String,
    hetzner_server_id: String,
    server_type: String,
    region: String,
    name: String,
    purchase_date: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum UpsertAction {
    Created,
    Updated,
}

async fn load_account_servers(
    pool: &SqlitePool,
    hetzner_account_id: &str,
) -> Result<Vec<AccountServer>, String> {
    let rows = sqlx::query(
        "SELECT id, hetzner_server_id, server_type, region, name, purchase_date
         FROM servers
         WHERE hetzner_account_id = ?
           AND hetzner_server_id IS NOT NULL",
    )
    .bind(hetzner_account_id)
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;

    let mut servers = Vec::new();
    for row in rows {
        let hetzner_server_id: Option<String> = row.get("hetzner_server_id");
        let server_type: Option<String> = row.get("server_type");
        let region: Option<String> = row.get("region");
        let Some(hetzner_server_id) = hetzner_server_id else {
            continue;
        };
        let server_type = server_type.unwrap_or_default();
        let region = region.unwrap_or_default();
        if server_type.trim().is_empty() || region.trim().is_empty() {
            continue;
        }
        servers.push(AccountServer {
            id: row.get("id"),
            hetzner_server_id,
            server_type,
            region,
            name: row.get("name"),
            purchase_date: row.get("purchase_date"),
        });
    }

    Ok(servers)
}

async fn upsert_monthly_invoice(
    pool: &SqlitePool,
    server: &AccountServer,
    amount: f64,
    currency: &str,
    period: &str,
) -> Result<UpsertAction, String> {
    let invoice_number = format!("hetzner:{period}:{}", server.hetzner_server_id);
    let description = Some(format!(
        "Hetzner {} · {} ({})",
        server.server_type, server.name, server.region
    ));
    let status = "paid".to_string();

    let existing_id: Option<String> =
        sqlx::query_scalar("SELECT id FROM server_invoices WHERE invoice_number = ?")
            .bind(&invoice_number)
            .fetch_optional(pool)
            .await
            .map_err(|error| error.to_string())?;

    if let Some(existing_id) = existing_id {
        server_invoice::update(
            pool,
            &existing_id,
            UpdateServerInvoice {
                server_id: Some(server.id.clone()),
                person_id: None,
                period_start: Some(period.to_string()),
                period_end: Some(period.to_string()),
                amount: Some(amount),
                currency: Some(currency.to_string()),
                due_date: Some(period.to_string()),
                paid_date: Some(period.to_string()),
                status: Some(status),
                description: description.clone(),
                invoice_number: Some(invoice_number),
                invoice_url: invoice_url(),
            },
        )
        .await
        .map_err(|error| error.to_string())?;
        return Ok(UpsertAction::Updated);
    }

    server_invoice::create(
        pool,
        CreateServerInvoice {
            server_id: server.id.clone(),
            person_id: None,
            period_start: Some(period.to_string()),
            period_end: Some(period.to_string()),
            amount,
            currency: Some(currency.to_string()),
            due_date: Some(period.to_string()),
            paid_date: Some(period.to_string()),
            status: Some(status),
            description,
            invoice_number: Some(invoice_number),
            invoice_url: invoice_url(),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(UpsertAction::Created)
}

fn parse_billing_start_month(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.len() >= 7 && trimmed.as_bytes().get(4) == Some(&b'-') {
        let prefix = &trimmed[..7];
        if parse_year_month(prefix).is_some() {
            return Some(prefix.to_string());
        }
    }

    NaiveDate::parse_from_str(trimmed, "%Y-%m-%d")
        .ok()
        .map(month_period)
}

fn parse_year_month(value: &str) -> Option<(i32, u32)> {
    let trimmed = value.trim();
    if trimmed.len() < 7 {
        return None;
    }
    let year: i32 = trimmed.get(0..4)?.parse().ok()?;
    let month: u32 = trimmed.get(5..7)?.parse().ok()?;
    if !(1..=12).contains(&month) {
        return None;
    }
    Some((year, month))
}

fn month_period(date: NaiveDate) -> String {
    format!("{:04}-{:02}", date.year(), date.month())
}

fn current_billing_period() -> String {
    month_period(Utc::now().date_naive())
}

fn invoice_url() -> Option<String> {
    Some("https://console.hetzner.cloud/projects".to_string())
}

#[cfg(test)]
mod tests {
    use super::{billing_periods_between, billing_periods_for_server};
    use chrono::NaiveDate;

    #[test]
    fn billing_periods_span_created_month_through_current() {
        let periods = billing_periods_for_server(
            &Some("2024-03-15T10:00:00Z".to_string()),
            NaiveDate::from_ymd_opt(2024, 5, 1).expect("valid date"),
        );
        assert_eq!(periods, vec!["2024-03", "2024-04", "2024-05"]);
    }

    #[test]
    fn billing_periods_default_to_current_month_without_purchase_date() {
        let periods =
            billing_periods_for_server(&None, NaiveDate::from_ymd_opt(2026, 6, 1).unwrap());
        assert_eq!(periods.len(), 1);
        assert!(periods[0].starts_with("2026-"));
    }

    #[test]
    fn billing_periods_between_handles_year_boundary() {
        let periods = billing_periods_between("2024-11", "2025-02");
        assert_eq!(periods, vec!["2024-11", "2024-12", "2025-01", "2025-02"]);
    }
}
