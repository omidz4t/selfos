//! ServerAccess entity — repository functions and HTTP handlers.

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
pub struct ServerAccess {
    pub id: String,
    pub server_id: String,
    pub person_id: String,
    pub key_id: Option<String>,
    pub username: Option<String>,
    pub password_hash: Option<String>,
    pub access_method: String,
    pub access_type: Option<String>,
    pub granted_at: Option<String>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServerAccess {
    pub server_id: String,
    pub person_id: String,
    pub key_id: Option<String>,
    pub username: Option<String>,
    pub password_hash: Option<String>,
    pub access_method: Option<String>,
    pub access_type: Option<String>,
    pub granted_at: Option<String>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServerAccess {
    pub server_id: Option<String>,
    pub person_id: Option<String>,
    pub key_id: Option<String>,
    pub username: Option<String>,
    pub password_hash: Option<String>,
    pub access_method: Option<String>,
    pub access_type: Option<String>,
    pub granted_at: Option<String>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerAccessListParams {
    pub server_id: Option<String>,
    pub person_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ServerAccess {
    ServerAccess {
        id: row.get("id"),
        server_id: row.get("server_id"), person_id: row.get("person_id"), key_id: row.get("key_id"), username: row.get("username"), password_hash: row.get("password_hash"), access_method: row.get("access_method"), access_type: row.get("access_type"), granted_at: row.get("granted_at"), expires_at: row.get("expires_at"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerAccessListParams) -> AppResult<Vec<ServerAccess>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM server_access WHERE 1=1");
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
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

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ServerAccess> {
    ids::validate_for_table(pool, "server_access", id).await?;
    let row = sqlx::query("SELECT * FROM server_access WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server_access", id))?;
    Ok(from_row(&row))
}

pub async fn find_by_natural_key(
    pool: &SqlitePool,
    server_id: &str, person_id: &str, access_method: &str,
) -> AppResult<Option<ServerAccess>> {
    let row = sqlx::query(
        "SELECT * FROM server_access WHERE server_id = ? AND person_id = ? AND access_method = ?",
    )
    .bind(server_id)
    .bind(person_id)
    .bind(access_method)
    .fetch_optional(pool)
    .await?;
    Ok(row.as_ref().map(from_row))
}

async fn insert(pool: &SqlitePool, req: CreateServerAccess) -> AppResult<ServerAccess> {
    let server_id = req.server_id;
let person_id = req.person_id;
let key_id = req.key_id;
let username = req.username;
let password_hash = req.password_hash;
let access_method = req.access_method.unwrap_or_else(|| "ssh_key".to_string());
let access_type = req.access_type;
let granted_at = req.granted_at.or_else(|| Some(types::now()));
let expires_at = req.expires_at;
let notes = req.notes;
    let id = ids::generate(pool, "server_access").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO server_access (id, server_id, person_id, key_id, username, password_hash, access_method, access_type, granted_at, expires_at, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(server_id)
        .bind(person_id)
        .bind(key_id)
        .bind(username)
        .bind(password_hash)
        .bind(access_method)
        .bind(access_type)
        .bind(granted_at)
        .bind(expires_at)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_id(pool, &id).await
}

/// Creates a record, or updates the existing row for the same natural key.
pub async fn create(pool: &SqlitePool, req: CreateServerAccess) -> AppResult<ServerAccess> {
    let server_id = req.server_id.clone();
    let person_id = req.person_id.clone();
    let access_method = req.access_method.clone().unwrap_or_else(|| "ssh_key".to_string());

    if let Some(existing) = find_by_natural_key(
        pool,
        &server_id, &person_id, &access_method,
    )
    .await?
    {
        return update(
            pool,
            &existing.id,
            UpdateServerAccess {
                key_id: req.key_id,
                username: req.username,
                password_hash: req.password_hash,
                access_type: req.access_type,
                granted_at: req.granted_at,
                expires_at: req.expires_at,
                notes: req.notes,
                ..Default::default()
            },
        )
        .await;
    }

    insert(pool, req).await
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateServerAccess) -> AppResult<ServerAccess> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE server_access SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.server_id {
        qb.push(", server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.key_id {
        qb.push(", key_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.username {
        qb.push(", username = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.password_hash {
        qb.push(", password_hash = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.access_method {
        qb.push(", access_method = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.access_type {
        qb.push(", access_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.granted_at {
        qb.push(", granted_at = ");
        qb.push_bind(v);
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
    let result = sqlx::query("DELETE FROM server_access WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server_access", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/server-access",
    tag = "Server Access",
    params(
        ("server_id" = Option<String>, Query, description = "Filter by server_id"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id")
    ),    responses(
        (status = 200, description = "List Server Access", body = Vec<ServerAccess>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerAccessListParams>) -> AppResult<Json<Vec<ServerAccess>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/server-access/{id}",
    tag = "Server Access",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ServerAccess),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ServerAccess>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/server-access",
    tag = "Server Access",
    request_body = CreateServerAccess,
    responses(
        (status = 200, description = "Created", body = ServerAccess),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServerAccess>) -> AppResult<Json<ServerAccess>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/server-access/{id}",
    tag = "Server Access",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateServerAccess,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ServerAccess),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateServerAccess>) -> AppResult<Json<ServerAccess>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/server-access/{id}",
    tag = "Server Access",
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
