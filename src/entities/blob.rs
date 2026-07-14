//! Blob entity — repository functions and HTTP handlers.

use axum::{extract::{Path, State}, routing::get as route_get, Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::{QueryBuilder, Row, SqlitePool};
use utoipa::ToSchema;

use crate::{
    api::DeleteResponse,
    error::{AppError, AppResult, ErrorBody},
    ids,
    state::AppState,
    types,
};

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct Blob {
    pub id: String,
    pub storage_path: String,
    pub original_filename: String,
    pub mime_type: String,
    pub size_bytes: i64,
    pub sha256: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateBlob {
    pub storage_path: String,
    pub original_filename: String,
    pub mime_type: Option<String>,
    pub size_bytes: i64,
    pub sha256: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateBlob {
    pub storage_path: Option<String>,
    pub original_filename: Option<String>,
    pub mime_type: Option<String>,
    pub size_bytes: Option<i64>,
    pub sha256: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Blob {
    Blob {
        id: row.get("id"),
        storage_path: row.get("storage_path"), original_filename: row.get("original_filename"), mime_type: row.get("mime_type"), size_bytes: row.get("size_bytes"), sha256: row.get("sha256"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<Blob>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM blobs WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Blob> {
    ids::validate_for_table(pool, "blobs", id).await?;
    let row = sqlx::query("SELECT * FROM blobs WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("blob", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateBlob) -> AppResult<Blob> {
    let storage_path = req.storage_path;
let original_filename = req.original_filename;
let mime_type = req.mime_type.unwrap_or_else(|| "application/octet-stream".to_string());
let size_bytes = req.size_bytes;
let sha256 = req.sha256;
    let id = ids::generate(pool, "blobs").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO blobs (id, storage_path, original_filename, mime_type, size_bytes, sha256, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(storage_path)
        .bind(original_filename)
        .bind(mime_type)
        .bind(size_bytes)
        .bind(sha256)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateBlob) -> AppResult<Blob> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE blobs SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.storage_path {
        qb.push(", storage_path = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.original_filename {
        qb.push(", original_filename = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.mime_type {
        qb.push(", mime_type = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.size_bytes {
        qb.push(", size_bytes = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.sha256 {
        qb.push(", sha256 = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM blobs WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("blob", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/blobs",
    tag = "Blobs",
    responses(
        (status = 200, description = "List Blobs", body = Vec<Blob>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<Blob>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/blobs/{id}",
    tag = "Blobs",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Blob),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Blob>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/blobs",
    tag = "Blobs",
    request_body = CreateBlob,
    responses(
        (status = 200, description = "Created", body = Blob),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateBlob>) -> AppResult<Json<Blob>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/blobs/{id}",
    tag = "Blobs",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateBlob,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Blob),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateBlob>) -> AppResult<Json<Blob>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/blobs/{id}",
    tag = "Blobs",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Deleted", body = DeleteResponse),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn delete_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<DeleteResponse>> {
    delete(&state.pool(), &id).await?;
    Ok(Json(DeleteResponse { deleted: true, id: Some(id) }))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", route_get(list_handler).post(create_handler))
        .route("/{id}", route_get(get_handler).put(update_handler).patch(update_handler).delete(delete_handler))
}
