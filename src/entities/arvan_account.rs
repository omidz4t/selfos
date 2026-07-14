//! ArvanAccount entity — repository functions and HTTP handlers.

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
pub struct ArvanAccount {
    pub id: String,
    pub account_email: String,
    pub api_key: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub account_balance_rials: Option<i64>,
    pub account_balance_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub monthly_estimate_rials: Option<i64>,
    pub monthly_estimate_display: Option<String>,
    pub cdn_domain_count: Option<i64>,
    pub instances_used: Option<i64>,
    pub cores_used: Option<i64>,
    pub ram_used_mb: Option<i64>,
    pub billing_synced_at: Option<String>,
    pub is_active: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateArvanAccount {
    pub account_email: String,
    pub api_key: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub account_balance_rials: Option<i64>,
    pub account_balance_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub monthly_estimate_rials: Option<i64>,
    pub monthly_estimate_display: Option<String>,
    pub cdn_domain_count: Option<i64>,
    pub instances_used: Option<i64>,
    pub cores_used: Option<i64>,
    pub ram_used_mb: Option<i64>,
    pub billing_synced_at: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateArvanAccount {
    pub account_email: Option<String>,
    pub api_key: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub account_balance_rials: Option<i64>,
    pub account_balance_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub monthly_estimate_rials: Option<i64>,
    pub monthly_estimate_display: Option<String>,
    pub cdn_domain_count: Option<i64>,
    pub instances_used: Option<i64>,
    pub cores_used: Option<i64>,
    pub ram_used_mb: Option<i64>,
    pub billing_synced_at: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ArvanAccount {
    ArvanAccount {
        id: row.get("id"),
        account_email: row.get("account_email"), api_key: row.get("api_key"), account_name: row.get("account_name"), project_id: row.get("project_id"), account_balance_rials: row.get("account_balance_rials"), account_balance_display: row.get("account_balance_display"), balance_synced_at: row.get("balance_synced_at"), monthly_estimate_rials: row.get("monthly_estimate_rials"), monthly_estimate_display: row.get("monthly_estimate_display"), cdn_domain_count: row.get("cdn_domain_count"), instances_used: row.get("instances_used"), cores_used: row.get("cores_used"), ram_used_mb: row.get("ram_used_mb"), billing_synced_at: row.get("billing_synced_at"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<ArvanAccount>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM arvan_accounts WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ArvanAccount> {
    ids::validate_for_table(pool, "arvan_accounts", id).await?;
    let row = sqlx::query("SELECT * FROM arvan_accounts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("arvan_account", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateArvanAccount) -> AppResult<ArvanAccount> {
    let account_email = req.account_email;
let api_key = req.api_key;
let account_name = req.account_name;
let project_id = req.project_id;
let account_balance_rials = req.account_balance_rials;
let account_balance_display = req.account_balance_display;
let balance_synced_at = req.balance_synced_at;
let monthly_estimate_rials = req.monthly_estimate_rials;
let monthly_estimate_display = req.monthly_estimate_display;
let cdn_domain_count = req.cdn_domain_count;
let instances_used = req.instances_used;
let cores_used = req.cores_used;
let ram_used_mb = req.ram_used_mb;
let billing_synced_at = req.billing_synced_at;
let is_active = req.is_active.unwrap_or(true);
let notes = req.notes;
    let id = ids::generate(pool, "arvan_accounts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO arvan_accounts (id, account_email, api_key, account_name, project_id, account_balance_rials, account_balance_display, balance_synced_at, monthly_estimate_rials, monthly_estimate_display, cdn_domain_count, instances_used, cores_used, ram_used_mb, billing_synced_at, is_active, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(account_email)
        .bind(api_key)
        .bind(account_name)
        .bind(project_id)
        .bind(account_balance_rials)
        .bind(account_balance_display)
        .bind(balance_synced_at)
        .bind(monthly_estimate_rials)
        .bind(monthly_estimate_display)
        .bind(cdn_domain_count)
        .bind(instances_used)
        .bind(cores_used)
        .bind(ram_used_mb)
        .bind(billing_synced_at)
        .bind(crate::types::bool_to_int(is_active))
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateArvanAccount) -> AppResult<ArvanAccount> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE arvan_accounts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.account_email {
        qb.push(", account_email = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.api_key {
        qb.push(", api_key = ");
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
    if let Some(v) = req.account_balance_rials {
        qb.push(", account_balance_rials = ");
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
    if let Some(v) = req.monthly_estimate_rials {
        qb.push(", monthly_estimate_rials = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.monthly_estimate_display {
        qb.push(", monthly_estimate_display = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.cdn_domain_count {
        qb.push(", cdn_domain_count = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.instances_used {
        qb.push(", instances_used = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.cores_used {
        qb.push(", cores_used = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.ram_used_mb {
        qb.push(", ram_used_mb = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.billing_synced_at {
        qb.push(", billing_synced_at = ");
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
    let result = sqlx::query("DELETE FROM arvan_accounts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("arvan_account", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/arvan-accounts",
    tag = "Arvan Accounts",
    responses(
        (status = 200, description = "List Arvan Accounts", body = Vec<ArvanAccount>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<ArvanAccount>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/arvan-accounts/{id}",
    tag = "Arvan Accounts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ArvanAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ArvanAccount>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/arvan-accounts",
    tag = "Arvan Accounts",
    request_body = CreateArvanAccount,
    responses(
        (status = 200, description = "Created", body = ArvanAccount),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateArvanAccount>) -> AppResult<Json<ArvanAccount>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/arvan-accounts/{id}",
    tag = "Arvan Accounts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateArvanAccount,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ArvanAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateArvanAccount>) -> AppResult<Json<ArvanAccount>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/arvan-accounts/{id}",
    tag = "Arvan Accounts",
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
