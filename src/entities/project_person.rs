//! ProjectPerson entity — repository functions and HTTP handlers.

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
pub struct ProjectPerson {
    pub project_id: String,
    pub person_id: String,
    pub role: Option<String>,
    pub notes: Option<String>,
    pub assigned_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateProjectPerson {
    pub project_id: String,
    pub person_id: String,
    pub role: Option<String>,
    pub notes: Option<String>,
    pub assigned_at: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateProjectPerson {
    pub role: Option<String>,
    pub notes: Option<String>,
    pub assigned_at: Option<String>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct ProjectPersonKey {
    pub project_id: String,
    pub person_id: String,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ProjectPersonListParams {
    pub project_id: Option<String>,
    pub person_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ProjectPerson {
    ProjectPerson {
        project_id: row.get("project_id"), person_id: row.get("person_id"),
        role: row.get("role"), notes: row.get("notes"), assigned_at: row.get("assigned_at"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ProjectPersonListParams) -> AppResult<Vec<ProjectPerson>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM project_people WHERE 1=1");
    if let Some(ref v) = params.project_id {
        qb.push(" AND project_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.person_id {
        qb.push(" AND person_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY project_id");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_key(pool: &SqlitePool, project_id: &str, person_id: &str) -> AppResult<ProjectPerson> {
    let row = sqlx::query("SELECT * FROM project_people WHERE project_id = ? AND person_id = ?")
        .bind(project_id)
        .bind(person_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("project_person", project_id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateProjectPerson) -> AppResult<ProjectPerson> {
    let role = req.role;
let notes = req.notes;
let assigned_at = req.assigned_at;
    let now = types::now();
    sqlx::query("INSERT INTO project_people (project_id, person_id, role, notes, assigned_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(&req.project_id)
        .bind(&req.person_id)
        .bind(role)
        .bind(notes)
        .bind(assigned_at)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_key(pool, &req.project_id, &req.person_id).await
}

pub async fn update(pool: &SqlitePool, project_id: &str, person_id: &str, req: UpdateProjectPerson) -> AppResult<ProjectPerson> {
    let _existing = find_by_key(pool, project_id, person_id).await?;
    let mut qb = QueryBuilder::new("UPDATE project_people SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.role {
        qb.push(", role = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.notes {
        qb.push(", notes = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.assigned_at {
        qb.push(", assigned_at = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE project_id = ");
    qb.push_bind(project_id);
    qb.push(" AND person_id = ");
    qb.push_bind(person_id);
    qb.build().execute(pool).await?;
    find_by_key(pool, project_id, person_id).await
}

pub async fn delete(pool: &SqlitePool, project_id: &str, person_id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM project_people WHERE project_id = ? AND person_id = ?")
        .bind(project_id)
        .bind(person_id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("project_person", project_id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/project-people",
    tag = "Project People",
    params(
        ("project_id" = Option<String>, Query, description = "Filter by project_id"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id")
    ),    responses(
        (status = 200, description = "List Project People", body = Vec<ProjectPerson>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ProjectPersonListParams>) -> AppResult<Json<Vec<ProjectPerson>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/project-people/{project_id}/{person_id}",
    tag = "Project People",
    params(
        ("project_id" = String, Path, description = "project_id"),
        ("person_id" = String, Path, description = "person_id")
    ),    responses(
        (status = 200, description = "Get by composite key", body = ProjectPerson),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(keys): Path<ProjectPersonKey>) -> AppResult<Json<ProjectPerson>> {
    Ok(Json(find_by_key(&state.pool(), &keys.project_id, &keys.person_id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/project-people",
    tag = "Project People",
    request_body = CreateProjectPerson,
    responses(
        (status = 200, description = "Created", body = ProjectPerson),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateProjectPerson>) -> AppResult<Json<ProjectPerson>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/project-people/{project_id}/{person_id}",
    tag = "Project People",
    params(
        ("project_id" = String, Path, description = "project_id"),
        ("person_id" = String, Path, description = "person_id")
    ),    request_body = UpdateProjectPerson,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ProjectPerson),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(keys): Path<ProjectPersonKey>, Json(req): Json<UpdateProjectPerson>) -> AppResult<Json<ProjectPerson>> {
    Ok(Json(update(&state.pool(), &keys.project_id, &keys.person_id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/project-people/{project_id}/{person_id}",
    tag = "Project People",
    params(
        ("project_id" = String, Path, description = "project_id"),
        ("person_id" = String, Path, description = "person_id")
    ),    responses(
        (status = 200, description = "Deleted", body = DeleteResponse),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn delete_handler(State(state): State<AppState>, Path(keys): Path<ProjectPersonKey>) -> AppResult<Json<DeleteResponse>> {
    delete(&state.pool(), &keys.project_id, &keys.person_id).await?;
    Ok(Json(DeleteResponse { deleted: true, id: None }))
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/", route_get(list_handler).post(create_handler))
        .route("/{project_id}/{person_id}", route_get(get_handler).put(update_handler).patch(update_handler).delete(delete_handler))
}
