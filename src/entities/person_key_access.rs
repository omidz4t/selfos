//! PersonKeyAccess entity — repository functions and HTTP handlers.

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
pub struct PersonKeyAccess {
    pub id: String,
    pub key_id: String,
    pub person_id: String,
    pub access_role: String,
    pub granted_at: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreatePersonKeyAccess {
    pub key_id: String,
    pub person_id: String,
    pub access_role: Option<String>,
    pub granted_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdatePersonKeyAccess {
    pub key_id: Option<String>,
    pub person_id: Option<String>,
    pub access_role: Option<String>,
    pub granted_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct PersonKeyAccessListParams {
    pub key_id: Option<String>,
    pub person_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> PersonKeyAccess {
    PersonKeyAccess {
        id: row.get("id"),
        key_id: row.get("key_id"), person_id: row.get("person_id"), access_role: row.get("access_role"), granted_at: row.get("granted_at"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &PersonKeyAccessListParams) -> AppResult<Vec<PersonKeyAccess>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM person_key_access WHERE 1=1");
    if let Some(ref v) = params.key_id {
        qb.push(" AND key_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.person_id {
        qb.push(" AND person_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<PersonKeyAccess> {
    ids::validate_for_table(pool, "person_key_access", id).await?;
    let row = sqlx::query("SELECT * FROM person_key_access WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("person_key_access", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreatePersonKeyAccess) -> AppResult<PersonKeyAccess> {
    let key_id = req.key_id;
let person_id = req.person_id;
let access_role = req.access_role.unwrap_or_else(|| "use".to_string());
let granted_at = req.granted_at.or_else(|| Some(types::now()));
let notes = req.notes;
    let id = ids::generate(pool, "person_key_access").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO person_key_access (id, key_id, person_id, access_role, granted_at, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(key_id)
        .bind(person_id)
        .bind(access_role)
        .bind(granted_at)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdatePersonKeyAccess) -> AppResult<PersonKeyAccess> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE person_key_access SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.key_id {
        qb.push(", key_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.access_role {
        qb.push(", access_role = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.granted_at {
        qb.push(", granted_at = ");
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
    let result = sqlx::query("DELETE FROM person_key_access WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("person_key_access", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/person-key-access",
    tag = "Person Key Access",
    params(
        ("key_id" = Option<String>, Query, description = "Filter by key_id"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id")
    ),    responses(
        (status = 200, description = "List Person Key Access", body = Vec<PersonKeyAccess>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<PersonKeyAccessListParams>) -> AppResult<Json<Vec<PersonKeyAccess>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/person-key-access/{id}",
    tag = "Person Key Access",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = PersonKeyAccess),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<PersonKeyAccess>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/person-key-access",
    tag = "Person Key Access",
    request_body = CreatePersonKeyAccess,
    responses(
        (status = 200, description = "Created", body = PersonKeyAccess),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreatePersonKeyAccess>) -> AppResult<Json<PersonKeyAccess>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/person-key-access/{id}",
    tag = "Person Key Access",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdatePersonKeyAccess,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = PersonKeyAccess),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdatePersonKeyAccess>) -> AppResult<Json<PersonKeyAccess>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/person-key-access/{id}",
    tag = "Person Key Access",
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
