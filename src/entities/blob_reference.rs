//! BlobReference entity — repository functions and HTTP handlers.

use axum::{extract::{Path, Query, State}, routing::get as route_get, Json, Router};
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
pub struct BlobReference {
    pub id: String,
    pub blob_id: String,
    pub reference_type: String,
    pub reference_id: String,
    pub role: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateBlobReference {
    pub blob_id: String,
    pub reference_type: String,
    pub reference_id: String,
    pub role: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateBlobReference {
    pub blob_id: Option<String>,
    pub reference_type: Option<String>,
    pub reference_id: Option<String>,
    pub role: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct BlobReferenceListParams {
    pub blob_id: Option<String>,
    pub reference_type: Option<String>,
    pub reference_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> BlobReference {
    BlobReference {
        id: row.get("id"),
        blob_id: row.get("blob_id"), reference_type: row.get("reference_type"), reference_id: row.get("reference_id"), role: row.get("role"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &BlobReferenceListParams) -> AppResult<Vec<BlobReference>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM blob_references WHERE 1=1");
    if let Some(ref v) = params.blob_id {
        qb.push(" AND blob_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.reference_type {
        qb.push(" AND reference_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.reference_id {
        qb.push(" AND reference_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<BlobReference> {
    ids::validate_for_table(pool, "blob_references", id).await?;
    let row = sqlx::query("SELECT * FROM blob_references WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("blob_reference", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateBlobReference) -> AppResult<BlobReference> {
    let blob_id = req.blob_id;
let reference_type = req.reference_type;
let reference_id = req.reference_id;
let role = req.role.unwrap_or_else(|| "attachment".to_string());
    let id = ids::generate(pool, "blob_references").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO blob_references (id, blob_id, reference_type, reference_id, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(blob_id)
        .bind(reference_type)
        .bind(reference_id)
        .bind(role)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateBlobReference) -> AppResult<BlobReference> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE blob_references SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.blob_id {
        qb.push(", blob_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.reference_type {
        qb.push(", reference_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.reference_id {
        qb.push(", reference_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.role {
        qb.push(", role = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM blob_references WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("blob_reference", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/blob-references",
    tag = "Blob References",
    params(
        ("blob_id" = Option<String>, Query, description = "Filter by blob_id"),
        ("reference_type" = Option<String>, Query, description = "Filter by reference_type"),
        ("reference_id" = Option<String>, Query, description = "Filter by reference_id")
    ),    responses(
        (status = 200, description = "List Blob References", body = Vec<BlobReference>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<BlobReferenceListParams>) -> AppResult<Json<Vec<BlobReference>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/blob-references/{id}",
    tag = "Blob References",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = BlobReference),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<BlobReference>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/blob-references",
    tag = "Blob References",
    request_body = CreateBlobReference,
    responses(
        (status = 200, description = "Created", body = BlobReference),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateBlobReference>) -> AppResult<Json<BlobReference>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/blob-references/{id}",
    tag = "Blob References",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateBlobReference,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = BlobReference),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateBlobReference>) -> AppResult<Json<BlobReference>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/blob-references/{id}",
    tag = "Blob References",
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
