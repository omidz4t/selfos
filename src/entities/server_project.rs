//! ServerProject entity — repository functions and HTTP handlers.

use axum::{extract::{Path, Query, State}, routing::get as route_get, Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::{QueryBuilder, Row, SqlitePool};
use utoipa::ToSchema;

use crate::{
    api::DeleteResponse,
    error::{AppError, AppResult, ErrorBody},
    state::AppState,
    types,
};

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct ServerProject {
    pub server_id: String,
    pub project_id: String,
    pub role: Option<String>,
    pub assigned_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServerProject {
    pub server_id: String,
    pub project_id: String,
    pub role: Option<String>,
    pub assigned_at: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServerProject {
    pub role: Option<String>,
    pub assigned_at: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ServerProjectKey {
    pub server_id: String,
    pub project_id: String,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerProjectListParams {
    pub server_id: Option<String>,
    pub project_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ServerProject {
    ServerProject {
        server_id: row.get("server_id"), project_id: row.get("project_id"),
        role: row.get("role"), assigned_at: row.get("assigned_at"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerProjectListParams) -> AppResult<Vec<ServerProject>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM server_projects WHERE 1=1");
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.project_id {
        qb.push(" AND project_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY server_id");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_key(pool: &SqlitePool, server_id: &str, project_id: &str) -> AppResult<ServerProject> {
    let row = sqlx::query("SELECT * FROM server_projects WHERE server_id = ? AND project_id = ?")
        .bind(server_id)
        .bind(project_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server_project", server_id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateServerProject) -> AppResult<ServerProject> {
    let role = req.role;
let assigned_at = req.assigned_at;
    let now = types::now();
    sqlx::query("INSERT INTO server_projects (server_id, project_id, role, assigned_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(&req.server_id)
        .bind(&req.project_id)
        .bind(role)
        .bind(assigned_at)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_key(pool, &req.server_id, &req.project_id).await
}

pub async fn update(pool: &SqlitePool, server_id: &str, project_id: &str, req: UpdateServerProject) -> AppResult<ServerProject> {
    let _existing = find_by_key(pool, server_id, project_id).await?;
    let mut qb = QueryBuilder::new("UPDATE server_projects SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.role {
        qb.push(", role = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.assigned_at {
        qb.push(", assigned_at = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE server_id = ");
    qb.push_bind(server_id);
    qb.push(" AND project_id = ");
    qb.push_bind(project_id);
    qb.build().execute(pool).await?;
    find_by_key(pool, server_id, project_id).await
}

pub async fn delete(pool: &SqlitePool, server_id: &str, project_id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM server_projects WHERE server_id = ? AND project_id = ?")
        .bind(server_id)
        .bind(project_id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server_project", server_id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/server-projects",
    tag = "Server Projects",
    params(
        ("server_id" = Option<String>, Query, description = "Filter by server_id"),
        ("project_id" = Option<String>, Query, description = "Filter by project_id")
    ),    responses(
        (status = 200, description = "List Server Projects", body = Vec<ServerProject>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerProjectListParams>) -> AppResult<Json<Vec<ServerProject>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/server-projects/{server_id}/{project_id}",
    tag = "Server Projects",
    params(
        ("server_id" = String, Path, description = "server_id"),
        ("project_id" = String, Path, description = "project_id")
    ),    responses(
        (status = 200, description = "Get by composite key", body = ServerProject),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(keys): Path<ServerProjectKey>) -> AppResult<Json<ServerProject>> {
    Ok(Json(find_by_key(&state.pool(), &keys.server_id, &keys.project_id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/server-projects",
    tag = "Server Projects",
    request_body = CreateServerProject,
    responses(
        (status = 200, description = "Created", body = ServerProject),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServerProject>) -> AppResult<Json<ServerProject>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/server-projects/{server_id}/{project_id}",
    tag = "Server Projects",
    params(
        ("server_id" = String, Path, description = "server_id"),
        ("project_id" = String, Path, description = "project_id")
    ),    request_body = UpdateServerProject,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ServerProject),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(keys): Path<ServerProjectKey>, Json(req): Json<UpdateServerProject>) -> AppResult<Json<ServerProject>> {
    Ok(Json(update(&state.pool(), &keys.server_id, &keys.project_id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/server-projects/{server_id}/{project_id}",
    tag = "Server Projects",
    params(
        ("server_id" = String, Path, description = "server_id"),
        ("project_id" = String, Path, description = "project_id")
    ),    responses(
        (status = 200, description = "Deleted", body = DeleteResponse),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn delete_handler(State(state): State<AppState>, Path(keys): Path<ServerProjectKey>) -> AppResult<Json<DeleteResponse>> {
    delete(&state.pool(), &keys.server_id, &keys.project_id).await?;
    Ok(Json(DeleteResponse { deleted: true, id: None }))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", route_get(list_handler).post(create_handler))
        .route("/{server_id}/{project_id}", route_get(get_handler).put(update_handler).patch(update_handler).delete(delete_handler))
}
