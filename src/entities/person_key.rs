//! PersonKey entity — repository functions and HTTP handlers.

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
pub struct PersonKey {
    pub id: String,
    pub person_id: String,
    pub key_name: Option<String>,
    pub key_type: Option<String>,
    pub key_value: Option<String>,
    pub fingerprint: Option<String>,
    pub is_active: bool,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreatePersonKey {
    pub person_id: String,
    pub key_name: Option<String>,
    pub key_type: Option<String>,
    pub key_value: Option<String>,
    pub fingerprint: Option<String>,
    pub is_active: Option<bool>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdatePersonKey {
    pub person_id: Option<String>,
    pub key_name: Option<String>,
    pub key_type: Option<String>,
    pub key_value: Option<String>,
    pub fingerprint: Option<String>,
    pub is_active: Option<bool>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct PersonKeyListParams {
    pub person_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> PersonKey {
    PersonKey {
        id: row.get("id"),
        person_id: row.get("person_id"), key_name: row.get("key_name"), key_type: row.get("key_type"), key_value: row.get("key_value"), fingerprint: row.get("fingerprint"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), expires_at: row.get("expires_at"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &PersonKeyListParams) -> AppResult<Vec<PersonKey>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM person_keys WHERE 1=1");
    if let Some(ref v) = params.person_id {
        qb.push(" AND person_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<PersonKey> {
    ids::validate_for_table(pool, "person_keys", id).await?;
    let row = sqlx::query("SELECT * FROM person_keys WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("person_key", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreatePersonKey) -> AppResult<PersonKey> {
    let person_id = req.person_id;
let key_name = req.key_name;
let key_type = req.key_type;
let key_value = req.key_value;
let fingerprint = req.fingerprint;
let is_active = req.is_active.unwrap_or(true);
let expires_at = req.expires_at;
let notes = req.notes;
    let id = ids::generate(pool, "person_keys").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO person_keys (id, person_id, key_name, key_type, key_value, fingerprint, is_active, expires_at, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(person_id)
        .bind(key_name)
        .bind(key_type)
        .bind(key_value)
        .bind(fingerprint)
        .bind(crate::types::bool_to_int(is_active))
        .bind(expires_at)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdatePersonKey) -> AppResult<PersonKey> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE person_keys SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.key_name {
        qb.push(", key_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.key_type {
        qb.push(", key_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.key_value {
        qb.push(", key_value = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.fingerprint {
        qb.push(", fingerprint = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.is_active {
        qb.push(", is_active = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.expires_at {
        qb.push(", expires_at = ");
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
    let result = sqlx::query("DELETE FROM person_keys WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("person_key", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/person-keys",
    tag = "Person Keys",
    params(
        ("person_id" = Option<String>, Query, description = "Filter by person_id")
    ),    responses(
        (status = 200, description = "List Person Keys", body = Vec<PersonKey>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<PersonKeyListParams>) -> AppResult<Json<Vec<PersonKey>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/person-keys/{id}",
    tag = "Person Keys",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = PersonKey),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<PersonKey>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/person-keys",
    tag = "Person Keys",
    request_body = CreatePersonKey,
    responses(
        (status = 200, description = "Created", body = PersonKey),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreatePersonKey>) -> AppResult<Json<PersonKey>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/person-keys/{id}",
    tag = "Person Keys",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdatePersonKey,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = PersonKey),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdatePersonKey>) -> AppResult<Json<PersonKey>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/person-keys/{id}",
    tag = "Person Keys",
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
