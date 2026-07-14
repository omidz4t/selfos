mod common;

use std::path::PathBuf;

use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use http_body_util::BodyExt;
use selfos_backend::database_admin::{export_database, import_database, wipe_database};
use selfos_backend::{build_app, connect, AppState};
use tower::ServiceExt;

fn multipart_body(filename: &str, bytes: &[u8]) -> (String, Vec<u8>) {
    let boundary = "selfos-db-import-boundary";
    let mut body = Vec::new();
    body.extend_from_slice(format!("--{boundary}\r\n").as_bytes());
    body.extend_from_slice(
        format!("Content-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n")
            .as_bytes(),
    );
    body.extend_from_slice(b"Content-Type: application/octet-stream\r\n\r\n");
    body.extend_from_slice(bytes);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    (boundary.to_string(), body)
}

async fn post_multipart(
    app: &axum::Router,
    uri: &str,
    filename: &str,
    bytes: &[u8],
) -> (StatusCode, serde_json::Value) {
    let (boundary, body) = multipart_body(filename, bytes);
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(uri)
                .header(
                    "content-type",
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(body))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let resp_bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json = serde_json::from_slice(&resp_bytes).unwrap_or_else(|_| {
        serde_json::json!({ "raw": String::from_utf8_lossy(&resp_bytes) })
    });
    (status, json)
}

#[tokio::test]
async fn export_and_import_database_round_trip() {
    let temp_dir =
        std::env::temp_dir().join(format!("selfos-db-admin-test-{}", uuid::Uuid::new_v4()));
    tokio::fs::create_dir_all(&temp_dir).await.unwrap();
    let db_path = temp_dir.join("test.db");
    let database_url = format!("sqlite:{}", db_path.display());

    let pool = connect(&database_url).await.unwrap();
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS sample_flags (id INTEGER PRIMARY KEY, label TEXT NOT NULL)",
    )
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query("INSERT INTO sample_flags (label) VALUES ('alpha')")
        .execute(&pool)
        .await
        .unwrap();

    let (_filename, exported) = export_database(&pool, &database_url).await.unwrap();
    assert!(!exported.is_empty());
    pool.close().await;

    let import_pool = connect(&database_url).await.unwrap();
    let result = import_database(&import_pool, &database_url, &exported)
        .await
        .unwrap();
    // Service-level import closes the pool; HTTP handler reconnects so restart is optional.
    assert!(result.imported);

    let restarted = connect(&database_url).await.unwrap();
    let label = sqlx::query_scalar::<_, String>("SELECT label FROM sample_flags LIMIT 1")
        .fetch_one(&restarted)
        .await
        .unwrap();
    assert_eq!(label, "alpha");

    let _ = tokio::fs::remove_dir_all(&temp_dir).await;
}

#[tokio::test]
async fn database_export_endpoint_returns_attachment() {
    let dir = std::env::temp_dir().join(format!("selfos-db-admin-api-{}", uuid::Uuid::new_v4()));
    tokio::fs::create_dir_all(&dir).await.unwrap();
    let db_path: PathBuf = dir.join("api-test.db");
    let database_url = format!("sqlite:{}", db_path.display());

    let pool = connect(&database_url).await.unwrap();
    let state = AppState::new(pool, database_url).await.unwrap();
    let app = build_app(state);

    let (status, info) = common::request(&app, "GET", "/api/v1/database/info", None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        info["path"].as_str().unwrap(),
        db_path.display().to_string()
    );

    let (status, _) = common::request(&app, "GET", "/api/v1/database/export", None).await;
    assert_eq!(status, StatusCode::OK);

    let _ = tokio::fs::remove_dir_all(&dir).await;
}

