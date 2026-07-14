//! ServerSystemdUnit entity — repository functions and HTTP handlers.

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
pub struct ServerSystemdUnit {
    pub id: String,
    pub server_id: String,
    pub unit_name: String,
    pub unit_type: Option<String>,
    pub is_enabled: bool,
    pub is_active: bool,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServerSystemdUnit {
    pub server_id: String,
    pub unit_name: String,
    pub unit_type: Option<String>,
    pub is_enabled: Option<bool>,
    pub is_active: Option<bool>,
    pub description: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServerSystemdUnit {
    pub server_id: Option<String>,
    pub unit_name: Option<String>,
    pub unit_type: Option<String>,
    pub is_enabled: Option<bool>,
    pub is_active: Option<bool>,
    pub description: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerSystemdUnitListParams {
    pub server_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ServerSystemdUnit {
    ServerSystemdUnit {
        id: row.get("id"),
        server_id: row.get("server_id"), unit_name: row.get("unit_name"), unit_type: row.get("unit_type"), is_enabled: crate::types::int_to_bool(row.get::<i64, _>("is_enabled")), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), description: row.get("description"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerSystemdUnitListParams) -> AppResult<Vec<ServerSystemdUnit>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM server_systemd_units WHERE 1=1");
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ServerSystemdUnit> {
    ids::validate_for_table(pool, "server_systemd_units", id).await?;
    let row = sqlx::query("SELECT * FROM server_systemd_units WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server_systemd_unit", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateServerSystemdUnit) -> AppResult<ServerSystemdUnit> {
    let server_id = req.server_id;
let unit_name = req.unit_name;
let unit_type = req.unit_type;
let is_enabled = req.is_enabled.unwrap_or(false);
let is_active = req.is_active.unwrap_or(false);
let description = req.description;
let notes = req.notes;
    let id = ids::generate(pool, "server_systemd_units").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO server_systemd_units (id, server_id, unit_name, unit_type, is_enabled, is_active, description, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(server_id)
        .bind(unit_name)
        .bind(unit_type)
        .bind(crate::types::bool_to_int(is_enabled))
        .bind(crate::types::bool_to_int(is_active))
        .bind(description)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateServerSystemdUnit) -> AppResult<ServerSystemdUnit> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE server_systemd_units SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.server_id {
        qb.push(", server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.unit_name {
        qb.push(", unit_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.unit_type {
        qb.push(", unit_type = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.is_enabled {
        qb.push(", is_enabled = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(v) = req.is_active {
        qb.push(", is_active = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.description {
        qb.push(", description = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.notes {
        qb.push(", notes = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM server_systemd_units WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server_systemd_unit", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/server-systemd-units",
    tag = "Server Systemd Units",
    params(
        ("server_id" = Option<String>, Query, description = "Filter by server_id")
    ),    responses(
        (status = 200, description = "List Server Systemd Units", body = Vec<ServerSystemdUnit>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerSystemdUnitListParams>) -> AppResult<Json<Vec<ServerSystemdUnit>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/server-systemd-units/{id}",
    tag = "Server Systemd Units",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ServerSystemdUnit),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ServerSystemdUnit>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/server-systemd-units",
    tag = "Server Systemd Units",
    request_body = CreateServerSystemdUnit,
    responses(
        (status = 200, description = "Created", body = ServerSystemdUnit),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServerSystemdUnit>) -> AppResult<Json<ServerSystemdUnit>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/server-systemd-units/{id}",
    tag = "Server Systemd Units",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateServerSystemdUnit,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ServerSystemdUnit),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateServerSystemdUnit>) -> AppResult<Json<ServerSystemdUnit>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/server-systemd-units/{id}",
    tag = "Server Systemd Units",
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
