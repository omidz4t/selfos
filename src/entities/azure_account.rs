//! AzureAccount entity — repository functions and HTTP handlers.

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
pub struct AzureAccount {
    pub id: String,
    pub account_email: String,
    pub tenant_id: Option<String>,
    pub client_id: Option<String>,
    pub client_secret: Option<String>,
    pub refresh_token: Option<String>,
    pub auth_kind: String,
    pub subscription_id: Option<String>,
    pub subscription_name: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub is_active: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateAzureAccount {
    pub account_email: String,
    pub tenant_id: Option<String>,
    pub client_id: Option<String>,
    pub client_secret: Option<String>,
    pub refresh_token: Option<String>,
    pub auth_kind: Option<String>,
    pub subscription_id: Option<String>,
    pub subscription_name: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateAzureAccount {
    pub account_email: Option<String>,
    pub tenant_id: Option<String>,
    pub client_id: Option<String>,
    pub client_secret: Option<String>,
    pub refresh_token: Option<String>,
    pub auth_kind: Option<String>,
    pub subscription_id: Option<String>,
    pub subscription_name: Option<String>,
    pub account_name: Option<String>,
    pub project_id: Option<String>,
    pub is_active: Option<bool>,
    pub notes: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> AzureAccount {
    AzureAccount {
        id: row.get("id"),
        account_email: row.get("account_email"), tenant_id: row.get("tenant_id"), client_id: row.get("client_id"), client_secret: row.get("client_secret"), refresh_token: row.get("refresh_token"), auth_kind: row.get("auth_kind"), subscription_id: row.get("subscription_id"), subscription_name: row.get("subscription_name"), account_name: row.get("account_name"), project_id: row.get("project_id"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<AzureAccount>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM azure_accounts WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<AzureAccount> {
    ids::validate_for_table(pool, "azure_accounts", id).await?;
    let row = sqlx::query("SELECT * FROM azure_accounts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("azure_account", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateAzureAccount) -> AppResult<AzureAccount> {
    let account_email = req.account_email;
let tenant_id = req.tenant_id;
let client_id = req.client_id;
let client_secret = req.client_secret;
let refresh_token = req.refresh_token;
let auth_kind = req.auth_kind.unwrap_or_else(|| "service_principal".to_string());
let subscription_id = req.subscription_id;
let subscription_name = req.subscription_name;
let account_name = req.account_name;
let project_id = req.project_id;
let is_active = req.is_active.unwrap_or(true);
let notes = req.notes;
    let id = ids::generate(pool, "azure_accounts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO azure_accounts (id, account_email, tenant_id, client_id, client_secret, refresh_token, auth_kind, subscription_id, subscription_name, account_name, project_id, is_active, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(account_email)
        .bind(tenant_id)
        .bind(client_id)
        .bind(client_secret)
        .bind(refresh_token)
        .bind(auth_kind)
        .bind(subscription_id)
        .bind(subscription_name)
        .bind(account_name)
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

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateAzureAccount) -> AppResult<AzureAccount> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE azure_accounts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.account_email {
        qb.push(", account_email = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.tenant_id {
        qb.push(", tenant_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.client_id {
        qb.push(", client_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.client_secret {
        qb.push(", client_secret = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.refresh_token {
        qb.push(", refresh_token = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.auth_kind {
        qb.push(", auth_kind = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.subscription_id {
        qb.push(", subscription_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.subscription_name {
        qb.push(", subscription_name = ");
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
    let result = sqlx::query("DELETE FROM azure_accounts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("azure_account", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/azure-accounts",
    tag = "Azure Accounts",
    responses(
        (status = 200, description = "List Azure Accounts", body = Vec<AzureAccount>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<AzureAccount>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/azure-accounts/{id}",
    tag = "Azure Accounts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = AzureAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<AzureAccount>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/azure-accounts",
    tag = "Azure Accounts",
    request_body = CreateAzureAccount,
    responses(
        (status = 200, description = "Created", body = AzureAccount),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateAzureAccount>) -> AppResult<Json<AzureAccount>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/azure-accounts/{id}",
    tag = "Azure Accounts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateAzureAccount,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = AzureAccount),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateAzureAccount>) -> AppResult<Json<AzureAccount>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/azure-accounts/{id}",
    tag = "Azure Accounts",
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