#[tokio::test]
async fn wipe_database_clears_rows_but_keeps_schema() {
    let temp_dir =
        std::env::temp_dir().join(format!("selfos-db-wipe-test-{}", uuid::Uuid::new_v4()));
    tokio::fs::create_dir_all(&temp_dir).await.unwrap();
    let db_path = temp_dir.join("wipe.db");
    let database_url = format!("sqlite:{}", db_path.display());

    let pool = connect(&database_url).await.unwrap();
    sqlx::query(
        "CREATE TABLE IF NOT EXISTS sample_flags (id INTEGER PRIMARY KEY, label TEXT NOT NULL)",
    )
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query("INSERT INTO sample_flags (label) VALUES ('alpha'), ('beta')")
        .execute(&pool)
        .await
        .unwrap();

    let people_before: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM people")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(
        people_before >= 1,
        "connect should bootstrap default Me person"
    );

    let result = wipe_database(&pool, &database_url).await.unwrap();
    assert!(result.wiped);
    assert!(result.tables_cleared >= 1);
    assert!(result.rows_deleted >= 2);
    assert!(
        tokio::fs::metadata(&result.backup_path).await.is_ok(),
        "pre-wipe backup should exist"
    );

    let sample_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM sample_flags")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(sample_count, 0);

    // Schema preserved (table still exists)
    let table_exists: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'sample_flags'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(table_exists, 1);

    // Migrations preserved
    let migrations: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM _sqlx_migrations")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(migrations > 0);

    // Default identity re-bootstrapped after wipe
    let people_after: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM people")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(people_after, 1);

    pool.close().await;
    let _ = tokio::fs::remove_dir_all(&temp_dir).await;
}

#[tokio::test]
async fn wipe_database_endpoint_ok() {
    let dir = std::env::temp_dir().join(format!("selfos-db-wipe-api-{}", uuid::Uuid::new_v4()));
    tokio::fs::create_dir_all(&dir).await.unwrap();
    let db_path: PathBuf = dir.join("api-wipe.db");
    let database_url = format!("sqlite:{}", db_path.display());

    let pool = connect(&database_url).await.unwrap();
    let state = AppState::new(pool, database_url).await.unwrap();
    let app = build_app(state);

    let (status, body) = common::request(
        &app,
        "POST",
        "/api/v1/database/wipe",
        Some(serde_json::json!({})),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["wiped"], true);
    assert!(body["tables_cleared"].as_u64().unwrap() > 0);

    let _ = tokio::fs::remove_dir_all(&dir).await;
}

/// Regression: Axum defaults Multipart body limit to 2 MiB; real SelfOS DBs are larger.
#[tokio::test]
async fn database_import_endpoint_accepts_multipart_over_default_body_limit() {
    let dir = std::env::temp_dir().join(format!(
        "selfos-db-import-large-{}",
        uuid::Uuid::new_v4()
    ));
    tokio::fs::create_dir_all(&dir).await.unwrap();
    let db_path: PathBuf = dir.join("live.db");
    let database_url = format!("sqlite:{}", db_path.display());

    let pool = connect(&database_url).await.unwrap();
    // Inflate past Axum's 2 MiB default while keeping a valid SQLite file.
    sqlx::query("CREATE TABLE IF NOT EXISTS bulk_blob (id INTEGER PRIMARY KEY, data BLOB NOT NULL)")
        .execute(&pool)
        .await
        .unwrap();
    let big = vec![0xABu8; 3 * 1024 * 1024];
    sqlx::query("INSERT INTO bulk_blob (data) VALUES (?)")
        .bind(&big[..])
        .execute(&pool)
        .await
        .unwrap();
    let (_filename, payload) = export_database(&pool, &database_url).await.unwrap();
    assert!(
        payload.len() > 2 * 1024 * 1024,
        "test payload should exceed 2 MiB, got {}",
        payload.len()
    );

    let state = AppState::new(pool, database_url.clone()).await.unwrap();
    let app = build_app(state);

    let (status, body) =
        post_multipart(&app, "/api/v1/database/import", "backup.db", &payload).await;

    assert_eq!(
        status,
        StatusCode::OK,
        "expected import to accept >2MiB multipart; got {status}: {body}"
    );
    assert_eq!(body["imported"], true);
    assert_eq!(body["requires_restart"], false);

    // Pool was reconnected — API still serves data from the imported file.
    let (status, info) = common::request(&app, "GET", "/api/v1/database/info", None).await;
    assert_eq!(status, StatusCode::OK, "post-import info failed: {info}");
    assert!(info["size_bytes"].as_u64().unwrap() > 2 * 1024 * 1024);

    let _ = tokio::fs::remove_dir_all(&dir).await;
}
