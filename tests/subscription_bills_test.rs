mod common;

use axum::http::StatusCode;
use common::{get, id_from, post, put, test_app};
use serde_json::json;

#[tokio::test]
async fn create_subscription_auto_creates_upfront_and_next_bills() {
    let app = test_app().await;

    let (s, sub) = post(
        &app,
        "/api/v1/subscriptions",
        json!({
            "name": "Patreon Test",
            "amount": 12.0,
            "currency": "USD",
            "billing_cycle": "monthly",
            "status": "active",
            "start_date": "2026-07-13",
            "next_billing_date": "2026-08-13",
            "category": "media"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "create: {sub}");
    let subscription_id = id_from(&sub);

    let (s, invoices) = get(
        &app,
        &format!("/api/v1/subscription-invoices?subscription_id={subscription_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "list: {invoices}");
    let rows = invoices.as_array().expect("array");
    assert_eq!(rows.len(), 2, "expected 2 bills, got {invoices}");

    let by_due: std::collections::HashMap<String, &serde_json::Value> = rows
        .iter()
        .filter_map(|row| {
            row.get("due_date")
                .and_then(|v| v.as_str())
                .map(|d| (d.to_string(), row))
        })
        .collect();

    let upfront = by_due
        .get("2026-07-13")
        .expect("missing upfront bill on start_date");
    assert_eq!(upfront["status"], "paid");
    assert_eq!(upfront["amount"], 12.0);
    assert_eq!(upfront["paid_date"], "2026-07-13");

    let next = by_due
        .get("2026-08-13")
        .expect("missing next bill on next_billing_date");
    assert_eq!(next["status"], "pending");
    assert_eq!(next["amount"], 12.0);
}

#[tokio::test]
async fn create_subscription_defaults_next_billing_from_start() {
    let app = test_app().await;

    let (s, sub) = post(
        &app,
        "/api/v1/subscriptions",
        json!({
            "name": "Netflix",
            "amount": 15.0,
            "billing_cycle": "monthly",
            "start_date": "2026-07-01"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "create: {sub}");
    // ensure fills next_billing_date
    let (s, got) = get(&app, &format!("/api/v1/subscriptions/{}", id_from(&sub))).await;
    assert_eq!(s, StatusCode::OK);
    // next is computed after create via side effect update — re-fetch may show it
    // ensure also creates bills using computed next even if response snapshot is pre-update.
    // Re-list invoices.
    let id = id_from(&sub);
    let (s, invoices) = get(
        &app,
        &format!("/api/v1/subscription-invoices?subscription_id={id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "{invoices}");
    let rows = invoices.as_array().unwrap();
    assert!(
        rows.len() >= 2,
        "expected defaulted next bill + upfront, got {invoices}; sub={got}"
    );
}

#[tokio::test]
async fn update_subscription_is_idempotent_for_bills() {
    let app = test_app().await;

    let (s, sub) = post(
        &app,
        "/api/v1/subscriptions",
        json!({
            "name": "Spotify",
            "amount": 10.0,
            "billing_cycle": "monthly",
            "start_date": "2026-07-13",
            "next_billing_date": "2026-08-13"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let id = id_from(&sub);

    let (s, _) = put(
        &app,
        &format!("/api/v1/subscriptions/{id}"),
        json!({"amount": 11.0, "notes": "price bump"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);

    let (s, invoices) = get(
        &app,
        &format!("/api/v1/subscription-invoices?subscription_id={id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let rows = invoices.as_array().unwrap();
    assert_eq!(rows.len(), 2, "should not duplicate bills: {invoices}");

    // Pending next bill amount should follow subscription amount.
    let next = rows
        .iter()
        .find(|r| r["due_date"] == "2026-08-13")
        .expect("next bill");
    assert_eq!(next["amount"], 11.0);
    // Paid upfront should stay paid and not be rewritten to pending.
    let upfront = rows
        .iter()
        .find(|r| r["due_date"] == "2026-07-13")
        .expect("upfront");
    assert_eq!(upfront["status"], "paid");
}
