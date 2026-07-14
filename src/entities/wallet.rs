//! Wallet entity — repository functions and HTTP handlers.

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
pub struct Wallet {
    pub id: String,
    pub name: String,
    #[schema(value_type = crate::wallet_networks::WalletNetwork)]
    pub network: String,
    pub address: String,
    pub person_id: String,
    pub is_active: bool,
    pub native_balance: Option<String>,
    pub native_symbol: Option<String>,
    pub last_synced_at: Option<String>,
    pub explorer_url: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateWallet {
    pub name: String,
    #[schema(value_type = crate::wallet_networks::WalletNetwork)]
    pub network: String,
    pub address: String,
    pub person_id: Option<String>,
    pub is_active: Option<bool>,
    pub native_balance: Option<String>,
    pub native_symbol: Option<String>,
    pub last_synced_at: Option<String>,
    pub explorer_url: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateWallet {
    pub name: Option<String>,
    #[schema(value_type = crate::wallet_networks::WalletNetwork)]
    pub network: Option<String>,
    pub address: Option<String>,
    pub person_id: Option<String>,
    pub is_active: Option<bool>,
    pub native_balance: Option<String>,
    pub native_symbol: Option<String>,
    pub last_synced_at: Option<String>,
    pub explorer_url: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct WalletListParams {
    pub network: Option<String>,
    pub person_id: Option<String>,
    pub is_active: Option<bool>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Wallet {
    Wallet {
        id: row.get("id"),
        name: row.get("name"), network: row.get("network"), address: row.get("address"), person_id: row.get("person_id"), is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")), native_balance: row.get("native_balance"), native_symbol: row.get("native_symbol"), last_synced_at: row.get("last_synced_at"), explorer_url: row.get("explorer_url"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &WalletListParams) -> AppResult<Vec<Wallet>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM wallets WHERE 1=1");
    if let Some(ref v) = params.network {
        qb.push(" AND network = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.person_id {
        qb.push(" AND person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.is_active {
        qb.push(" AND is_active = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Wallet> {
    ids::validate_for_table(pool, "wallets", id).await?;
    let row = sqlx::query("SELECT * FROM wallets WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("wallet", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateWallet) -> AppResult<Wallet> {
    let name = req.name;
let mut network = req.network;
let address = req.address;
let person_id = match req.person_id.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
        Some(id) => id.to_string(),
        None => crate::me_person::ensure_me_person(pool).await?.id,
    };
let is_active = req.is_active.unwrap_or(true);
let native_balance = req.native_balance;
let native_symbol = req.native_symbol;
let last_synced_at = req.last_synced_at;
let explorer_url = match req.explorer_url.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
        Some(url) => Some(url.to_string()),
        None => {
            let url = crate::wallet_networks::explorer_address_url(&network, &address);
            if url.is_empty() { None } else { Some(url) }
        }
    };
let notes = req.notes;
    network = crate::wallet_networks::validated(&network)?;
    let id = ids::generate(pool, "wallets").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO wallets (id, name, network, address, person_id, is_active, native_balance, native_symbol, last_synced_at, explorer_url, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(name)
        .bind(network)
        .bind(address)
        .bind(person_id)
        .bind(crate::types::bool_to_int(is_active))
        .bind(native_balance)
        .bind(native_symbol)
        .bind(last_synced_at)
        .bind(explorer_url)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateWallet) -> AppResult<Wallet> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE wallets SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.network {
        let validated = crate::wallet_networks::validated(v)?;
        qb.push(", network = ");
        qb.push_bind(validated);
    }
    if let Some(ref v) = req.address {
        qb.push(", address = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.is_active {
        qb.push(", is_active = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.native_balance {
        qb.push(", native_balance = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.native_symbol {
        qb.push(", native_symbol = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.last_synced_at {
        qb.push(", last_synced_at = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.explorer_url {
        qb.push(", explorer_url = ");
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
    let result = sqlx::query("DELETE FROM wallets WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("wallet", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/wallets",
    tag = "Wallets",
    params(
        ("network" = Option<String>, Query, description = "Filter by network"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id"),
        ("is_active" = Option<bool>, Query, description = "Filter by is_active")
    ),    responses(
        (status = 200, description = "List Wallets", body = Vec<Wallet>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<WalletListParams>) -> AppResult<Json<Vec<Wallet>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/wallets/{id}",
    tag = "Wallets",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Wallet),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Wallet>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/wallets",
    tag = "Wallets",
    request_body = CreateWallet,
    responses(
        (status = 200, description = "Created", body = Wallet),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateWallet>) -> AppResult<Json<Wallet>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/wallets/{id}",
    tag = "Wallets",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateWallet,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Wallet),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateWallet>) -> AppResult<Json<Wallet>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/wallets/{id}",
    tag = "Wallets",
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
