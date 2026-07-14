//! ProjectDnsRecord entity — repository functions and HTTP handlers.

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
pub struct ProjectDnsRecord {
    pub project_id: String,
    pub dns_record_id: String,
    pub role: Option<String>,
    pub assigned_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateProjectDnsRecord {
    pub project_id: String,
    pub dns_record_id: String,
    pub role: Option<String>,
    pub assigned_at: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateProjectDnsRecord {
    pub role: Option<String>,
    pub assigned_at: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ProjectDnsRecordKey {
    pub project_id: String,
    pub dns_record_id: String,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ProjectDnsRecordListParams {
    pub project_id: Option<String>,
    pub dns_record_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ProjectDnsRecord {
    ProjectDnsRecord {
        project_id: row.get("project_id"), dns_record_id: row.get("dns_record_id"),
        role: row.get("role"), assigned_at: row.get("assigned_at"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ProjectDnsRecordListParams) -> AppResult<Vec<ProjectDnsRecord>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM project_dns_records WHERE 1=1");
    if let Some(ref v) = params.project_id {
        qb.push(" AND project_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.dns_record_id {
        qb.push(" AND dns_record_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY project_id");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_key(pool: &SqlitePool, project_id: &str, dns_record_id: &str) -> AppResult<ProjectDnsRecord> {
    let row = sqlx::query("SELECT * FROM project_dns_records WHERE project_id = ? AND dns_record_id = ?")
        .bind(project_id)
        .bind(dns_record_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("project_dns_record", project_id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateProjectDnsRecord) -> AppResult<ProjectDnsRecord> {
    let role = req.role;
let assigned_at = req.assigned_at;
    let now = types::now();
    sqlx::query("INSERT INTO project_dns_records (project_id, dns_record_id, role, assigned_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(&req.project_id)
        .bind(&req.dns_record_id)
        .bind(role)
        .bind(assigned_at)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_key(pool, &req.project_id, &req.dns_record_id).await
}

pub async fn update(pool: &SqlitePool, project_id: &str, dns_record_id: &str, req: UpdateProjectDnsRecord) -> AppResult<ProjectDnsRecord> {
    let _existing = find_by_key(pool, project_id, dns_record_id).await?;
    let mut qb = QueryBuilder::new("UPDATE project_dns_records SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.role {
        qb.push(", role = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.assigned_at {
        qb.push(", assigned_at = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE project_id = ");
    qb.push_bind(project_id);
    qb.push(" AND dns_record_id = ");
    qb.push_bind(dns_record_id);
    qb.build().execute(pool).await?;
    find_by_key(pool, project_id, dns_record_id).await
}

pub async fn delete(pool: &SqlitePool, project_id: &str, dns_record_id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM project_dns_records WHERE project_id = ? AND dns_record_id = ?")
        .bind(project_id)
        .bind(dns_record_id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("project_dns_record", project_id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/project-dns-records",
    tag = "Project Dns Records",
    params(
        ("project_id" = Option<String>, Query, description = "Filter by project_id"),
        ("dns_record_id" = Option<String>, Query, description = "Filter by dns_record_id")
    ),    responses(
        (status = 200, description = "List Project Dns Records", body = Vec<ProjectDnsRecord>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ProjectDnsRecordListParams>) -> AppResult<Json<Vec<ProjectDnsRecord>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/project-dns-records/{project_id}/{dns_record_id}",
    tag = "Project Dns Records",
    params(
        ("project_id" = String, Path, description = "project_id"),
        ("dns_record_id" = String, Path, description = "dns_record_id")
    ),    responses(
        (status = 200, description = "Get by composite key", body = ProjectDnsRecord),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(keys): Path<ProjectDnsRecordKey>) -> AppResult<Json<ProjectDnsRecord>> {
    Ok(Json(find_by_key(&state.pool(), &keys.project_id, &keys.dns_record_id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/project-dns-records",
    tag = "Project Dns Records",
    request_body = CreateProjectDnsRecord,
    responses(
        (status = 200, description = "Created", body = ProjectDnsRecord),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateProjectDnsRecord>) -> AppResult<Json<ProjectDnsRecord>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/project-dns-records/{project_id}/{dns_record_id}",
    tag = "Project Dns Records",
    params(
        ("project_id" = String, Path, description = "project_id"),
        ("dns_record_id" = String, Path, description = "dns_record_id")
    ),    request_body = UpdateProjectDnsRecord,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ProjectDnsRecord),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(keys): Path<ProjectDnsRecordKey>, Json(req): Json<UpdateProjectDnsRecord>) -> AppResult<Json<ProjectDnsRecord>> {
    Ok(Json(update(&state.pool(), &keys.project_id, &keys.dns_record_id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/project-dns-records/{project_id}/{dns_record_id}",
    tag = "Project Dns Records",
    params(
        ("project_id" = String, Path, description = "project_id"),
        ("dns_record_id" = String, Path, description = "dns_record_id")
    ),    responses(
        (status = 200, description = "Deleted", body = DeleteResponse),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn delete_handler(State(state): State<AppState>, Path(keys): Path<ProjectDnsRecordKey>) -> AppResult<Json<DeleteResponse>> {
    delete(&state.pool(), &keys.project_id, &keys.dns_record_id).await?;
    Ok(Json(DeleteResponse { deleted: true, id: None }))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", route_get(list_handler).post(create_handler))
        .route("/{project_id}/{dns_record_id}", route_get(get_handler).put(update_handler).patch(update_handler).delete(delete_handler))
}
