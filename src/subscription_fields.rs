//! Canonical values for personal subscription fields (billing cycle + status)
//! and auto-created subscription invoices for the current / next period.

use chrono::{Months, NaiveDate};
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use utoipa::ToSchema;

use crate::entities::subscription::Subscription;
use crate::entities::subscription_invoice::{self, CreateSubscriptionInvoice};
use crate::error::{AppError, AppResult};

// --- billing cycle ---

pub const WEEKLY: &str = "weekly";
pub const MONTHLY: &str = "monthly";
pub const QUARTERLY: &str = "quarterly";
pub const YEARLY: &str = "yearly";

pub const BILLING_CYCLES: &[&str] = &[WEEKLY, MONTHLY, QUARTERLY, YEARLY];

/// How often a subscription renews / is billed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum BillingCycle {
    Weekly,
    Monthly,
    Quarterly,
    Yearly,
}

pub fn normalize_billing_cycle(value: &str) -> String {
    match value.trim().to_lowercase().as_str() {
        "" => MONTHLY.to_string(),
        "week" | "weekly" | "1w" => WEEKLY.to_string(),
        "month" | "monthly" | "1m" | "mo" => MONTHLY.to_string(),
        "quarter" | "quarterly" | "3m" => QUARTERLY.to_string(),
        "year" | "yearly" | "annual" | "annually" | "1y" | "yr" => YEARLY.to_string(),
        s if BILLING_CYCLES.contains(&s) => s.to_string(),
        other => other.to_string(),
    }
}

pub fn validated_billing_cycle(value: &str) -> AppResult<String> {
    let normalized = normalize_billing_cycle(value);
    if BILLING_CYCLES.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(AppError::BadRequest(format!(
            "invalid billing_cycle `{value}` (expected one of: {})",
            BILLING_CYCLES.join(", ")
        )))
    }
}

// --- status ---

pub const ACTIVE: &str = "active";
pub const PAUSED: &str = "paused";
pub const CANCELLED: &str = "cancelled";
pub const TRIAL: &str = "trial";

pub const STATUSES: &[&str] = &[ACTIVE, PAUSED, CANCELLED, TRIAL];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum SubscriptionStatus {
    Active,
    Paused,
    Cancelled,
    Trial,
}

pub fn normalize_status(value: &str) -> String {
    match value.trim().to_lowercase().as_str() {
        "" => ACTIVE.to_string(),
        "canceled" => CANCELLED.to_string(),
        s if STATUSES.contains(&s) => s.to_string(),
        other => other.to_string(),
    }
}

pub fn validated_status(value: &str) -> AppResult<String> {
    let normalized = normalize_status(value);
    if STATUSES.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(AppError::BadRequest(format!(
            "invalid subscription status `{value}` (expected one of: {})",
            STATUSES.join(", ")
        )))
    }
}

// --- billing date helpers ---

pub fn parse_date_key(value: &str) -> Option<NaiveDate> {
    let trimmed = value.trim();
    if trimmed.len() < 10 {
        return None;
    }
    NaiveDate::parse_from_str(&trimmed[..10], "%Y-%m-%d").ok()
}

pub fn format_date_key(date: NaiveDate) -> String {
    date.format("%Y-%m-%d").to_string()
}

/// Advance a billing date by one cycle (monthly/quarterly/yearly use calendar months;
/// weekly uses +7 days). Clamps to last valid day of the target month.
pub fn advance_billing_date(date: NaiveDate, billing_cycle: &str) -> NaiveDate {
    match normalize_billing_cycle(billing_cycle).as_str() {
        WEEKLY => date + chrono::Duration::days(7),
        QUARTERLY => add_months_clamped(date, 3),
        YEARLY => add_months_clamped(date, 12),
        _ => add_months_clamped(date, 1),
    }
}

fn add_months_clamped(date: NaiveDate, months: u32) -> NaiveDate {
    date.checked_add_months(Months::new(months)).unwrap_or(date)
}

fn period_end_before_next(next: NaiveDate) -> NaiveDate {
    next.pred_opt().unwrap_or(next)
}

fn stable_invoice_number(subscription_id: &str, due_date: &str) -> String {
    format!("SUB-{subscription_id}-{due_date}")
}

