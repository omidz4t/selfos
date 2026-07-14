mod common;

use axum::http::StatusCode;
use common::{get, post, test_app, test_app_with_pool};
use selfos_backend::background_jobs::{create_job, CreateBackgroundJob};
use serde_json::json;

fn valid_deployment_body() -> serde_json::Value {
    json!({
        "app": "madmail",
        "linode_account_id": "linode-account-test",
        "region": "eu-central",
        "instance_type": "g6-nanode-1",
        "label": "madmail-test",
        "image": "linode/debian12",
        "root_pass": "secure-root-pass",
        "acme_email": "admin@example.com"
    })
}

#[tokio::test]
async fn start_deployment_rejects_invalid_app() {
    let app = test_app().await;
    let mut body = valid_deployment_body();
    body["app"] = json!("unknown-app");

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("madmail, bedrud, or relay"));
}

#[tokio::test]
async fn start_deployment_rejects_short_root_pass() {
    let app = test_app().await;
    let mut body = valid_deployment_body();
    body["root_pass"] = json!("short");

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("root_pass"));
}

#[tokio::test]
async fn start_deployment_rejects_missing_acme_email() {
    let app = test_app().await;
    let mut body = valid_deployment_body();
    body["acme_email"] = json!("   ");

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("acme_email"));
}

#[tokio::test]
async fn start_deployment_rejects_domain_without_domain_id() {
    let app = test_app().await;
    let body = json!({
        "app": "madmail",
        "linode_account_id": "linode-account-test",
        "region": "eu-central",
        "instance_type": "g6-nanode-1",
        "label": "madmail-test",
        "image": "linode/debian12",
        "root_pass": "secure-root-pass",
        "acme_email": "admin@example.com",
        "use_domain": true,
        "app_domain": "mail.example.com"
    });

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("domain_id"));
}

#[tokio::test]
async fn start_deployment_rejects_domain_without_app_domain() {
    let app = test_app().await;
    let body = json!({
        "app": "madmail",
        "linode_account_id": "linode-account-test",
        "region": "eu-central",
        "instance_type": "g6-nanode-1",
        "label": "madmail-test",
        "image": "linode/debian12",
        "root_pass": "secure-root-pass",
        "acme_email": "admin@example.com",
        "use_domain": true,
        "domain_id": "domain-test"
    });

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("app_domain"));
}

#[tokio::test]
async fn start_deployment_returns_pending_job_for_madmail() {
    let app = test_app().await;

    let (status, response) = post(&app, "/api/v1/deployments", valid_deployment_body()).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(response["status"], "pending");
    let job_id = response["job_id"]
        .as_str()
        .expect("job_id should be returned");
    assert!(!job_id.is_empty());

    let (job_status, job) = get(&app, &format!("/api/v1/deployment-jobs/{job_id}")).await;
    assert_eq!(job_status, StatusCode::OK);
    assert_eq!(job["id"], job_id);
    assert_eq!(job["status"], "pending");
    assert_eq!(job["summary"], serde_json::Value::Null);
}

#[tokio::test]
async fn start_deployment_returns_pending_job_for_relay() {
    let app = test_app().await;
    let mut body = valid_deployment_body();
    body["app"] = json!("relay");
    body["label"] = json!("relay-test");

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(response["status"], "pending");
}

#[tokio::test]
async fn start_deployment_returns_pending_job_for_bedrud() {
    let app = test_app().await;
    let mut body = valid_deployment_body();
    body["app"] = json!("bedrud");
    body["label"] = json!("bedrud-test");
    body["bedrud_version"] = json!("nightly-20260711");

    let (status, response) = post(&app, "/api/v1/deployments", body).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(response["status"], "pending");
}

#[tokio::test]
async fn list_bedrud_releases_returns_github_server_builds() {
    let app = test_app().await;

    let (status, response) = get(&app, "/api/v1/deployments/bedrud-releases").await;

    assert_eq!(status, StatusCode::OK);
    let releases = response["releases"]
        .as_array()
        .expect("releases array");
    assert!(
        !releases.is_empty(),
        "expected at least one Bedrud release with a server tarball"
    );
    let first = &releases[0];
    assert!(first["tag"].as_str().is_some_and(|tag| !tag.is_empty()));
    assert!(
        first["has_amd64"].as_bool() == Some(true)
            || first["has_arm64"].as_bool() == Some(true)
    );
}

#[tokio::test]
async fn get_deployment_job_returns_404_for_unknown_id() {
    let app = test_app().await;

    let (status, response) = get(&app, "/api/v1/deployment-jobs/does-not-exist").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("deployment job"));
}

#[tokio::test]
async fn get_deployment_job_returns_404_for_non_deployment_job_type() {
    let (app, pool) = test_app_with_pool().await;
    let other_job_id = create_job(
        &pool,
        CreateBackgroundJob {
            job_type: "linode_sync".to_string(),
            title: "Sync Linode".to_string(),
            payload: None,
        },
    )
    .await
    .expect("background job should insert");

    let (status, response) = get(&app, &format!("/api/v1/deployment-jobs/{other_job_id}")).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("deployment job"));
}

#[tokio::test]
async fn background_jobs_endpoint_exposes_deployment_payload() {
    let app = test_app().await;

    let (status, response) = post(&app, "/api/v1/deployments", valid_deployment_body()).await;
    assert_eq!(status, StatusCode::OK);

    let job_id = response["job_id"].as_str().expect("job_id");
    let (job_status, job) = get(&app, &format!("/api/v1/background-jobs/{job_id}")).await;

    assert_eq!(job_status, StatusCode::OK);
    assert_eq!(job["job_type"], "deployment");
    assert_eq!(job["title"], "Deploy madmail");
    assert_eq!(job["payload"]["app"], "madmail");
    assert_eq!(job["payload"]["label"], "madmail-test");
    assert_eq!(job["payload"]["region"], "eu-central");
}

#[tokio::test]
async fn madmail_sync_requires_ssh_credentials() {
    let app = test_app().await;

    let (status, response) = post(
        &app,
        "/api/v1/deployment-jobs/1859b4fc-4a37-4c97-be11-c0ab90e5653b/madmail/sync",
        json!({}),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("password or private_key"));
}

#[tokio::test]
async fn madmail_sync_rejects_nonexistent_job() {
    let app = test_app().await;

    let (status, response) = post(
        &app,
        "/api/v1/deployment-jobs/does-not-exist/madmail/sync",
        json!({ "password": "secure-root-pass" }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("not found"));
}

#[tokio::test]
async fn relay_registration_sync_requires_ssh_credentials() {
    let app = test_app().await;

    let (status, response) = post(
        &app,
        "/api/v1/deployment-jobs/1859b4fc-4a37-4c97-be11-c0ab90e5653b/relay/registration/sync",
        json!({}),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("password or private_key"));
}

#[tokio::test]
async fn relay_registration_set_requires_ssh_credentials() {
    let app = test_app().await;

    let (status, response) = post(
        &app,
        "/api/v1/deployment-jobs/1859b4fc-4a37-4c97-be11-c0ab90e5653b/relay/registration",
        json!({ "enabled": false }),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(response["message"]
        .as_str()
        .unwrap_or("")
        .contains("password or private_key"));
}
