//! SubscriptionInvoice entity — repository functions and HTTP handlers.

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
pub struct SubscriptionInvoice {
    pub id: String,
    pub subscription_id: String,
    pub person_id: String,
    pub period_start: Option<String>,
    pub period_end: Option<String>,
    pub amount: f64,
    pub currency: String,
    pub due_date: Option<String>,
    pub paid_date: Option<String>,
    pub status: String,
    pub description: Option<String>,
    pub invoice_number: Option<String>,
    pub invoice_url: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateSubscriptionInvoice {
    pub subscription_id: String,
    pub person_id: Option<String>,
    pub period_start: Option<String>,
    pub period_end: Option<String>,
    pub amount: f64,
    pub currency: Option<String>,
    pub due_date: Option<String>,
    pub paid_date: Option<String>,
    pub status: Option<String>,
    pub description: Option<String>,
    pub invoice_number: Option<String>,
    pub invoice_url: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateSubscriptionInvoice {
    pub subscription_id: Option<String>,
    pub person_id: Option<String>,
    pub period_start: Option<String>,
    pub period_end: Option<String>,
    pub amount: Option<f64>,
    pub currency: Option<String>,
    pub due_date: Option<String>,
    pub paid_date: Option<String>,
    pub status: Option<String>,
    pub description: Option<String>,
    pub invoice_number: Option<String>,
    pub invoice_url: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct SubscriptionInvoiceListParams {
    pub subscription_id: Option<String>,
    pub status: Option<String>,
    pub person_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> SubscriptionInvoice {
    SubscriptionInvoice {
        id: row.get("id"),
        subscription_id: row.get("subscription_id"), person_id: row.get("person_id"), period_start: row.get("period_start"), period_end: row.get("period_end"), amount: row.get("amount"), currency: row.get("currency"), due_date: row.get("due_date"), paid_date: row.get("paid_date"), status: row.get("status"), description: row.get("description"), invoice_number: row.get("invoice_number"), invoice_url: row.get("invoice_url"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &SubscriptionInvoiceListParams) -> AppResult<Vec<SubscriptionInvoice>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM subscription_invoices WHERE 1=1");
    if let Some(ref v) = params.subscription_id {
        qb.push(" AND subscription_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.status {
        qb.push(" AND status = ");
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

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<SubscriptionInvoice> {
    ids::validate_for_table(pool, "subscription_invoices", id).await?;
    let row = sqlx::query("SELECT * FROM subscription_invoices WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("subscription_invoice", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateSubscriptionInvoice) -> AppResult<SubscriptionInvoice> {
    let subscription_id = req.subscription_id;
let person_id = match req.person_id.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
        Some(id) => id.to_string(),
        None => crate::me_person::ensure_me_person(pool).await?.id,
    };
let period_start = req.period_start;
let period_end = req.period_end;
let amount = req.amount;
let currency = req.currency.unwrap_or_else(|| "USD".to_string());
let due_date = req.due_date;
let paid_date = req.paid_date;
let status = req.status.unwrap_or_else(|| "pending".to_string());
let description = req.description;
let invoice_number = req.invoice_number;
let invoice_url = req.invoice_url;
    let id = ids::generate(pool, "subscription_invoices").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO subscription_invoices (id, subscription_id, person_id, period_start, period_end, amount, currency, due_date, paid_date, status, description, invoice_number, invoice_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(subscription_id)
        .bind(person_id)
        .bind(period_start)
        .bind(period_end)
        .bind(amount)
        .bind(currency)
        .bind(due_date)
        .bind(paid_date)
        .bind(status)
        .bind(description)
        .bind(invoice_number)
        .bind(invoice_url)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateSubscriptionInvoice) -> AppResult<SubscriptionInvoice> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE subscription_invoices SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.subscription_id {
        qb.push(", subscription_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.period_start {
        qb.push(", period_start = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.period_end {
        qb.push(", period_end = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.amount {
        qb.push(", amount = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.currency {
        qb.push(", currency = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.due_date {
        qb.push(", due_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.paid_date {
        qb.push(", paid_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.status {
        qb.push(", status = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.description {
        qb.push(", description = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.invoice_number {
        qb.push(", invoice_number = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.invoice_url {
        qb.push(", invoice_url = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM subscription_invoices WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("subscription_invoice", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/subscription-invoices",
    tag = "Subscription Invoices",
    params(
        ("subscription_id" = Option<String>, Query, description = "Filter by subscription_id"),
        ("status" = Option<String>, Query, description = "Filter by status"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id")
    ),    responses(
        (status = 200, description = "List Subscription Invoices", body = Vec<SubscriptionInvoice>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<SubscriptionInvoiceListParams>) -> AppResult<Json<Vec<SubscriptionInvoice>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/subscription-invoices/{id}",
    tag = "Subscription Invoices",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = SubscriptionInvoice),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<SubscriptionInvoice>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/subscription-invoices",
    tag = "Subscription Invoices",
    request_body = CreateSubscriptionInvoice,
    responses(
        (status = 200, description = "Created", body = SubscriptionInvoice),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateSubscriptionInvoice>) -> AppResult<Json<SubscriptionInvoice>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/subscription-invoices/{id}",
    tag = "Subscription Invoices",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateSubscriptionInvoice,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = SubscriptionInvoice),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateSubscriptionInvoice>) -> AppResult<Json<SubscriptionInvoice>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/subscription-invoices/{id}",
    tag = "Subscription Invoices",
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
