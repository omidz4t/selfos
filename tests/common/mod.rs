#![allow(dead_code)]

use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use http_body_util::BodyExt;
use selfos_backend::{build_app, connect, state::AppState};
use tower::ServiceExt;

pub async fn test_pool() -> sqlx::SqlitePool {
    connect("sqlite::memory:").await.expect("test db")
}

pub async fn test_app() -> axum::Router {
    let (app, _pool) = test_app_with_pool().await;
    app
}

pub async fn test_app_with_pool() -> (axum::Router, sqlx::SqlitePool) {
    let pool = test_pool().await;
    let state = AppState::new(pool.clone(), "sqlite::memory:".to_string())
        .await
        .expect("app state");
    (build_app(state), pool)
}

pub async fn request(
    app: &axum::Router,
    method: &str,
    uri: &str,
    body: Option<serde_json::Value>,
) -> (StatusCode, serde_json::Value) {
    let mut req = Request::builder().method(method).uri(uri);
    let body = if let Some(json) = body {
        req = req.header("content-type", "application/json");
        Body::from(json.to_string())
    } else {
        Body::empty()
    };
    let response = app.clone().oneshot(req.body(body).unwrap()).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json: serde_json::Value = if bytes.is_empty() {
        serde_json::json!(null)
    } else {
        serde_json::from_slice(&bytes)
            .unwrap_or_else(|_| serde_json::json!({"raw": String::from_utf8_lossy(&bytes)}))
    };
    (status, json)
}

pub async fn post(
    app: &axum::Router,
    uri: &str,
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    request(app, "POST", uri, Some(body)).await
}

pub async fn get(app: &axum::Router, uri: &str) -> (StatusCode, serde_json::Value) {
    request(app, "GET", uri, None).await
}

pub async fn put(
    app: &axum::Router,
    uri: &str,
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    request(app, "PUT", uri, Some(body)).await
}

pub async fn patch(
    app: &axum::Router,
    uri: &str,
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    request(app, "PATCH", uri, Some(body)).await
}

pub async fn delete(app: &axum::Router, uri: &str) -> (StatusCode, serde_json::Value) {
    request(app, "DELETE", uri, None).await
}

pub fn id_from(resp: &serde_json::Value) -> String {
    resp["id"]
        .as_str()
        .expect("response should have string id")
        .to_owned()
}
