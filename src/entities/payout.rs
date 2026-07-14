//! Payout entity — repository functions and HTTP handlers.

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
pub struct Payout {
    pub id: String,
    pub name: String,
    pub person_id: String,
    pub project_id: Option<String>,
    pub amount: f64,
    pub currency: String,
    #[schema(value_type = crate::payout_fields::PayoutFrequency)]
    pub frequency: String,
    pub payment_day: Option<i64>,
    #[schema(value_type = crate::payout_fields::PayoutStatus)]
    pub status: String,
    pub start_date: Option<String>,
    pub next_payment_date: Option<String>,
    pub end_date: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreatePayout {
    pub name: String,
    pub person_id: String,
    pub project_id: Option<String>,
    pub amount: f64,
    pub currency: Option<String>,
    #[schema(value_type = crate::payout_fields::PayoutFrequency)]
    pub frequency: Option<String>,
    pub payment_day: Option<i64>,
    #[schema(value_type = crate::payout_fields::PayoutStatus)]
    pub status: Option<String>,
    pub start_date: Option<String>,
    pub next_payment_date: Option<String>,
    pub end_date: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdatePayout {
    pub name: Option<String>,
    pub person_id: Option<String>,
    pub project_id: Option<String>,
    pub amount: Option<f64>,
    pub currency: Option<String>,
    #[schema(value_type = crate::payout_fields::PayoutFrequency)]
    pub frequency: Option<String>,
    pub payment_day: Option<i64>,
    #[schema(value_type = crate::payout_fields::PayoutStatus)]
    pub status: Option<String>,
    pub start_date: Option<String>,
    pub next_payment_date: Option<String>,
    pub end_date: Option<String>,
    pub description: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct PayoutListParams {
    pub person_id: Option<String>,
    pub project_id: Option<String>,
    pub status: Option<String>,
    pub frequency: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Payout {
    Payout {
        id: row.get("id"),
        name: row.get("name"), person_id: row.get("person_id"), project_id: row.get("project_id"), amount: row.get("amount"), currency: row.get("currency"), frequency: row.get("frequency"), payment_day: row.get("payment_day"), status: row.get("status"), start_date: row.get("start_date"), next_payment_date: row.get("next_payment_date"), end_date: row.get("end_date"), description: row.get("description"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &PayoutListParams) -> AppResult<Vec<Payout>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM payouts WHERE 1=1");
    if let Some(ref v) = params.person_id {
        qb.push(" AND person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.project_id {
        qb.push(" AND project_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.status {
        qb.push(" AND status = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.frequency {
        qb.push(" AND frequency = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Payout> {
    ids::validate_for_table(pool, "payouts", id).await?;
    let row = sqlx::query("SELECT * FROM payouts WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("payout", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreatePayout) -> AppResult<Payout> {
    let name = req.name;
let person_id = req.person_id;
let project_id = req.project_id;
let amount = req.amount;
let currency = req.currency.unwrap_or_else(|| "USD".to_string());
let mut frequency = req.frequency.unwrap_or_else(|| "monthly".to_string());
let payment_day = req.payment_day;
let mut status = req.status.unwrap_or_else(|| "active".to_string());
let start_date = req.start_date;
let next_payment_date = req.next_payment_date;
let end_date = req.end_date;
let description = req.description;
let notes = req.notes;
    frequency = crate::payout_fields::validated_frequency(&frequency)?;
    status = crate::payout_fields::validated_status(&status)?;
    let id = ids::generate(pool, "payouts").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO payouts (id, name, person_id, project_id, amount, currency, frequency, payment_day, status, start_date, next_payment_date, end_date, description, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(name)
        .bind(person_id)
        .bind(project_id)
        .bind(amount)
        .bind(currency)
        .bind(frequency)
        .bind(payment_day)
        .bind(status)
        .bind(start_date)
        .bind(next_payment_date)
        .bind(end_date)
        .bind(description)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdatePayout) -> AppResult<Payout> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE payouts SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.project_id {
        qb.push(", project_id = ");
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
    if let Some(ref v) = req.frequency {
        let validated = crate::payout_fields::validated_frequency(v)?;
        qb.push(", frequency = ");
        qb.push_bind(validated);
    }
    if let Some(v) = req.payment_day {
        qb.push(", payment_day = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.status {
        let validated = crate::payout_fields::validated_status(v)?;
        qb.push(", status = ");
        qb.push_bind(validated);
    }
    if let Some(ref v) = req.start_date {
        qb.push(", start_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.next_payment_date {
        qb.push(", next_payment_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.end_date {
        qb.push(", end_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.description {
        qb.push(", description = ");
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
    let result = sqlx::query("DELETE FROM payouts WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("payout", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/payouts",
    tag = "Payouts",
    params(
        ("person_id" = Option<String>, Query, description = "Filter by person_id"),
        ("project_id" = Option<String>, Query, description = "Filter by project_id"),
        ("status" = Option<String>, Query, description = "Filter by status"),
        ("frequency" = Option<String>, Query, description = "Filter by frequency")
    ),    responses(
        (status = 200, description = "List Payouts", body = Vec<Payout>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<PayoutListParams>) -> AppResult<Json<Vec<Payout>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/payouts/{id}",
    tag = "Payouts",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Payout),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Payout>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/payouts",
    tag = "Payouts",
    request_body = CreatePayout,
    responses(
        (status = 200, description = "Created", body = Payout),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreatePayout>) -> AppResult<Json<Payout>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/payouts/{id}",
    tag = "Payouts",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdatePayout,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Payout),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdatePayout>) -> AppResult<Json<Payout>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/payouts/{id}",
    tag = "Payouts",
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