/// Ensure the subscription has bill rows for:
/// 1. **Upfront / current period** on `start_date` (paid when start ≤ today)
/// 2. **Next cycle** on `next_billing_date` (pending future bill)
///
/// Idempotent via stable `invoice_number`. Also fills `next_billing_date` from
/// `start_date + cycle` when it is missing.
pub async fn ensure_subscription_bills(
    pool: &SqlitePool,
    subscription: &Subscription,
) -> AppResult<()> {
    let status = normalize_status(&subscription.status);
    if status == CANCELLED {
        return Ok(());
    }
    if !subscription.amount.is_finite() || subscription.amount <= 0.0 {
        return Ok(());
    }

    let start = subscription
        .start_date
        .as_deref()
        .and_then(parse_date_key);
    let mut next = subscription
        .next_billing_date
        .as_deref()
        .and_then(parse_date_key);

    // Default next bill from start + one cycle (one-month-upfront model).
    if next.is_none() {
        if let Some(start_date) = start {
            let computed = advance_billing_date(start_date, &subscription.billing_cycle);
            next = Some(computed);
            let next_str = format_date_key(computed);
            sqlx::query("UPDATE subscriptions SET next_billing_date = ?, updated_at = datetime('now') WHERE id = ?")
                .bind(&next_str)
                .bind(&subscription.id)
                .execute(pool)
                .await?;
        }
    }

    let today = chrono::Utc::now().date_naive();
    let name = subscription.name.trim();
    let label = if name.is_empty() {
        "Subscription"
    } else {
        name
    };

    // 1) Upfront / first period bill on start_date.
    // Only when we also know the next date (so the paid period has a clear end),
    // or when next is absent but start exists (treated as paid period start only).
    if let Some(start_date) = start {
        // Skip if start is after next (misconfigured) or equal to next (no upfront period).
        let create_upfront = match next {
            Some(n) => start_date < n,
            None => true,
        };
        if create_upfront {
            let due = format_date_key(start_date);
            let period_end = next
                .map(period_end_before_next)
                .map(format_date_key);
            let already_paid = start_date <= today;
            let status_str = if already_paid { "paid" } else { "pending" };
            let description = if already_paid {
                format!("{label} · first period (paid upfront)")
            } else {
                format!("{label} · first period")
            };
            ensure_invoice(
                pool,
                subscription,
                &due,
                start_date,
                period_end.as_deref(),
                status_str,
                if already_paid { Some(due.as_str()) } else { None },
                &description,
            )
            .await?;
        }
    }

    // 2) Future bill on next_billing_date.
    if let Some(next_date) = next {
        let due = format_date_key(next_date);
        let period_end =
            format_date_key(period_end_before_next(advance_billing_date(
                next_date,
                &subscription.billing_cycle,
            )));
        let description = format!("{label} · next billing");
        ensure_invoice(
            pool,
            subscription,
            &due,
            next_date,
            Some(period_end.as_str()),
            "pending",
            None,
            &description,
        )
        .await?;
    }

    Ok(())
}

#[allow(clippy::too_many_arguments)]
async fn ensure_invoice(
    pool: &SqlitePool,
    subscription: &Subscription,
    due_date: &str,
    period_start: NaiveDate,
    period_end: Option<&str>,
    status: &str,
    paid_date: Option<&str>,
    description: &str,
) -> AppResult<()> {
    let invoice_number = stable_invoice_number(&subscription.id, due_date);

    let existing_id: Option<String> = sqlx::query_scalar(
        "SELECT id FROM subscription_invoices WHERE invoice_number = ? LIMIT 1",
    )
    .bind(&invoice_number)
    .fetch_optional(pool)
    .await?;

    if let Some(id) = existing_id {
        // Keep amount/currency/description in sync for open (non-paid) auto bills.
        let current_status: String =
            sqlx::query_scalar("SELECT status FROM subscription_invoices WHERE id = ?")
                .bind(&id)
                .fetch_one(pool)
                .await?;
        if current_status.eq_ignore_ascii_case("paid")
            || current_status.eq_ignore_ascii_case("cancelled")
            || current_status.eq_ignore_ascii_case("void")
        {
            return Ok(());
        }
        sqlx::query(
            "UPDATE subscription_invoices SET amount = ?, currency = ?, description = ?, \
             period_start = ?, period_end = ?, status = ?, paid_date = COALESCE(paid_date, ?), \
             updated_at = datetime('now') WHERE id = ?",
        )
        .bind(subscription.amount)
        .bind(&subscription.currency)
        .bind(description)
        .bind(format_date_key(period_start))
        .bind(period_end)
        .bind(status)
        .bind(paid_date)
        .bind(&id)
        .execute(pool)
        .await?;
        return Ok(());
    }

    // Also skip if any invoice (manual) already exists for this sub + due date.
    let dup: Option<String> = sqlx::query_scalar(
        "SELECT id FROM subscription_invoices \
         WHERE subscription_id = ? AND due_date = ? LIMIT 1",
    )
    .bind(&subscription.id)
    .bind(due_date)
    .fetch_optional(pool)
    .await?;
    if dup.is_some() {
        return Ok(());
    }

    subscription_invoice::create(
        pool,
        CreateSubscriptionInvoice {
            subscription_id: subscription.id.clone(),
            person_id: Some(subscription.person_id.clone()),
            period_start: Some(format_date_key(period_start)),
            period_end: period_end.map(str::to_string),
            amount: subscription.amount,
            currency: Some(subscription.currency.clone()),
            due_date: Some(due_date.to_string()),
            paid_date: paid_date.map(str::to_string),
            status: Some(status.to_string()),
            description: Some(description.to_string()),
            invoice_number: Some(invoice_number),
            invoice_url: None,
        },
    )
    .await?;

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn advance_monthly_preserves_day() {
        let d = NaiveDate::from_ymd_opt(2026, 7, 13).unwrap();
        assert_eq!(
            advance_billing_date(d, "monthly"),
            NaiveDate::from_ymd_opt(2026, 8, 13).unwrap()
        );
    }

    #[test]
    fn advance_monthly_clamps_end_of_month() {
        let d = NaiveDate::from_ymd_opt(2026, 1, 31).unwrap();
        assert_eq!(
            advance_billing_date(d, "monthly"),
            NaiveDate::from_ymd_opt(2026, 2, 28).unwrap()
        );
    }

    #[test]
    fn advance_weekly() {
        let d = NaiveDate::from_ymd_opt(2026, 7, 13).unwrap();
        assert_eq!(
            advance_billing_date(d, "weekly"),
            NaiveDate::from_ymd_opt(2026, 7, 20).unwrap()
        );
    }
}
