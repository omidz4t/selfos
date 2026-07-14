//! TagAssignment entity — repository functions and HTTP handlers.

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
pub struct TagAssignment {
    pub id: String,
    pub tag_id: String,
    pub taggable_type: String,
    pub taggable_id: String,
    pub assigned_by: String,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateTagAssignment {
    pub tag_id: String,
    pub taggable_type: String,
    pub taggable_id: String,
    pub assigned_by: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateTagAssignment {
    pub tag_id: Option<String>,
    pub taggable_type: Option<String>,
    pub taggable_id: Option<String>,
    pub assigned_by: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct TagAssignmentListParams {
    pub tag_id: Option<String>,
    pub taggable_type: Option<String>,
    pub taggable_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> TagAssignment {
    TagAssignment {
        id: row.get("id"),
        tag_id: row.get("tag_id"), taggable_type: row.get("taggable_type"), taggable_id: row.get("taggable_id"), assigned_by: row.get("assigned_by"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &TagAssignmentListParams) -> AppResult<Vec<TagAssignment>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM tag_assignments WHERE 1=1");
    if let Some(ref v) = params.tag_id {
        qb.push(" AND tag_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.taggable_type {
        qb.push(" AND taggable_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.taggable_id {
        qb.push(" AND taggable_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<TagAssignment> {
    ids::validate_for_table(pool, "tag_assignments", id).await?;
    let row = sqlx::query("SELECT * FROM tag_assignments WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("tag_assignment", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateTagAssignment) -> AppResult<TagAssignment> {
    let tag_id = req.tag_id;
let taggable_type = req.taggable_type;
let taggable_id = req.taggable_id;
let assigned_by = req.assigned_by.unwrap_or_else(|| "me".to_string());
let notes = req.notes;
    let id = ids::generate(pool, "tag_assignments").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO tag_assignments (id, tag_id, taggable_type, taggable_id, assigned_by, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(tag_id)
        .bind(taggable_type)
        .bind(taggable_id)
        .bind(assigned_by)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateTagAssignment) -> AppResult<TagAssignment> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE tag_assignments SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.tag_id {
        qb.push(", tag_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.taggable_type {
        qb.push(", taggable_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.taggable_id {
        qb.push(", taggable_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.assigned_by {
        qb.push(", assigned_by = ");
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
    let result = sqlx::query("DELETE FROM tag_assignments WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("tag_assignment", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/tag-assignments",
    tag = "Tag Assignments",
    params(
        ("tag_id" = Option<String>, Query, description = "Filter by tag_id"),
        ("taggable_type" = Option<String>, Query, description = "Filter by taggable_type"),
        ("taggable_id" = Option<String>, Query, description = "Filter by taggable_id")
    ),    responses(
        (status = 200, description = "List Tag Assignments", body = Vec<TagAssignment>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<TagAssignmentListParams>) -> AppResult<Json<Vec<TagAssignment>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/tag-assignments/{id}",
    tag = "Tag Assignments",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = TagAssignment),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<TagAssignment>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/tag-assignments",
    tag = "Tag Assignments",
    request_body = CreateTagAssignment,
    responses(
        (status = 200, description = "Created", body = TagAssignment),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateTagAssignment>) -> AppResult<Json<TagAssignment>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/tag-assignments/{id}",
    tag = "Tag Assignments",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateTagAssignment,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = TagAssignment),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateTagAssignment>) -> AppResult<Json<TagAssignment>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/tag-assignments/{id}",
    tag = "Tag Assignments",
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
