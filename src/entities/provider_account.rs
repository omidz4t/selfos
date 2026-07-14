//! ProviderAccount entity — repository functions and HTTP handlers.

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
pub struct ProviderAccount {
    pub id: String,
    pub provider_id: Option<String>,
    pub account_email: String,
    pub account_name: Option<String>,
    pub api_key: Option<String>,
    pub api_secret: Option<String>,
    pub totp_secret: Option<String>,
    pub totp_enabled: bool,
    pub is_active: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateProviderAccount {
    pub provider_id: Option<String>,
    pub account_email: String,
    pub account_name: Option<String>,
    pub api_key: Option<String>,
    pub api_secret: Option<String>,
    pub totp_secret: Option<String>,
    pub totp_enabled: Option<bool>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateProviderAccount {
    pub provider_id: Option<String>,
    pub account_email: Option<String>,
    pub account_name: Option<String>,
    pub api_key: Option<String>,
    pub api_secret: Option<String>,
    pub totp_secret: Option<String>,
    pub totp_enabled: Option<bool>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ProviderAccountListParams {
    pub provider_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ProviderAccount {
    ProviderAccount {
        id: row.get("id"),
        provider_id: row.get("provider_id"), account_email: row.get("account_email"), account_name: row.get("account_name"), api_key: row.get("api_key"), api_secret: row.get("api_secret"), totp_secret: row.get("totp_secret"), totp_enabled: crate::types::int_to_bool(row.get::<i64, _>("totp_enabled")), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ProviderAccountListParams) -> AppResult<Vec<ProviderAccount>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM provider_accounts WHERE 1=1");
    if let Some(ref v) = params.provider_id {
        qb.push(" AND provider_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ProviderAccount> {
    ids::validate_for_table(pool, "provider_accounts", id).await?;
    let row = sqlx::query("SELECT * FROM provider_accounts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("provider_account", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateProviderAccount) -> AppResult<ProviderAccount> {
    let provider_id = req.provider_id;
let account_email = req.account_email;
let account_name = req.account_name;
let api_key = req.api_key;
let api_secret = req.api_secret;
let totp_secret = req.totp_secret;
let totp_enabled = req.totp_enabled.unwrap_or(false);
let is_active = req.is_active.unwrap_or(true);
let notes = req.notes;
    let id = ids::generate(pool, "provider_accounts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO provider_accounts (id, provider_id, account_email, account_name, api_key, api_secret, totp_secret, totp_enabled, is_active, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(provider_id)
        .bind(account_email)
        .bind(account_name)
        .bind(api_key)
        .bind(api_secret)
        .bind(totp_secret)
        .bind(crate::types::bool_to_int(totp_enabled))
        .bind(crate::types::bool_to_int(is_active))
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateProviderAccount) -> AppResult<ProviderAccount> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE provider_accounts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.provider_id {
        qb.push(", provider_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.account_email {
        qb.push(", account_email = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.account_name {
        qb.push(", account_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.api_key {
        qb.push(", api_key = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.api_secret {
        qb.push(", api_secret = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.totp_secret {
        qb.push(", totp_secret = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.totp_enabled {
        qb.push(", totp_enabled = ");
        qb.push_bind(crate::types::bool_to_int(v));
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
    let result = sqlx::query("DELETE FROM provider_accounts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("provider_account", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/provider-accounts",
    tag = "Provider Accounts",
    params(
        ("provider_id" = Option<String>, Query, description = "Filter by provider_id")
    ),    responses(
        (status = 200, description = "List Provider Accounts", body = Vec<ProviderAccount>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ProviderAccountListParams>) -> AppResult<Json<Vec<ProviderAccount>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/provider-accounts/{id}",
    tag = "Provider Accounts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ProviderAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ProviderAccount>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/provider-accounts",
    tag = "Provider Accounts",
    request_body = CreateProviderAccount,
    responses(
        (status = 200, description = "Created", body = ProviderAccount),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateProviderAccount>) -> AppResult<Json<ProviderAccount>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/provider-accounts/{id}",
    tag = "Provider Accounts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateProviderAccount,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ProviderAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateProviderAccount>) -> AppResult<Json<ProviderAccount>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/provider-accounts/{id}",
    tag = "Provider Accounts",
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
