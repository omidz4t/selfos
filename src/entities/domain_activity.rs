//! DomainActivity entity — repository functions and HTTP handlers.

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
pub struct DomainActivity {
    pub id: String,
    pub domain_id: String,
    pub action_type: String,
    pub description: Option<String>,
    pub metadata: Option<String>,
    pub performed_by: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateDomainActivity {
    pub domain_id: String,
    pub action_type: String,
    pub description: Option<String>,
    pub metadata: Option<String>,
    pub performed_by: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateDomainActivity {
    pub domain_id: Option<String>,
    pub action_type: Option<String>,
    pub description: Option<String>,
    pub metadata: Option<String>,
    pub performed_by: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct DomainActivityListParams {
    pub domain_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> DomainActivity {
    DomainActivity {
        id: row.get("id"),
        domain_id: row.get("domain_id"), action_type: row.get("action_type"), description: row.get("description"), metadata: row.get("metadata"), performed_by: row.get("performed_by"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &DomainActivityListParams) -> AppResult<Vec<DomainActivity>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM domain_activities WHERE 1=1");
    if let Some(ref v) = params.domain_id {
        qb.push(" AND domain_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<DomainActivity> {
    ids::validate_for_table(pool, "domain_activities", id).await?;
    let row = sqlx::query("SELECT * FROM domain_activities WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("domain_activity", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateDomainActivity) -> AppResult<DomainActivity> {
    let domain_id = req.domain_id;
let action_type = req.action_type;
let description = req.description;
let metadata = req.metadata;
let performed_by = req.performed_by.unwrap_or_else(|| "me".to_string());
    let id = ids::generate(pool, "domain_activities").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO domain_activities (id, domain_id, action_type, description, metadata, performed_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(domain_id)
        .bind(action_type)
        .bind(description)
        .bind(metadata)
        .bind(performed_by)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateDomainActivity) -> AppResult<DomainActivity> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE domain_activities SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.domain_id {
        qb.push(", domain_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.action_type {
        qb.push(", action_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.description {
        qb.push(", description = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.metadata {
        qb.push(", metadata = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.performed_by {
        qb.push(", performed_by = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM domain_activities WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("domain_activity", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/domain-activities",
    tag = "Domain Activities",
    params(
        ("domain_id" = Option<String>, Query, description = "Filter by domain_id")
    ),    responses(
        (status = 200, description = "List Domain Activities", body = Vec<DomainActivity>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<DomainActivityListParams>) -> AppResult<Json<Vec<DomainActivity>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/domain-activities/{id}",
    tag = "Domain Activities",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = DomainActivity),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<DomainActivity>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/domain-activities",
    tag = "Domain Activities",
    request_body = CreateDomainActivity,
    responses(
        (status = 200, description = "Created", body = DomainActivity),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateDomainActivity>) -> AppResult<Json<DomainActivity>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/domain-activities/{id}",
    tag = "Domain Activities",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateDomainActivity,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = DomainActivity),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateDomainActivity>) -> AppResult<Json<DomainActivity>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/domain-activities/{id}",
    tag = "Domain Activities",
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
