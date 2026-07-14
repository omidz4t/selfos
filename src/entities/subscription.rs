//! Subscription entity — repository functions and HTTP handlers.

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
pub struct Subscription {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub person_id: String,
    pub amount: f64,
    pub currency: String,
    #[schema(value_type = crate::subscription_fields::BillingCycle)]
    pub billing_cycle: String,
    #[schema(value_type = crate::subscription_fields::SubscriptionStatus)]
    pub status: String,
    pub start_date: Option<String>,
    pub next_billing_date: Option<String>,
    pub cancel_reminder_date: Option<String>,
    pub end_date: Option<String>,
    pub auto_renew: bool,
    pub category: Option<String>,
    pub website_id: Option<String>,
    pub website_account_id: Option<String>,
    pub url: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateSubscription {
    pub name: String,
    pub description: Option<String>,
    pub person_id: Option<String>,
    pub amount: f64,
    pub currency: Option<String>,
    #[schema(value_type = crate::subscription_fields::BillingCycle)]
    pub billing_cycle: Option<String>,
    #[schema(value_type = crate::subscription_fields::SubscriptionStatus)]
    pub status: Option<String>,
    pub start_date: Option<String>,
    pub next_billing_date: Option<String>,
    pub cancel_reminder_date: Option<String>,
    pub end_date: Option<String>,
    pub auto_renew: Option<bool>,
    pub category: Option<String>,
    pub website_id: Option<String>,
    pub website_account_id: Option<String>,
    pub url: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateSubscription {
    pub name: Option<String>,
    pub description: Option<String>,
    pub person_id: Option<String>,
    pub amount: Option<f64>,
    pub currency: Option<String>,
    #[schema(value_type = crate::subscription_fields::BillingCycle)]
    pub billing_cycle: Option<String>,
    #[schema(value_type = crate::subscription_fields::SubscriptionStatus)]
    pub status: Option<String>,
    pub start_date: Option<String>,
    pub next_billing_date: Option<String>,
    pub cancel_reminder_date: Option<String>,
    pub end_date: Option<String>,
    pub auto_renew: Option<bool>,
    pub category: Option<String>,
    pub website_id: Option<String>,
    pub website_account_id: Option<String>,
    pub url: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct SubscriptionListParams {
    pub status: Option<String>,
    pub billing_cycle: Option<String>,
    pub category: Option<String>,
    pub website_id: Option<String>,
    pub person_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Subscription {
    Subscription {
        id: row.get("id"),
        name: row.get("name"), description: row.get("description"), person_id: row.get("person_id"), amount: row.get("amount"), currency: row.get("currency"), billing_cycle: row.get("billing_cycle"), status: row.get("status"), start_date: row.get("start_date"), next_billing_date: row.get("next_billing_date"), cancel_reminder_date: row.get("cancel_reminder_date"), end_date: row.get("end_date"), auto_renew: crate::types::int_to_bool(row.get::<i64, _>("auto_renew")), category: row.get("category"), website_id: row.get("website_id"), website_account_id: row.get("website_account_id"), url: row.get("url"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &SubscriptionListParams) -> AppResult<Vec<Subscription>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM subscriptions WHERE 1=1");
    if let Some(ref v) = params.status {
        qb.push(" AND status = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.billing_cycle {
        qb.push(" AND billing_cycle = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.category {
        qb.push(" AND category = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.website_id {
        qb.push(" AND website_id = ");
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

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Subscription> {
    ids::validate_for_table(pool, "subscriptions", id).await?;
    let row = sqlx::query("SELECT * FROM subscriptions WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("subscription", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateSubscription) -> AppResult<Subscription> {
    let name = req.name;
let description = req.description;
let person_id = match req.person_id.as_deref().map(str::trim).filter(|value| !value.is_empty()) {
        Some(id) => id.to_string(),
        None => crate::me_person::ensure_me_person(pool).await?.id,
    };
let amount = req.amount;
let currency = req.currency.unwrap_or_else(|| "USD".to_string());
let mut billing_cycle = req.billing_cycle.unwrap_or_else(|| "monthly".to_string());
let mut status = req.status.unwrap_or_else(|| "active".to_string());
let start_date = req.start_date;
let next_billing_date = req.next_billing_date;
let cancel_reminder_date = req.cancel_reminder_date;
let end_date = req.end_date;
let auto_renew = req.auto_renew.unwrap_or(true);
let category = req.category;
let website_id = req.website_id;
let website_account_id = req.website_account_id;
let url = req.url;
let notes = req.notes;
    billing_cycle = crate::subscription_fields::validated_billing_cycle(&billing_cycle)?;
    status = crate::subscription_fields::validated_status(&status)?;
    let id = ids::generate(pool, "subscriptions").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO subscriptions (id, name, description, person_id, amount, currency, billing_cycle, status, start_date, next_billing_date, cancel_reminder_date, end_date, auto_renew, category, website_id, website_account_id, url, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(name)
        .bind(description)
        .bind(person_id)
        .bind(amount)
        .bind(currency)
        .bind(billing_cycle)
        .bind(status)
        .bind(start_date)
        .bind(next_billing_date)
        .bind(cancel_reminder_date)
        .bind(end_date)
        .bind(crate::types::bool_to_int(auto_renew))
        .bind(category)
        .bind(website_id)
        .bind(website_account_id)
        .bind(url)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    crate::subscription_fields::ensure_subscription_bills(pool, &created).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateSubscription) -> AppResult<Subscription> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE subscriptions SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.description {
        qb.push(", description = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.person_id {
        qb.push(", person_id = ");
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
    if let Some(ref v) = req.billing_cycle {
        let validated = crate::subscription_fields::validated_billing_cycle(v)?;
        qb.push(", billing_cycle = ");
        qb.push_bind(validated);
    }
    if let Some(ref v) = req.status {
        let validated = crate::subscription_fields::validated_status(v)?;
        qb.push(", status = ");
        qb.push_bind(validated);
    }
    if let Some(ref v) = req.start_date {
        qb.push(", start_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.next_billing_date {
        qb.push(", next_billing_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.cancel_reminder_date {
        qb.push(", cancel_reminder_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.end_date {
        qb.push(", end_date = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.auto_renew {
        qb.push(", auto_renew = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.category {
        qb.push(", category = ");
        if v.trim().is_empty() {
            qb.push_bind(None::<String>);
        } else {
            qb.push_bind(v);
        }
    }
    if let Some(ref v) = req.website_id {
        qb.push(", website_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.website_account_id {
        qb.push(", website_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.url {
        qb.push(", url = ");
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
    crate::subscription_fields::ensure_subscription_bills(pool, &updated).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM subscriptions WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("subscription", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/subscriptions",
    tag = "Subscriptions",
    params(
        ("status" = Option<String>, Query, description = "Filter by status"),
        ("billing_cycle" = Option<String>, Query, description = "Filter by billing_cycle"),
        ("category" = Option<String>, Query, description = "Filter by category"),
        ("website_id" = Option<String>, Query, description = "Filter by website_id"),
        ("person_id" = Option<String>, Query, description = "Filter by person_id")
    ),    responses(
        (status = 200, description = "List Subscriptions", body = Vec<Subscription>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<SubscriptionListParams>) -> AppResult<Json<Vec<Subscription>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/subscriptions/{id}",
    tag = "Subscriptions",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Subscription),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Subscription>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/subscriptions",
    tag = "Subscriptions",
    request_body = CreateSubscription,
    responses(
        (status = 200, description = "Created", body = Subscription),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateSubscription>) -> AppResult<Json<Subscription>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/subscriptions/{id}",
    tag = "Subscriptions",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateSubscription,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Subscription),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateSubscription>) -> AppResult<Json<Subscription>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/subscriptions/{id}",
    tag = "Subscriptions",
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
