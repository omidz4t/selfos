//! ExchangeRate entity — repository functions and HTTP handlers.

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
pub struct ExchangeRate {
    pub id: String,
    pub from_currency: String,
    pub to_currency: String,
    pub rate: f64,
    pub rate_date: String,
    pub source: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateExchangeRate {
    pub from_currency: String,
    pub to_currency: String,
    pub rate: f64,
    pub rate_date: String,
    pub source: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateExchangeRate {
    pub from_currency: Option<String>,
    pub to_currency: Option<String>,
    pub rate: Option<f64>,
    pub rate_date: Option<String>,
    pub source: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ExchangeRateListParams {
    pub from_currency: Option<String>,
    pub to_currency: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> ExchangeRate {
    ExchangeRate {
        id: row.get("id"),
        from_currency: row.get("from_currency"), to_currency: row.get("to_currency"), rate: row.get("rate"), rate_date: row.get("rate_date"), source: row.get("source"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ExchangeRateListParams) -> AppResult<Vec<ExchangeRate>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM exchange_rates WHERE 1=1");
    if let Some(ref v) = params.from_currency {
        qb.push(" AND from_currency = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.to_currency {
        qb.push(" AND to_currency = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<ExchangeRate> {
    ids::validate_for_table(pool, "exchange_rates", id).await?;
    let row = sqlx::query("SELECT * FROM exchange_rates WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("exchange_rate", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateExchangeRate) -> AppResult<ExchangeRate> {
    let from_currency = req.from_currency;
let to_currency = req.to_currency;
let rate = req.rate;
let rate_date = req.rate_date;
let source = req.source;
let notes = req.notes;
    let id = ids::generate(pool, "exchange_rates").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO exchange_rates (id, from_currency, to_currency, rate, rate_date, source, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(from_currency)
        .bind(to_currency)
        .bind(rate)
        .bind(rate_date)
        .bind(source)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateExchangeRate) -> AppResult<ExchangeRate> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE exchange_rates SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.from_currency {
        qb.push(", from_currency = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.to_currency {
        qb.push(", to_currency = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.rate {
        qb.push(", rate = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.rate_date {
        qb.push(", rate_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.source {
        qb.push(", source = ");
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
    let result = sqlx::query("DELETE FROM exchange_rates WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("exchange_rate", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/exchange-rates",
    tag = "Exchange Rates",
    params(
        ("from_currency" = Option<String>, Query, description = "Filter by from_currency"),
        ("to_currency" = Option<String>, Query, description = "Filter by to_currency")
    ),    responses(
        (status = 200, description = "List Exchange Rates", body = Vec<ExchangeRate>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ExchangeRateListParams>) -> AppResult<Json<Vec<ExchangeRate>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/exchange-rates/{id}",
    tag = "Exchange Rates",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = ExchangeRate),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<ExchangeRate>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/exchange-rates",
    tag = "Exchange Rates",
    request_body = CreateExchangeRate,
    responses(
        (status = 200, description = "Created", body = ExchangeRate),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateExchangeRate>) -> AppResult<Json<ExchangeRate>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/exchange-rates/{id}",
    tag = "Exchange Rates",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateExchangeRate,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = ExchangeRate),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateExchangeRate>) -> AppResult<Json<ExchangeRate>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/exchange-rates/{id}",
    tag = "Exchange Rates",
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
