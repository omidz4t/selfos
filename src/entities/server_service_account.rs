//! ServerServiceAccount entity — repository functions and HTTP handlers.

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
pub struct ServerServiceAccount {
    pub id: String,
    pub server_service_id: String,
    pub account_name: String,
    pub username: Option<String>,
    pub password_hash: Option<String>,
    pub totp_secret: Option<String>,
    pub access_url: Option<String>,
    pub role_in_service: Option<String>,
    pub is_active: bool,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServerServiceAccount {
    pub server_service_id: String,
    pub account_name: String,
    pub username: Option<String>,
    pub password_hash: Option<String>,
    pub totp_secret: Option<String>,
    pub access_url: Option<String>,
    pub role_in_service: Option<String>,
    pub is_active: Option<bool>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServerServiceAccount {
    pub server_service_id: Option<String>,
    pub account_name: Option<String>,
    pub username: Option<String>,
    pub password_hash: Option<String>,
    pub totp_secret: Option<String>,
    pub access_url: Option<String>,
    pub role_in_service: Option<String>,
    pub is_active: Option<bool>,
    pub expires_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerServiceAccountListParams {
    pub server_service_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ServerServiceAccount {
    ServerServiceAccount {
        id: row.get("id"),
        server_service_id: row.get("server_service_id"), account_name: row.get("account_name"), username: row.get("username"), password_hash: row.get("password_hash"), totp_secret: row.get("totp_secret"), access_url: row.get("access_url"), role_in_service: row.get("role_in_service"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), expires_at: row.get("expires_at"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerServiceAccountListParams) -> AppResult<Vec<ServerServiceAccount>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM server_service_accounts WHERE 1=1");
    if let Some(ref v) = params.server_service_id {
        qb.push(" AND server_service_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ServerServiceAccount> {
    ids::validate_for_table(pool, "server_service_accounts", id).await?;
    let row = sqlx::query("SELECT * FROM server_service_accounts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server_service_account", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateServerServiceAccount) -> AppResult<ServerServiceAccount> {
    let server_service_id = req.server_service_id;
let account_name = req.account_name;
let username = req.username;
let password_hash = req.password_hash;
let totp_secret = req.totp_secret;
let access_url = req.access_url;
let role_in_service = req.role_in_service;
let is_active = req.is_active.unwrap_or(true);
let expires_at = req.expires_at;
let notes = req.notes;
    let id = ids::generate(pool, "server_service_accounts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO server_service_accounts (id, server_service_id, account_name, username, password_hash, totp_secret, access_url, role_in_service, is_active, expires_at, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(server_service_id)
        .bind(account_name)
        .bind(username)
        .bind(password_hash)
        .bind(totp_secret)
        .bind(access_url)
        .bind(role_in_service)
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

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateServerServiceAccount) -> AppResult<ServerServiceAccount> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE server_service_accounts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.server_service_id {
        qb.push(", server_service_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.account_name {
        qb.push(", account_name = ");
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
    if let Some(ref v) = req.totp_secret {
        qb.push(", totp_secret = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.access_url {
        qb.push(", access_url = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.role_in_service {
        qb.push(", role_in_service = ");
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
    let result = sqlx::query("DELETE FROM server_service_accounts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server_service_account", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/server-service-accounts",
    tag = "Server Service Accounts",
    params(
        ("server_service_id" = Option<String>, Query, description = "Filter by server_service_id")
    ),    responses(
        (status = 200, description = "List Server Service Accounts", body = Vec<ServerServiceAccount>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerServiceAccountListParams>) -> AppResult<Json<Vec<ServerServiceAccount>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/server-service-accounts/{id}",
    tag = "Server Service Accounts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ServerServiceAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ServerServiceAccount>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/server-service-accounts",
    tag = "Server Service Accounts",
    request_body = CreateServerServiceAccount,
    responses(
        (status = 200, description = "Created", body = ServerServiceAccount),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServerServiceAccount>) -> AppResult<Json<ServerServiceAccount>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/server-service-accounts/{id}",
    tag = "Server Service Accounts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateServerServiceAccount,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ServerServiceAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateServerServiceAccount>) -> AppResult<Json<ServerServiceAccount>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/server-service-accounts/{id}",
    tag = "Server Service Accounts",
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
