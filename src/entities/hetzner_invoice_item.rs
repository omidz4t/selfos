//! HetznerInvoiceItem entity — repository functions and HTTP handlers.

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
pub struct HetznerInvoiceItem {
    pub id: String,
    pub hetzner_invoice_id: String,
    pub position: i64,
    pub product_code: String,
    pub description: Option<String>,
    pub unit: Option<String>,
    pub quantity: Option<i64>,
    pub unit_price_excl_vat: Option<f64>,
    pub total_excl_vat: f64,
    pub server_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateHetznerInvoiceItem {
    pub hetzner_invoice_id: String,
    pub position: i64,
    pub product_code: String,
    pub description: Option<String>,
    pub unit: Option<String>,
    pub quantity: Option<i64>,
    pub unit_price_excl_vat: Option<f64>,
    pub total_excl_vat: f64,
    pub server_id: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateHetznerInvoiceItem {
    pub hetzner_invoice_id: Option<String>,
    pub position: Option<i64>,
    pub product_code: Option<String>,
    pub description: Option<String>,
    pub unit: Option<String>,
    pub quantity: Option<i64>,
    pub unit_price_excl_vat: Option<f64>,
    pub total_excl_vat: Option<f64>,
    pub server_id: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct HetznerInvoiceItemListParams {
    pub hetzner_invoice_id: Option<String>,
    pub server_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> HetznerInvoiceItem {
    HetznerInvoiceItem {
        id: row.get("id"),
        hetzner_invoice_id: row.get("hetzner_invoice_id"), position: row.get("position"), product_code: row.get("product_code"), description: row.get("description"), unit: row.get("unit"), quantity: row.get("quantity"), unit_price_excl_vat: row.get("unit_price_excl_vat"), total_excl_vat: row.get("total_excl_vat"), server_id: row.get("server_id"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &HetznerInvoiceItemListParams) -> AppResult<Vec<HetznerInvoiceItem>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM hetzner_invoice_items WHERE 1=1");
    if let Some(ref v) = params.hetzner_invoice_id {
        qb.push(" AND hetzner_invoice_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<HetznerInvoiceItem> {
    ids::validate_for_table(pool, "hetzner_invoice_items", id).await?;
    let row = sqlx::query("SELECT * FROM hetzner_invoice_items WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("hetzner_invoice_item", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateHetznerInvoiceItem) -> AppResult<HetznerInvoiceItem> {
    let hetzner_invoice_id = req.hetzner_invoice_id;
let position = req.position;
let product_code = req.product_code;
let description = req.description;
let unit = req.unit;
let quantity = req.quantity;
let unit_price_excl_vat = req.unit_price_excl_vat;
let total_excl_vat = req.total_excl_vat;
let server_id = req.server_id;
    let id = ids::generate(pool, "hetzner_invoice_items").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO hetzner_invoice_items (id, hetzner_invoice_id, position, product_code, description, unit, quantity, unit_price_excl_vat, total_excl_vat, server_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(hetzner_invoice_id)
        .bind(position)
        .bind(product_code)
        .bind(description)
        .bind(unit)
        .bind(quantity)
        .bind(unit_price_excl_vat)
        .bind(total_excl_vat)
        .bind(server_id)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateHetznerInvoiceItem) -> AppResult<HetznerInvoiceItem> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE hetzner_invoice_items SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.hetzner_invoice_id {
        qb.push(", hetzner_invoice_id = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.position {
        qb.push(", position = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.product_code {
        qb.push(", product_code = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.description {
        qb.push(", description = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.unit {
        qb.push(", unit = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.quantity {
        qb.push(", quantity = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.unit_price_excl_vat {
        qb.push(", unit_price_excl_vat = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.total_excl_vat {
        qb.push(", total_excl_vat = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.server_id {
        qb.push(", server_id = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM hetzner_invoice_items WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("hetzner_invoice_item", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/hetzner-invoice-items",
    tag = "Hetzner Invoice Items",
    params(
        ("hetzner_invoice_id" = Option<String>, Query, description = "Filter by hetzner_invoice_id"),
        ("server_id" = Option<String>, Query, description = "Filter by server_id")
    ),    responses(
        (status = 200, description = "List Hetzner Invoice Items", body = Vec<HetznerInvoiceItem>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<HetznerInvoiceItemListParams>) -> AppResult<Json<Vec<HetznerInvoiceItem>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/hetzner-invoice-items/{id}",
    tag = "Hetzner Invoice Items",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = HetznerInvoiceItem),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<HetznerInvoiceItem>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/hetzner-invoice-items",
    tag = "Hetzner Invoice Items",
    request_body = CreateHetznerInvoiceItem,
    responses(
        (status = 200, description = "Created", body = HetznerInvoiceItem),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateHetznerInvoiceItem>) -> AppResult<Json<HetznerInvoiceItem>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/hetzner-invoice-items/{id}",
    tag = "Hetzner Invoice Items",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateHetznerInvoiceItem,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = HetznerInvoiceItem),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateHetznerInvoiceItem>) -> AppResult<Json<HetznerInvoiceItem>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/hetzner-invoice-items/{id}",
    tag = "Hetzner Invoice Items",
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
