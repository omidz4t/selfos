//! ServerService entity — repository functions and HTTP handlers.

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
pub struct ServerService {
    pub id: String,
    pub server_id: Option<String>,
    pub service_name: Option<String>,
    pub version: Option<String>,
    pub port_start: Option<i64>,
    pub port_end: Option<i64>,
    pub web_ui_url: Option<String>,
    pub is_web: bool,
    pub is_running: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServerService {
    pub server_id: Option<String>,
    pub service_name: Option<String>,
    pub version: Option<String>,
    pub port_start: Option<i64>,
    pub port_end: Option<i64>,
    pub web_ui_url: Option<String>,
    pub is_web: Option<bool>,
    pub is_running: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServerService {
    pub server_id: Option<String>,
    pub service_name: Option<String>,
    pub version: Option<String>,
    pub port_start: Option<i64>,
    pub port_end: Option<i64>,
    pub web_ui_url: Option<String>,
    pub is_web: Option<bool>,
    pub is_running: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerServiceListParams {
    pub server_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ServerService {
    ServerService {
        id: row.get("id"),
        server_id: row.get("server_id"), service_name: row.get("service_name"), version: row.get("version"), port_start: row.get("port_start"), port_end: row.get("port_end"), web_ui_url: row.get("web_ui_url"), is_web: crate::types::int_to_bool(row.get::<i64, _>("is_web")), is_running: crate::types::int_to_bool(row.get::<i64, _>("is_running")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerServiceListParams) -> AppResult<Vec<ServerService>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM server_services WHERE 1=1");
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ServerService> {
    ids::validate_for_table(pool, "server_services", id).await?;
    let row = sqlx::query("SELECT * FROM server_services WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server_service", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateServerService) -> AppResult<ServerService> {
    let server_id = req.server_id;
let service_name = req.service_name;
let version = req.version;
let port_start = req.port_start;
let port_end = req.port_end;
let web_ui_url = req.web_ui_url;
let is_web = req.is_web.unwrap_or(false);
let is_running = req.is_running.unwrap_or(true);
let notes = req.notes;
    let id = ids::generate(pool, "server_services").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO server_services (id, server_id, service_name, version, port_start, port_end, web_ui_url, is_web, is_running, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(server_id)
        .bind(service_name)
        .bind(version)
        .bind(port_start)
        .bind(port_end)
        .bind(web_ui_url)
        .bind(crate::types::bool_to_int(is_web))
        .bind(crate::types::bool_to_int(is_running))
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateServerService) -> AppResult<ServerService> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE server_services SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.server_id {
        qb.push(", server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.service_name {
        qb.push(", service_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.version {
        qb.push(", version = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.port_start {
        qb.push(", port_start = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.port_end {
        qb.push(", port_end = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.web_ui_url {
        qb.push(", web_ui_url = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.is_web {
        qb.push(", is_web = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(v) = req.is_running {
        qb.push(", is_running = ");
        qb.push_bind(crate::types::bool_to_int(v));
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
    let result = sqlx::query("DELETE FROM server_services WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server_service", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/server-services",
    tag = "Server Services",
    params(
        ("server_id" = Option<String>, Query, description = "Filter by server_id")
    ),    responses(
        (status = 200, description = "List Server Services", body = Vec<ServerService>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerServiceListParams>) -> AppResult<Json<Vec<ServerService>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/server-services/{id}",
    tag = "Server Services",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ServerService),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ServerService>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/server-services",
    tag = "Server Services",
    request_body = CreateServerService,
    responses(
        (status = 200, description = "Created", body = ServerService),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServerService>) -> AppResult<Json<ServerService>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/server-services/{id}",
    tag = "Server Services",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateServerService,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ServerService),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateServerService>) -> AppResult<Json<ServerService>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/server-services/{id}",
    tag = "Server Services",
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
