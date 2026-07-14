//! HetznerInvoice entity — repository functions and HTTP handlers.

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
pub struct HetznerInvoice {
    pub id: String,
    pub hetzner_account_id: String,
    pub invoice_number: String,
    pub invoice_date: Option<String>,
    pub customer_id: Option<String>,
    pub currency: String,
    pub subtotal_excl_vat: Option<f64>,
    pub tax_rate: Option<f64>,
    pub tax_amount: Option<f64>,
    pub tax_code: Option<String>,
    pub total_incl_vat: f64,
    pub payment_note: Option<String>,
    pub source_filename: Option<String>,
    pub blob_id: Option<String>,
    pub extracted_data: String,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateHetznerInvoice {
    pub hetzner_account_id: String,
    pub invoice_number: String,
    pub invoice_date: Option<String>,
    pub customer_id: Option<String>,
    pub currency: Option<String>,
    pub subtotal_excl_vat: Option<f64>,
    pub tax_rate: Option<f64>,
    pub tax_amount: Option<f64>,
    pub tax_code: Option<String>,
    pub total_incl_vat: f64,
    pub payment_note: Option<String>,
    pub source_filename: Option<String>,
    pub blob_id: Option<String>,
    pub extracted_data: String,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateHetznerInvoice {
    pub hetzner_account_id: Option<String>,
    pub invoice_number: Option<String>,
    pub invoice_date: Option<String>,
    pub customer_id: Option<String>,
    pub currency: Option<String>,
    pub subtotal_excl_vat: Option<f64>,
    pub tax_rate: Option<f64>,
    pub tax_amount: Option<f64>,
    pub tax_code: Option<String>,
    pub total_incl_vat: Option<f64>,
    pub payment_note: Option<String>,
    pub source_filename: Option<String>,
    pub blob_id: Option<String>,
    pub extracted_data: Option<String>,
    pub status: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct HetznerInvoiceListParams {
    pub hetzner_account_id: Option<String>,
    pub status: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> HetznerInvoice {
    HetznerInvoice {
        id: row.get("id"),
        hetzner_account_id: row.get("hetzner_account_id"), invoice_number: row.get("invoice_number"), invoice_date: row.get("invoice_date"), customer_id: row.get("customer_id"), currency: row.get("currency"), subtotal_excl_vat: row.get("subtotal_excl_vat"), tax_rate: row.get("tax_rate"), tax_amount: row.get("tax_amount"), tax_code: row.get("tax_code"), total_incl_vat: row.get("total_incl_vat"), payment_note: row.get("payment_note"), source_filename: row.get("source_filename"), blob_id: row.get("blob_id"), extracted_data: row.get("extracted_data"), status: row.get("status"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &HetznerInvoiceListParams) -> AppResult<Vec<HetznerInvoice>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM hetzner_invoices WHERE 1=1");
    if let Some(ref v) = params.hetzner_account_id {
        qb.push(" AND hetzner_account_id = ");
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

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<HetznerInvoice> {
    ids::validate_for_table(pool, "hetzner_invoices", id).await?;
    let row = sqlx::query("SELECT * FROM hetzner_invoices WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("hetzner_invoice", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateHetznerInvoice) -> AppResult<HetznerInvoice> {
    let hetzner_account_id = req.hetzner_account_id;
let invoice_number = req.invoice_number;
let invoice_date = req.invoice_date;
let customer_id = req.customer_id;
let currency = req.currency.unwrap_or_else(|| "EUR".to_string());
let subtotal_excl_vat = req.subtotal_excl_vat;
let tax_rate = req.tax_rate;
let tax_amount = req.tax_amount;
let tax_code = req.tax_code;
let total_incl_vat = req.total_incl_vat;
let payment_note = req.payment_note;
let source_filename = req.source_filename;
let blob_id = req.blob_id;
let extracted_data = req.extracted_data;
let status = req.status.unwrap_or_else(|| "imported".to_string());
    let id = ids::generate(pool, "hetzner_invoices").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO hetzner_invoices (id, hetzner_account_id, invoice_number, invoice_date, customer_id, currency, subtotal_excl_vat, tax_rate, tax_amount, tax_code, total_incl_vat, payment_note, source_filename, blob_id, extracted_data, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(hetzner_account_id)
        .bind(invoice_number)
        .bind(invoice_date)
        .bind(customer_id)
        .bind(currency)
        .bind(subtotal_excl_vat)
        .bind(tax_rate)
        .bind(tax_amount)
        .bind(tax_code)
        .bind(total_incl_vat)
        .bind(payment_note)
        .bind(source_filename)
        .bind(blob_id)
        .bind(extracted_data)
        .bind(status)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateHetznerInvoice) -> AppResult<HetznerInvoice> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE hetzner_invoices SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.hetzner_account_id {
        qb.push(", hetzner_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.invoice_number {
        qb.push(", invoice_number = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.invoice_date {
        qb.push(", invoice_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.customer_id {
        qb.push(", customer_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.currency {
        qb.push(", currency = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.subtotal_excl_vat {
        qb.push(", subtotal_excl_vat = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.tax_rate {
        qb.push(", tax_rate = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.tax_amount {
        qb.push(", tax_amount = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.tax_code {
        qb.push(", tax_code = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.total_incl_vat {
        qb.push(", total_incl_vat = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.payment_note {
        qb.push(", payment_note = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.source_filename {
        qb.push(", source_filename = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.blob_id {
        qb.push(", blob_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.extracted_data {
        qb.push(", extracted_data = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.status {
        qb.push(", status = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM hetzner_invoices WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("hetzner_invoice", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/hetzner-invoices",
    tag = "Hetzner Invoices",
    params(
        ("hetzner_account_id" = Option<String>, Query, description = "Filter by hetzner_account_id"),
        ("status" = Option<String>, Query, description = "Filter by status")
    ),    responses(
        (status = 200, description = "List Hetzner Invoices", body = Vec<HetznerInvoice>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<HetznerInvoiceListParams>) -> AppResult<Json<Vec<HetznerInvoice>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/hetzner-invoices/{id}",
    tag = "Hetzner Invoices",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = HetznerInvoice),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<HetznerInvoice>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/hetzner-invoices",
    tag = "Hetzner Invoices",
    request_body = CreateHetznerInvoice,
    responses(
        (status = 200, description = "Created", body = HetznerInvoice),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateHetznerInvoice>) -> AppResult<Json<HetznerInvoice>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/hetzner-invoices/{id}",
    tag = "Hetzner Invoices",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateHetznerInvoice,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = HetznerInvoice),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateHetznerInvoice>) -> AppResult<Json<HetznerInvoice>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/hetzner-invoices/{id}",
    tag = "Hetzner Invoices",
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
