//! PorkbunAccount entity — repository functions and HTTP handlers.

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
pub struct PorkbunAccount {
    pub id: String,
    pub account_email: String,
    pub api_key: Option<String>,
    pub secret_api_key: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub webhook_endpoint_id: Option<String>,
    pub webhook_secret: Option<String>,
    pub account_balance_cents: Option<i64>,
    pub account_balance_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub is_active: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreatePorkbunAccount {
    pub account_email: String,
    pub api_key: Option<String>,
    pub secret_api_key: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub webhook_endpoint_id: Option<String>,
    pub webhook_secret: Option<String>,
    pub account_balance_cents: Option<i64>,
    pub account_balance_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdatePorkbunAccount {
    pub account_email: Option<String>,
    pub api_key: Option<String>,
    pub secret_api_key: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub webhook_endpoint_id: Option<String>,
    pub webhook_secret: Option<String>,
    pub account_balance_cents: Option<i64>,
    pub account_balance_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> PorkbunAccount {
    PorkbunAccount {
        id: row.get("id"),
        account_email: row.get("account_email"), api_key: row.get("api_key"), secret_api_key: row.get("secret_api_key"), account_name: row.get("account_name"), project_id: row.get("project_id"), webhook_endpoint_id: row.get("webhook_endpoint_id"), webhook_secret: row.get("webhook_secret"), account_balance_cents: row.get("account_balance_cents"), account_balance_display: row.get("account_balance_display"), balance_synced_at: row.get("balance_synced_at"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<PorkbunAccount>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM porkbun_accounts WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<PorkbunAccount> {
    ids::validate_for_table(pool, "porkbun_accounts", id).await?;
    let row = sqlx::query("SELECT * FROM porkbun_accounts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("porkbun_account", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreatePorkbunAccount) -> AppResult<PorkbunAccount> {
    let account_email = req.account_email;
let api_key = req.api_key;
let secret_api_key = req.secret_api_key;
let account_name = req.account_name;
let project_id = req.project_id;
let webhook_endpoint_id = req.webhook_endpoint_id;
let webhook_secret = req.webhook_secret;
let account_balance_cents = req.account_balance_cents;
let account_balance_display = req.account_balance_display;
let balance_synced_at = req.balance_synced_at;
let is_active = req.is_active.unwrap_or(true);
let notes = req.notes;
    let id = ids::generate(pool, "porkbun_accounts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO porkbun_accounts (id, account_email, api_key, secret_api_key, account_name, project_id, webhook_endpoint_id, webhook_secret, account_balance_cents, account_balance_display, balance_synced_at, is_active, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(account_email)
        .bind(api_key)
        .bind(secret_api_key)
        .bind(account_name)
        .bind(project_id)
        .bind(webhook_endpoint_id)
        .bind(webhook_secret)
        .bind(account_balance_cents)
        .bind(account_balance_display)
        .bind(balance_synced_at)
        .bind(crate::types::bool_to_int(is_active))
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdatePorkbunAccount) -> AppResult<PorkbunAccount> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE porkbun_accounts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.account_email {
        qb.push(", account_email = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.api_key {
        qb.push(", api_key = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.secret_api_key {
        qb.push(", secret_api_key = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.account_name {
        qb.push(", account_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.project_id {
        qb.push(", project_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.webhook_endpoint_id {
        qb.push(", webhook_endpoint_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.webhook_secret {
        qb.push(", webhook_secret = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.account_balance_cents {
        qb.push(", account_balance_cents = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.account_balance_display {
        qb.push(", account_balance_display = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.balance_synced_at {
        qb.push(", balance_synced_at = ");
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
    let result = sqlx::query("DELETE FROM porkbun_accounts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("porkbun_account", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/porkbun-accounts",
    tag = "Porkbun Accounts",
    responses(
        (status = 200, description = "List Porkbun Accounts", body = Vec<PorkbunAccount>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<PorkbunAccount>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/porkbun-accounts/{id}",
    tag = "Porkbun Accounts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = PorkbunAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<PorkbunAccount>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/porkbun-accounts",
    tag = "Porkbun Accounts",
    request_body = CreatePorkbunAccount,
    responses(
        (status = 200, description = "Created", body = PorkbunAccount),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreatePorkbunAccount>) -> AppResult<Json<PorkbunAccount>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/porkbun-accounts/{id}",
    tag = "Porkbun Accounts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdatePorkbunAccount,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = PorkbunAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdatePorkbunAccount>) -> AppResult<Json<PorkbunAccount>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/porkbun-accounts/{id}",
    tag = "Porkbun Accounts",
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
