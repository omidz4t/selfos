mod common;

use axum::http::StatusCode;
use common::{get, post, test_app, test_app_with_pool};
use selfos_backend::entities::arvan_account::{self, CreateArvanAccount};
use selfos_backend::entities::domain::{self, CreateDomain};

#[tokio::test]
async fn arvan_preview_rejects_invalid_api_key() {
    let app = test_app().await;
    let (status, body) = post(
        &app,
        "/api/v1/arvan-accounts/wizard/preview",
        serde_json::json!({
            "account_name": "Test Arvan",
            "account_email": "ops@example.com",
            "api_key": "definitely-not-a-valid-arvan-api-key"
        }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(body.get("error").is_some() || body.get("message").is_some());
}

#[tokio::test]
async fn arvan_preview_rejects_empty_api_key() {
    let app = test_app().await;
    let (status, body) = post(
        &app,
        "/api/v1/arvan-accounts/wizard/preview",
        serde_json::json!({
            "account_name": "Test Arvan",
            "account_email": "ops@example.com",
            "api_key": "   "
        }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    let message = body["message"].as_str().unwrap_or_default();
    assert!(message.contains("api_key"));
}

#[tokio::test]
async fn arvan_dns_list_domains_empty_without_linked_domains() {
    let app = test_app().await;
    let (status, body) = get(&app, "/api/v1/arvan-dns/domains").await;

    assert_eq!(status, StatusCode::OK);
    assert!(body.as_array().expect("domain list").is_empty());
}

#[tokio::test]
async fn arvan_dns_list_domains_returns_arvan_linked_domain() {
    let (app, pool) = test_app_with_pool().await;

    let account = arvan_account::create(
        &pool,
        CreateArvanAccount {
            account_email: "ops@example.com".to_string(),
            api_key: Some("apikey test-secret".to_string()),
            account_name: Some("Test Arvan".to_string()),
            project_id: None,
            account_balance_rials: None,
            account_balance_display: None,
            balance_synced_at: None,
            monthly_estimate_rials: None,
            monthly_estimate_display: None,
            cdn_domain_count: None,
            instances_used: None,
            cores_used: None,
            ram_used_mb: None,
            billing_synced_at: None,
            is_active: Some(true),
            notes: None,
        },
    )
    .await
    .expect("create arvan account");

    domain::create(
        &pool,
        CreateDomain {
            name: "cdn.example.com".to_string(),
            owner_person_id: None,
            purchased_for_person_id: None,
            purchased_from_website_id: None,
            managed_by_website_id: None,
            registrar: Some("Arvan Cloud".to_string()),
            registrar_account: Some("Test Arvan".to_string()),
            registrar_provider_account_id: None,
            purchase_date: None,
            purchase_price: None,
            purchase_currency: None,
            renewal_price: None,
            renewal_currency: None,
            expiry_date: None,
            auto_renew: None,
            registration_years: None,
            nameservers: None,
            cloudflare_account_id: None,
            cloudflare_zone_id: None,
            porkbun_account_id: None,
            arvan_account_id: Some(account.id.clone()),
            dns_provider: Some("Arvan".to_string()),
            whois_privacy: None,
            status: Some("active".to_string()),
            notes: None,
        },
    )
    .await
    .expect("create domain");

    let (status, body) = get(&app, "/api/v1/arvan-dns/domains").await;
    assert_eq!(status, StatusCode::OK);

    let domains = body.as_array().expect("domain list");
    assert_eq!(domains.len(), 1);
    assert_eq!(domains[0]["name"], "cdn.example.com");
    assert_eq!(domains[0]["arvan_account_id"], account.id);
    assert_eq!(domains[0]["account_email"], "ops@example.com");
}

#[tokio::test]
async fn arvan_manager_list_accounts_empty_without_api_keys() {
    let app = test_app().await;
    let (status, body) = get(&app, "/api/v1/arvan-manager/accounts").await;

    assert_eq!(status, StatusCode::OK);
    assert!(body.as_array().expect("account list").is_empty());
}
