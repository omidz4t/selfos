use chrono::{Datelike, NaiveDate, Utc};
use sqlx::{Row, SqlitePool};
use std::collections::HashMap;

use crate::entities::server_invoice::{self, CreateServerInvoice, UpdateServerInvoice};

use super::client::{
    normalize_invoice_date, resolve_invoice_instance_id, LinodeClient, LinodeInvoice,
    LinodeInvoiceItem,
};

/// How many open service months (including the current month) to project as prebills.
const PREBILL_MONTHS_AHEAD: i32 = 3;

const PREBILL_STATUS: &str = "prebill";

#[derive(Debug, Clone, Default)]
pub struct InvoiceSyncSummary {
    pub invoices_created: usize,
    pub invoices_updated: usize,
    pub invoices_skipped: usize,
}

pub async fn sync_invoices_for_account(
    pool: &SqlitePool,
    linode_account_id: &str,
    client: &LinodeClient,
) -> Result<InvoiceSyncSummary, String> {
    let servers = load_account_servers(pool, linode_account_id).await?;
    if servers.is_empty() {
        return Ok(InvoiceSyncSummary::default());
    }

    let server_map: HashMap<String, String> = servers
        .iter()
        .map(|server| (server.linode_instance_id.clone(), server.id.clone()))
        .collect();

    let invoices = client
        .list_all_invoices()
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = InvoiceSyncSummary::default();

    for invoice in invoices {
        let items = client
            .list_invoice_items(invoice.id)
            .await
            .map_err(|error| error.to_string())?;

        for item in items {
            match upsert_invoice_item(pool, &invoice, &item, &server_map).await? {
                UpsertAction::Created => summary.invoices_created += 1,
                UpsertAction::Updated => summary.invoices_updated += 1,
                UpsertAction::Skipped => summary.invoices_skipped += 1,
            }
        }
    }

    let prebill_summary =
        sync_prebills_for_account(pool, linode_account_id, &servers, client).await?;
    summary.invoices_created += prebill_summary.invoices_created;
    summary.invoices_updated += prebill_summary.invoices_updated;
    summary.invoices_skipped += prebill_summary.invoices_skipped;

    Ok(summary)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum UpsertAction {
    Created,
    Updated,
    Skipped,
}

async fn upsert_invoice_item(
    pool: &SqlitePool,
    invoice: &LinodeInvoice,
    item: &LinodeInvoiceItem,
    server_map: &HashMap<String, String>,
) -> Result<UpsertAction, String> {
    let linode_id = match resolve_invoice_instance_id(item) {
        Some(value) => value,
        None => return Ok(UpsertAction::Skipped),
    };

    let server_id = match server_map.get(&linode_id) {
        Some(value) => value.clone(),
        None => return Ok(UpsertAction::Skipped),
    };

    let invoice_number = invoice_number_for_item(invoice.id, &linode_id, item);
    let description = item
        .label
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| Some(format!("Linode instance {linode_id}")));

    let amount = item.total.unwrap_or(item.amount);
    let status = "paid".to_string();
    let invoice_date = normalize_invoice_date(&invoice.date);

    // Drop legacy per-instance prebills for this period (account rollup is rebuilt after sync).
    if let Some(period) = period_key_from_value(item.from.as_deref()) {
        delete_prebill_by_number(pool, &legacy_instance_prebill_number(&period, &linode_id))
            .await?;
    }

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
                server_id: Some(server_id),
                person_id: None,
                period_start: item.from.clone(),
                period_end: item.to.clone(),
                amount: Some(amount),
                currency: Some("USD".to_string()),
                due_date: Some(invoice_date.clone()),
                paid_date: Some(invoice_date.clone()),
                status: Some(status),
                description,
                invoice_number: Some(invoice_number),
                invoice_url: invoice_url(invoice.id),
            },
        )
        .await
        .map_err(|error| error.to_string())?;
        return Ok(UpsertAction::Updated);
    }

    server_invoice::create(
        pool,
        CreateServerInvoice {
            server_id,
            person_id: None,
            period_start: item.from.clone(),
            period_end: item.to.clone(),
            amount,
            currency: Some("USD".to_string()),
            due_date: Some(invoice_date.clone()),
            paid_date: Some(invoice_date.clone()),
            status: Some(status),
            description,
            invoice_number: Some(invoice_number),
            invoice_url: invoice_url(invoice.id),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(UpsertAction::Created)
}

/// Project upcoming Linode charges that are not yet closed invoices.
///
/// Linode generates one account invoice on the **1st** for the prior month.
/// Until then, create a **single** `server_invoices` row per account per open
/// service month (`status = prebill`) with the summed estimate so the finance
/// calendar shows one event, not one per Linode.
async fn sync_prebills_for_account(
    pool: &SqlitePool,
    linode_account_id: &str,
    servers: &[AccountServer],
    client: &LinodeClient,
) -> Result<InvoiceSyncSummary, String> {
    let type_prices = load_type_monthly_prices(client).await;
    let today = Utc::now().date_naive();
    let open_periods = open_prebill_periods(today, PREBILL_MONTHS_AHEAD);
    let mut summary = InvoiceSyncSummary::default();

    let account_label = load_account_label(pool, linode_account_id).await?;
    let keep_numbers: Vec<String> = open_periods
        .iter()
        .map(|period| account_prebill_number(period, linode_account_id))
        .collect();

    // Drop legacy per-instance prebills and periods that are no longer projected.
    cleanup_account_prebills(pool, servers, &keep_numbers).await?;

    let billable: Vec<&AccountServer> = servers
        .iter()
        .filter(|server| server_is_billable(&server.status))
        .collect();
    if billable.is_empty() {
        return Ok(summary);
    }

    // Anchor row needs a server_id FK — prefer the first billable server.
    let anchor = billable[0];

    // Keep `servers.monthly_cost` in sync so the finance asset dashboard (and
    // other UIs that only read the column) show a real monthly total.
    for server in &billable {
        if let Some(estimate) = estimate_monthly_amount(pool, server, &type_prices).await? {
            persist_server_monthly_cost(pool, &server.id, estimate).await?;
        }
    }

    for period in &open_periods {
        let mut amount = 0.0_f64;
        let mut included: Vec<&AccountServer> = Vec::new();

        for server in &billable {
            if real_invoice_covers_period(pool, &server.id, &server.linode_instance_id, period)
                .await?
            {
                continue;
            }
            let Some(estimate) = estimate_monthly_amount(pool, server, &type_prices).await? else {
                continue;
            };
            amount += estimate;
            included.push(server);
        }

        if included.is_empty() || amount <= 0.0 {
            delete_prebill_by_number(pool, &account_prebill_number(period, linode_account_id))
                .await?;
            summary.invoices_skipped += 1;
            continue;
        }

        match upsert_account_prebill(
            pool,
            linode_account_id,
            anchor,
            period,
            amount,
            &account_label,
            &included,
        )
        .await?
        {
            UpsertAction::Created => summary.invoices_created += 1,
            UpsertAction::Updated => summary.invoices_updated += 1,
            UpsertAction::Skipped => summary.invoices_skipped += 1,
        }
    }

    Ok(summary)
}

async fn upsert_account_prebill(
    pool: &SqlitePool,
    linode_account_id: &str,
    anchor: &AccountServer,
    period: &str,
    amount: f64,
    account_label: &str,
    included: &[&AccountServer],
) -> Result<UpsertAction, String> {
    let invoice_number = account_prebill_number(period, linode_account_id);
    let due_date = prebill_due_date(period).ok_or_else(|| {
        format!("invalid prebill period '{period}' for account {linode_account_id}")
    })?;
    let (period_start, period_end) = period_bounds(period).ok_or_else(|| {
        format!("invalid prebill period '{period}' for account {linode_account_id}")
    })?;

    let names: Vec<&str> = included.iter().map(|server| server.name.as_str()).collect();
    let description = Some(format_account_prebill_description(
        account_label,
        included.len(),
        &names,
    ));

    let existing_id: Option<String> =
        sqlx::query_scalar("SELECT id FROM server_invoices WHERE invoice_number = ?")
            .bind(&invoice_number)
            .fetch_optional(pool)
            .await
            .map_err(|error| error.to_string())?;

    if let Some(existing_id) = existing_id {
        let existing_status: Option<String> =
            sqlx::query_scalar("SELECT status FROM server_invoices WHERE id = ?")
                .bind(&existing_id)
                .fetch_optional(pool)
                .await
                .map_err(|error| error.to_string())?;
        if existing_status.as_deref() != Some(PREBILL_STATUS) {
            return Ok(UpsertAction::Skipped);
        }

        server_invoice::update(
            pool,
            &existing_id,
            UpdateServerInvoice {
                server_id: Some(anchor.id.clone()),
                person_id: None,
                period_start: Some(period_start),
                period_end: Some(period_end),
                amount: Some(amount),
                currency: Some("USD".to_string()),
                due_date: Some(due_date),
                paid_date: None,
                status: Some(PREBILL_STATUS.to_string()),
                description,
                invoice_number: Some(invoice_number),
                invoice_url: Some("https://cloud.linode.com/account/billing".to_string()),
            },
        )
        .await
        .map_err(|error| error.to_string())?;
        return Ok(UpsertAction::Updated);
    }

    server_invoice::create(
        pool,
        CreateServerInvoice {
            server_id: anchor.id.clone(),
            person_id: None,
            period_start: Some(period_start),
            period_end: Some(period_end),
            amount,
            currency: Some("USD".to_string()),
            due_date: Some(due_date),
            paid_date: None,
            status: Some(PREBILL_STATUS.to_string()),
            description,
            invoice_number: Some(invoice_number),
            invoice_url: Some("https://cloud.linode.com/account/billing".to_string()),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(UpsertAction::Created)
}

async fn estimate_monthly_amount(
    pool: &SqlitePool,
    server: &AccountServer,
    type_prices: &HashMap<String, f64>,
) -> Result<Option<f64>, String> {
    if let Some(cost) = server.monthly_cost.filter(|value| *value > 0.0) {
        return Ok(Some(cost));
    }

    if let Some(server_type) = server.server_type.as_deref() {
        if let Some(price) = type_prices.get(server_type).copied().filter(|value| *value > 0.0)
        {
            return Ok(Some(price));
        }
    }

    // Prefer the highest recent paid amount (full months beat partial first-month charges).
    let last_amounts: Vec<f64> = sqlx::query_scalar(
        "SELECT amount FROM server_invoices
         WHERE server_id = ?
           AND status != ?
           AND (invoice_number IS NULL OR invoice_number NOT LIKE 'linode:prebill:%')
         ORDER BY due_date DESC, created_at DESC
         LIMIT 6",
    )
    .bind(&server.id)
    .bind(PREBILL_STATUS)
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;

    let best = last_amounts
        .into_iter()
        .filter(|value| *value > 0.0)
        .fold(None, |acc: Option<f64>, value| {
            Some(acc.map_or(value, |prev| prev.max(value)))
        });

    Ok(best)
}

/// Write estimated monthly cost onto the server row when the column is empty.
async fn persist_server_monthly_cost(
    pool: &SqlitePool,
    server_id: &str,
    amount: f64,
) -> Result<(), String> {
    if amount <= 0.0 {
        return Ok(());
    }
    sqlx::query(
        "UPDATE servers
         SET monthly_cost = ?,
             currency = COALESCE(NULLIF(TRIM(currency), ''), 'USD'),
             billing_period = COALESCE(NULLIF(TRIM(billing_period), ''), 'monthly'),
             updated_at = datetime('now')
         WHERE id = ?
           AND (monthly_cost IS NULL OR monthly_cost <= 0)",
    )
    .bind(amount)
    .bind(server_id)
    .execute(pool)
    .await
    .map_err(|error| error.to_string())?;
    Ok(())
}

async fn real_invoice_covers_period(
    pool: &SqlitePool,
    server_id: &str,
    linode_instance_id: &str,
    period: &str,
) -> Result<bool, String> {
    let like_period = format!("{period}%");
    let like_number = format!("linode:%:{linode_instance_id}:{period}%");

    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM server_invoices
         WHERE server_id = ?
           AND status != ?
           AND (
             period_start LIKE ?
             OR invoice_number LIKE ?
           )
           AND (invoice_number IS NULL OR invoice_number NOT LIKE 'linode:prebill:%')",
    )
    .bind(server_id)
    .bind(PREBILL_STATUS)
    .bind(&like_period)
    .bind(&like_number)
    .fetch_one(pool)
    .await
    .map_err(|error| error.to_string())?;

    Ok(count > 0)
}

/// Keep only account-level prebill numbers in `keep_numbers`; delete legacy
/// per-instance prebills and closed periods for this account's servers.
async fn cleanup_account_prebills(
    pool: &SqlitePool,
    servers: &[AccountServer],
    keep_numbers: &[String],
) -> Result<(), String> {
    let server_ids: Vec<String> = servers.iter().map(|server| server.id.clone()).collect();
    if server_ids.is_empty() {
        return Ok(());
    }

    let placeholders = server_ids
        .iter()
        .map(|_| "?")
        .collect::<Vec<_>>()
        .join(", ");
    let sql = format!(
        "SELECT id, invoice_number FROM server_invoices
         WHERE status = ?
           AND server_id IN ({placeholders})
           AND invoice_number LIKE 'linode:prebill:%'"
    );

    let mut query = sqlx::query(&sql).bind(PREBILL_STATUS);
    for server_id in &server_ids {
        query = query.bind(server_id);
    }

    let rows = query
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    for row in rows {
        let id: String = row.get("id");
        let invoice_number: String = row.get("invoice_number");
        if !keep_numbers.iter().any(|keep| keep == &invoice_number) {
            let _ = server_invoice::delete(pool, &id).await;
        }
    }

    Ok(())
}

async fn load_account_label(pool: &SqlitePool, linode_account_id: &str) -> Result<String, String> {
    let row = sqlx::query(
        "SELECT account_username, account_email FROM linode_accounts WHERE id = ?",
    )
    .bind(linode_account_id)
    .fetch_optional(pool)
    .await
    .map_err(|error| error.to_string())?;

    let Some(row) = row else {
        return Ok("Linode".to_string());
    };

    let username: Option<String> = row.get("account_username");
    let email: Option<String> = row.get("account_email");
    Ok(username
        .filter(|value| !value.trim().is_empty())
        .or_else(|| email.filter(|value| !value.trim().is_empty()))
        .unwrap_or_else(|| "Linode".to_string()))
}

async fn delete_prebill_by_number(pool: &SqlitePool, invoice_number: &str) -> Result<(), String> {
    let existing_id: Option<String> = sqlx::query_scalar(
        "SELECT id FROM server_invoices WHERE invoice_number = ? AND status = ?",
    )
    .bind(invoice_number)
    .bind(PREBILL_STATUS)
    .fetch_optional(pool)
    .await
    .map_err(|error| error.to_string())?;

    if let Some(id) = existing_id {
        server_invoice::delete(pool, &id)
            .await
            .map_err(|error| error.to_string())?;
    }
    Ok(())
}

async fn load_type_monthly_prices(client: &LinodeClient) -> HashMap<String, f64> {
    match client.list_types(None).await {
        Ok(types) => types
            .into_iter()
            .filter_map(|mut plan| {
                plan.price.normalize();
                (plan.price.monthly > 0.0).then_some((plan.id, plan.price.monthly))
            })
            .collect(),
        Err(error) => {
            tracing::warn!(error = %error, "failed to load Linode types for prebill estimates");
            HashMap::new()
        }
    }
}

#[derive(Debug, Clone)]
struct AccountServer {
    id: String,
    linode_instance_id: String,
    name: String,
    server_type: Option<String>,
    monthly_cost: Option<f64>,
    status: Option<String>,
}

async fn load_account_servers(
    pool: &SqlitePool,
    linode_account_id: &str,
) -> Result<Vec<AccountServer>, String> {
    let rows = sqlx::query(
        "SELECT id, linode_instance_id, name, server_type, monthly_cost, status
         FROM servers
         WHERE linode_account_id = ?
           AND linode_instance_id IS NOT NULL",
    )
    .bind(linode_account_id)
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;

    let mut servers = Vec::new();
    for row in rows {
        let instance_id: Option<String> = row.get("linode_instance_id");
        let Some(instance_id) = instance_id else {
            continue;
        };
        servers.push(AccountServer {
            id: row.get("id"),
            linode_instance_id: instance_id,
            name: row.get("name"),
            server_type: row.get("server_type"),
            monthly_cost: row.get("monthly_cost"),
            status: row.get("status"),
        });
    }
    Ok(servers)
}

fn invoice_number_for_item(invoice_id: i64, linode_id: &str, item: &LinodeInvoiceItem) -> String {
    let from = item.from.as_deref().unwrap_or("unknown");
    format!("linode:{invoice_id}:{linode_id}:{from}")
}

/// One prebill per Linode account per service month.
fn account_prebill_number(period: &str, linode_account_id: &str) -> String {
    format!("linode:prebill:{period}:{linode_account_id}")
}

/// Older per-instance prebill keys (cleaned up on sync).
fn legacy_instance_prebill_number(period: &str, linode_instance_id: &str) -> String {
    format!("linode:prebill:{period}:{linode_instance_id}")
}

/// Full service list in the description so the finance calendar modal can show
/// every Linode covered by this account prebill.
pub fn format_account_prebill_description(
    account_label: &str,
    server_count: usize,
    server_names: &[&str],
) -> String {
    let noun = if server_count == 1 {
        "instance"
    } else {
        "instances"
    };
    if server_names.is_empty() {
        format!("Prebill · Linode {account_label} · {server_count} {noun}")
    } else {
        format!(
            "Prebill · Linode {account_label} · {server_count} {noun}: {}",
            server_names.join(", ")
        )
    }
}

fn invoice_url(invoice_id: i64) -> Option<String> {
    Some(format!(
        "https://cloud.linode.com/billing/invoices/{invoice_id}"
    ))
}

fn server_is_billable(status: &Option<String>) -> bool {
    match status.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
        None => true,
        Some(value) => {
            let lower = value.to_ascii_lowercase();
            !matches!(
                lower.as_str(),
                "deleted" | "deleting" | "offline" | "terminated"
            )
        }
    }
}

/// Service months to project as prebills, starting from the current calendar month.
pub fn open_prebill_periods(today: NaiveDate, months_ahead: i32) -> Vec<String> {
    let months = months_ahead.max(1);
    let mut periods = Vec::with_capacity(months as usize);
    let mut year = today.year();
    let mut month = today.month();

    for _ in 0..months {
        periods.push(format!("{year:04}-{month:02}"));
        month += 1;
        if month > 12 {
            month = 1;
            year += 1;
        }
    }
    periods
}

/// Linode closes the prior service month on the **1st** — that is the due date.
/// July usage → prebill due `2026-08-01` (same day real invoices appear).
pub fn prebill_due_date(period: &str) -> Option<String> {
    let (year, month) = parse_year_month(period)?;
    let (next_year, next_month) = if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    };
    Some(format!("{next_year:04}-{next_month:02}-01"))
}

