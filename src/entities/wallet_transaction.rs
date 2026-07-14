//! WalletTransaction entity — repository functions and HTTP handlers.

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
pub struct WalletTransaction {
    pub id: String,
    pub wallet_id: String,
    pub person_id: String,
    pub payout_id: Option<String>,
    pub tx_hash: String,
    #[schema(value_type = crate::wallet_sync::TxDirection)]
    pub direction: String,
    pub amount: String,
    pub asset_symbol: String,
    pub amount_usd: Option<f64>,
    pub exchange_rate_usd: Option<f64>,
    pub asset_contract: Option<String>,
    pub from_address: Option<String>,
    pub to_address: Option<String>,
    pub fee_amount: Option<String>,
    #[schema(value_type = crate::wallet_sync::TxStatus)]
    pub status: String,
    pub block_height: Option<i64>,
    pub tx_timestamp: Option<String>,
    pub explorer_url: Option<String>,
    pub notes: Option<String>,
    pub category: Option<String>,
    pub ignored: bool,
    pub raw_json: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateWalletTransaction {
    pub wallet_id: String,
    pub person_id: Option<String>,
    pub payout_id: Option<String>,
    pub tx_hash: String,
    #[schema(value_type = crate::wallet_sync::TxDirection)]
    pub direction: Option<String>,
    pub amount: String,
    pub asset_symbol: Option<String>,
    pub amount_usd: Option<f64>,
    pub exchange_rate_usd: Option<f64>,
    pub asset_contract: Option<String>,
    pub from_address: Option<String>,
    pub to_address: Option<String>,
    pub fee_amount: Option<String>,
    #[schema(value_type = crate::wallet_sync::TxStatus)]
    pub status: Option<String>,
    pub block_height: Option<i64>,
    pub tx_timestamp: Option<String>,
    pub explorer_url: Option<String>,
    pub notes: Option<String>,
    pub category: Option<String>,
    pub ignored: Option<bool>,
    pub raw_json: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateWalletTransaction {
    pub wallet_id: Option<String>,
    pub person_id: Option<String>,
    pub payout_id: Option<String>,
    pub tx_hash: Option<String>,
    #[schema(value_type = crate::wallet_sync::TxDirection)]
    pub direction: Option<String>,
    pub amount: Option<String>,
    pub asset_symbol: Option<String>,
    pub amount_usd: Option<f64>,
    pub exchange_rate_usd: Option<f64>,
    pub asset_contract: Option<String>,
    pub from_address: Option<String>,
    pub to_address: Option<String>,
    pub fee_amount: Option<String>,
    #[schema(value_type = crate::wallet_sync::TxStatus)]
    pub status: Option<String>,
    pub block_height: Option<i64>,
    pub tx_timestamp: Option<String>,
    pub explorer_url: Option<String>,
    pub notes: Option<String>,
    pub category: Option<String>,
    pub ignored: Option<bool>,
    pub raw_json: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct WalletTransactionListParams {
    pub wallet_id: Option<String>,
    pub person_id: Option<String>,
    pub payout_id: Option<String>,
    pub direction: Option<String>,
    pub status: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> WalletTransaction {
    WalletTransaction {
        id: row.get("id"),
        wallet_id: row.get("wallet_id"), person_id: row.get("person_id"), payout_id: row.get("payout_id"), tx_hash: row.get("tx_hash"), direction: row.get("direction"), amount: row.get("amount"), asset_symbol: row.get("asset_symbol"), amount_usd: row.get("amount_usd"), exchange_rate_usd: row.get("exchange_rate_usd"), asset_contract: row.get("asset_contract"), from_address: row.get("from_address"), to_address: row.get("to_address"), fee_amount: row.get("fee_amount"), status: row.get("status"), block_height: row.get("block_height"), tx_timestamp: row.get("tx_timestamp"), explorer_url: row.get("explorer_url"), notes: row.get("notes"), category: row.get("category"), ignored: crate::types::int_to_bool(row.get::<i64, _>("ignored")), raw_json: row.get("raw_json"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &WalletTransactionListParams) -> AppResult<Vec<WalletTransaction>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM wallet_transactions WHERE 1=1");
    if let Some(ref v) = params.wallet_id {
        qb.push(" AND wallet_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.person_id {
        qb.push(" AND person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.payout_id {
        qb.push(" AND payout_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.direction {
        qb.push(" AND direction = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.status {
        qb.push(" AND status = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<WalletTransaction> {
    ids::validate_for_table(pool, "wallet_transactions", id).await?;
    let row = sqlx::query("SELECT * FROM wallet_transactions WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("wallet_transaction", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateWalletTransaction) -> AppResult<WalletTransaction> {
    let wallet_id = req.wallet_id;
let person_id = match req.person_id.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
        Some(id) => id.to_string(),
        None => crate::me_person::ensure_me_person(pool).await?.id,
    };
let payout_id = req.payout_id;
let tx_hash = req.tx_hash;
let mut direction = req.direction.unwrap_or_else(|| "unknown".to_string());
let amount = req.amount;
let asset_symbol = req.asset_symbol.unwrap_or_else(|| "UNKNOWN".to_string());
let amount_usd = req.amount_usd;
let exchange_rate_usd = req.exchange_rate_usd;
let asset_contract = req.asset_contract;
let from_address = req.from_address;
let to_address = req.to_address;
let fee_amount = req.fee_amount;
let mut status = req.status.unwrap_or_else(|| "confirmed".to_string());
let block_height = req.block_height;
let tx_timestamp = req.tx_timestamp;
let explorer_url = req.explorer_url;
let notes = req.notes;
let category = req.category;
let ignored = req.ignored.unwrap_or(false);
let raw_json = req.raw_json;
    direction = crate::wallet_sync::validated_direction(&direction)?;
    status = crate::wallet_sync::validated_tx_status(&status)?;
    let id = ids::generate(pool, "wallet_transactions").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO wallet_transactions (id, wallet_id, person_id, payout_id, tx_hash, direction, amount, asset_symbol, amount_usd, exchange_rate_usd, asset_contract, from_address, to_address, fee_amount, status, block_height, tx_timestamp, explorer_url, notes, category, ignored, raw_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(wallet_id)
        .bind(person_id)
        .bind(payout_id)
        .bind(tx_hash)
        .bind(direction)
        .bind(amount)
        .bind(asset_symbol)
        .bind(amount_usd)
        .bind(exchange_rate_usd)
        .bind(asset_contract)
        .bind(from_address)
        .bind(to_address)
        .bind(fee_amount)
        .bind(status)
        .bind(block_height)
        .bind(tx_timestamp)
        .bind(explorer_url)
        .bind(notes)
        .bind(category)
        .bind(crate::types::bool_to_int(ignored))
        .bind(raw_json)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateWalletTransaction) -> AppResult<WalletTransaction> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE wallet_transactions SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.wallet_id {
        qb.push(", wallet_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.payout_id {
        qb.push(", payout_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.tx_hash {
        qb.push(", tx_hash = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.direction {
        let validated = crate::wallet_sync::validated_direction(v)?;
        qb.push(", direction = ");
        qb.push_bind(validated);
    }
    if let Some(ref v) = req.amount {
        qb.push(", amount = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.asset_symbol {
        qb.push(", asset_symbol = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.amount_usd {
        qb.push(", amount_usd = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.exchange_rate_usd {
        qb.push(", exchange_rate_usd = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.asset_contract {
        qb.push(", asset_contract = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.from_address {
        qb.push(", from_address = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.to_address {
        qb.push(", to_address = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.fee_amount {
        qb.push(", fee_amount = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.status {
        let validated = crate::wallet_sync::validated_tx_status(v)?;
        qb.push(", status = ");
        qb.push_bind(validated);
    }
    if let Some(v) = req.block_height {
        qb.push(", block_height = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.tx_timestamp {
        qb.push(", tx_timestamp = ");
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
    if let Some(ref v) = req.category {
        qb.push(", category = ");
        if v.trim().is_empty() {
            qb.push_bind(None::<String>);
        } else {
            qb.push_bind(v);
        }
    }
    if let Some(v) = req.ignored {
        qb.push(", ignored = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.raw_json {
        qb.push(", raw_json = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM wallet_transactions WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("wallet_transaction", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/wallet-transactions",
    tag = "Wallet Transactions",
    params(
        ("wallet_id" = Option<String>, Query, description = "Filter by wallet_id"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id"),
        ("payout_id" = Option<String>, Query, description = "Filter by payout_id"),
        ("direction" = Option<String>, Query, description = "Filter by direction"),
        ("status" = Option<String>, Query, description = "Filter by status")
    ),    responses(
        (status = 200, description = "List Wallet Transactions", body = Vec<WalletTransaction>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<WalletTransactionListParams>) -> AppResult<Json<Vec<WalletTransaction>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/wallet-transactions/{id}",
    tag = "Wallet Transactions",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = WalletTransaction),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<WalletTransaction>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/wallet-transactions",
    tag = "Wallet Transactions",
    request_body = CreateWalletTransaction,
    responses(
        (status = 200, description = "Created", body = WalletTransaction),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateWalletTransaction>) -> AppResult<Json<WalletTransaction>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/wallet-transactions/{id}",
    tag = "Wallet Transactions",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateWalletTransaction,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = WalletTransaction),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateWalletTransaction>) -> AppResult<Json<WalletTransaction>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/wallet-transactions/{id}",
    tag = "Wallet Transactions",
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
