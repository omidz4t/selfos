mod common;

use axum::http::StatusCode;
use common::{get, post, test_app};
use serde_json::{json, Value};

#[tokio::test]
async fn global_search_requires_query() {
    let app = test_app().await;
    let (status, body): (StatusCode, Value) = get(&app, "/api/v1/search?q=").await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(body["message"]
        .as_str()
        .unwrap_or("")
        .contains("q is required"));
}

#[tokio::test]
async fn global_search_finds_servers_and_domains_by_name() {
    let app = test_app().await;

    let (server_status, _) = post(
        &app,
        "/api/v1/servers",
        json!({
            "name": "bedrud",
            "ipv4": "66.228.38.13"
        }),
    )
    .await;
    assert_eq!(server_status, StatusCode::OK);

    let (domain_status, _) = post(
        &app,
        "/api/v1/domains",
        json!({
            "name": "bedrud.net"
        }),
    )
    .await;
    assert_eq!(domain_status, StatusCode::OK);

    let (status, body): (StatusCode, Value) = get(&app, "/api/v1/search?q=bedrud").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["query"], "bedrud");

    let servers = body["servers"].as_array().expect("servers array");
    let domains = body["domains"].as_array().expect("domains array");

    assert!(servers.iter().any(|entry| entry["name"] == "bedrud"));
    assert!(domains.iter().any(|entry| entry["name"] == "bedrud.net"));
}
