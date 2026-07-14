mod common;

use axum::http::StatusCode;
use common::{get, test_app};

#[tokio::test]
async fn health_returns_ok() {
    let app = test_app().await;
    let (status, body) = get(&app, "/health").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], "ok");
    assert_eq!(body["service"], "selfos-backend");
    assert_eq!(body["websocket_connections"], 0);
}