/// Service window: first of period → first of next month (Linode-style).
pub fn period_bounds(period: &str) -> Option<(String, String)> {
    let due = prebill_due_date(period)?;
    Some((format!("{period}-01"), due))
}

pub fn period_key_from_value(value: Option<&str>) -> Option<String> {
    let value = value?.trim();
    if value.len() >= 7 && value.as_bytes().get(4) == Some(&b'-') {
        let prefix = &value[..7];
        if parse_year_month(prefix).is_some() {
            return Some(prefix.to_string());
        }
    }
    None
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

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::NaiveDate;

    #[test]
    fn open_prebill_periods_includes_current_and_ahead() {
        let today = NaiveDate::from_ymd_opt(2026, 7, 11).unwrap();
        assert_eq!(
            open_prebill_periods(today, 3),
            vec![
                "2026-07".to_string(),
                "2026-08".to_string(),
                "2026-09".to_string()
            ]
        );
    }

    #[test]
    fn open_prebill_periods_wraps_year() {
        let today = NaiveDate::from_ymd_opt(2026, 11, 1).unwrap();
        assert_eq!(
            open_prebill_periods(today, 3),
            vec![
                "2026-11".to_string(),
                "2026-12".to_string(),
                "2027-01".to_string()
            ]
        );
    }

    #[test]
    fn prebill_due_date_is_first_of_following_month() {
        assert_eq!(
            prebill_due_date("2026-07").as_deref(),
            Some("2026-08-01")
        );
        assert_eq!(
            prebill_due_date("2026-12").as_deref(),
            Some("2027-01-01")
        );
    }

    #[test]
    fn period_bounds_match_linode_style_window() {
        assert_eq!(
            period_bounds("2026-07"),
            Some(("2026-07-01".into(), "2026-08-01".into()))
        );
    }

    #[test]
    fn period_key_from_invoice_from_field() {
        assert_eq!(
            period_key_from_value(Some("2026-06-01T04:00:00")).as_deref(),
            Some("2026-06")
        );
        assert_eq!(period_key_from_value(Some("bogus")), None);
    }

    #[test]
    fn account_prebill_number_format() {
        assert_eq!(
            account_prebill_number("2026-07", "lac_000000006b3ynzntzi80"),
            "linode:prebill:2026-07:lac_000000006b3ynzntzi80"
        );
    }

    #[test]
    fn account_prebill_description_lists_all_instances() {
        let desc = format_account_prebill_description(
            "demo-linode",
            6,
            &[
                "madmail1",
                "mail.example.com",
                "madmail",
                "madmail-mail",
                "bedrud-test",
                "bedrud-main",
            ],
        );
        assert_eq!(
            desc,
            "Prebill · Linode demo-linode · 6 instances: madmail1, mail.example.com, madmail, madmail-mail, bedrud-test, bedrud-main"
        );
    }

    #[test]
    fn billable_status_filters_deleted() {
        assert!(server_is_billable(&Some("running".into())));
        assert!(server_is_billable(&None));
        assert!(!server_is_billable(&Some("deleted".into())));
        assert!(!server_is_billable(&Some("Deleting".into())));
    }
}
