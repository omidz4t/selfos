//! Canonical values for people payouts (frequency + status).

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{AppError, AppResult};

// --- frequency ---

pub const WEEKLY: &str = "weekly";
pub const BIWEEKLY: &str = "biweekly";
pub const MONTHLY: &str = "monthly";
pub const QUARTERLY: &str = "quarterly";
pub const YEARLY: &str = "yearly";
pub const ONE_TIME: &str = "one_time";

pub const FREQUENCIES: &[&str] = &[WEEKLY, BIWEEKLY, MONTHLY, QUARTERLY, YEARLY, ONE_TIME];

/// How often a payout is sent.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum PayoutFrequency {
    Weekly,
    Biweekly,
    Monthly,
    Quarterly,
    Yearly,
    OneTime,
}

pub fn normalize_frequency(value: &str) -> String {
    match value.trim().to_lowercase().as_str() {
        "" => MONTHLY.to_string(),
        "week" | "weekly" | "1w" => WEEKLY.to_string(),
        "biweek" | "biweekly" | "bi-weekly" | "fortnight" | "fortnightly" | "2w" => {
            BIWEEKLY.to_string()
        }
        "month" | "monthly" | "1m" | "mo" => MONTHLY.to_string(),
        "quarter" | "quarterly" | "3m" => QUARTERLY.to_string(),
        "year" | "yearly" | "annual" | "annually" | "1y" | "yr" => YEARLY.to_string(),
        "one" | "once" | "one-time" | "onetime" | "one_time" | "single" => ONE_TIME.to_string(),
        s if FREQUENCIES.contains(&s) => s.to_string(),
        other => other.to_string(),
    }
}

pub fn validated_frequency(value: &str) -> AppResult<String> {
    let normalized = normalize_frequency(value);
    if FREQUENCIES.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(AppError::BadRequest(format!(
            "invalid payout frequency `{value}` (expected one of: {})",
            FREQUENCIES.join(", ")
        )))
    }
}

// --- status ---

pub const ACTIVE: &str = "active";
pub const PAUSED: &str = "paused";
pub const ENDED: &str = "ended";

pub const STATUSES: &[&str] = &[ACTIVE, PAUSED, ENDED];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum PayoutStatus {
    Active,
    Paused,
    Ended,
}

pub fn normalize_status(value: &str) -> String {
    match value.trim().to_lowercase().as_str() {
        "" => ACTIVE.to_string(),
        "cancel" | "cancelled" | "canceled" | "complete" | "completed" | "done" => {
            ENDED.to_string()
        }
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
            "invalid payout status `{value}` (expected one of: {})",
            STATUSES.join(", ")
        )))
    }
}
