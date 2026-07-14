//! ServerActivity entity — repository functions and HTTP handlers.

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
pub struct ServerActivity {
    pub id: String,
    pub server_id: String,
    pub action_type: String,
    pub description: Option<String>,
    pub metadata: Option<String>,
    pub performed_by: String,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServerActivity {
    pub server_id: String,
    pub action_type: String,
    pub description: Option<String>,
    pub metadata: Option<String>,
    pub performed_by: Option<String>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServerActivity {
    pub server_id: Option<String>,
    pub action_type: Option<String>,
    pub description: Option<String>,
    pub metadata: Option<String>,
    pub performed_by: Option<String>,
    pub ip_address: Option<String>,
    pub user_agent: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerActivityListParams {
    pub server_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ServerActivity {
    ServerActivity {
        id: row.get("id"),
        server_id: row.get("server_id"), action_type: row.get("action_type"), description: row.get("description"), metadata: row.get("metadata"), performed_by: row.get("performed_by"), ip_address: row.get("ip_address"), user_agent: row.get("user_agent"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerActivityListParams) -> AppResult<Vec<ServerActivity>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM server_activities WHERE 1=1");
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ServerActivity> {
    ids::validate_for_table(pool, "server_activities", id).await?;
    let row = sqlx::query("SELECT * FROM server_activities WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server_activity", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateServerActivity) -> AppResult<ServerActivity> {
    let server_id = req.server_id;
let action_type = req.action_type;
let description = req.description;
let metadata = req.metadata;
let performed_by = req.performed_by.unwrap_or_else(|| "me".to_string());
let ip_address = req.ip_address;
let user_agent = req.user_agent;
    let id = ids::generate(pool, "server_activities").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO server_activities (id, server_id, action_type, description, metadata, performed_by, ip_address, user_agent, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(server_id)
        .bind(action_type)
        .bind(description)
        .bind(metadata)
        .bind(performed_by)
        .bind(ip_address)
        .bind(user_agent)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateServerActivity) -> AppResult<ServerActivity> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE server_activities SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.server_id {
        qb.push(", server_id = ");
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
    if let Some(ref v) = req.ip_address {
        qb.push(", ip_address = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.user_agent {
        qb.push(", user_agent = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM server_activities WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server_activity", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/server-activities",
    tag = "Server Activities",
    params(
        ("server_id" = Option<String>, Query, description = "Filter by server_id")
    ),    responses(
        (status = 200, description = "List Server Activities", body = Vec<ServerActivity>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerActivityListParams>) -> AppResult<Json<Vec<ServerActivity>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/server-activities/{id}",
    tag = "Server Activities",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ServerActivity),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ServerActivity>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/server-activities",
    tag = "Server Activities",
    request_body = CreateServerActivity,
    responses(
        (status = 200, description = "Created", body = ServerActivity),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServerActivity>) -> AppResult<Json<ServerActivity>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/server-activities/{id}",
    tag = "Server Activities",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateServerActivity,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ServerActivity),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateServerActivity>) -> AppResult<Json<ServerActivity>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/server-activities/{id}",
    tag = "Server Activities",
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
