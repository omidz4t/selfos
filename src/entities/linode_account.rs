//! LinodeAccount entity — repository functions and HTTP handlers.

use axum::{extract::{Path, State}, routing::get as route_get, Json, Router};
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
pub struct LinodeAccount {
    pub id: String,
    pub account_email: String,
    pub api_token: Option<String>,
    pub account_username: Option<String>,
    pub linode_user_id: Option<String>,
    pub project_id: Option<String>,
    pub is_active: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateLinodeAccount {
    pub account_email: String,
    pub api_token: Option<String>,
    pub account_username: Option<String>,
    pub linode_user_id: Option<String>,
    pub project_id: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateLinodeAccount {
    pub account_email: Option<String>,
    pub api_token: Option<String>,
    pub account_username: Option<String>,
    pub linode_user_id: Option<String>,
    pub project_id: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> LinodeAccount {
    LinodeAccount {
        id: row.get("id"),
        account_email: row.get("account_email"), api_token: row.get("api_token"), account_username: row.get("account_username"), linode_user_id: row.get("linode_user_id"), project_id: row.get("project_id"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<LinodeAccount>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM linode_accounts WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<LinodeAccount> {
    ids::validate_for_table(pool, "linode_accounts", id).await?;
    let row = sqlx::query("SELECT * FROM linode_accounts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("linode_account", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateLinodeAccount) -> AppResult<LinodeAccount> {
    let account_email = req.account_email;
let api_token = req.api_token;
let account_username = req.account_username;
let linode_user_id = req.linode_user_id;
let project_id = req.project_id;
let is_active = req.is_active.unwrap_or(true);
let notes = req.notes;
    let id = ids::generate(pool, "linode_accounts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO linode_accounts (id, account_email, api_token, account_username, linode_user_id, project_id, is_active, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(account_email)
        .bind(api_token)
        .bind(account_username)
        .bind(linode_user_id)
        .bind(project_id)
        .bind(crate::types::bool_to_int(is_active))
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateLinodeAccount) -> AppResult<LinodeAccount> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE linode_accounts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.account_email {
        qb.push(", account_email = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.api_token {
        qb.push(", api_token = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.account_username {
        qb.push(", account_username = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.linode_user_id {
        qb.push(", linode_user_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.project_id {
        qb.push(", project_id = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.is_active {
        qb.push(", is_active = ");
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
    let result = sqlx::query("DELETE FROM linode_accounts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("linode_account", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/linode-accounts",
    tag = "Linode Accounts",
    responses(
        (status = 200, description = "List Linode Accounts", body = Vec<LinodeAccount>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<LinodeAccount>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/linode-accounts/{id}",
    tag = "Linode Accounts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = LinodeAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<LinodeAccount>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/linode-accounts",
    tag = "Linode Accounts",
    request_body = CreateLinodeAccount,
    responses(
        (status = 200, description = "Created", body = LinodeAccount),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateLinodeAccount>) -> AppResult<Json<LinodeAccount>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/linode-accounts/{id}",
    tag = "Linode Accounts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateLinodeAccount,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = LinodeAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateLinodeAccount>) -> AppResult<Json<LinodeAccount>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/linode-accounts/{id}",
    tag = "Linode Accounts",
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
