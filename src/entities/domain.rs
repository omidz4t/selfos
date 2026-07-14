//! Domain entity — repository functions and HTTP handlers.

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
pub struct Domain {
    pub id: String,
    pub name: String,
    pub owner_person_id: Option<String>,
    pub purchased_for_person_id: Option<String>,
    pub purchased_from_website_id: Option<String>,
    pub managed_by_website_id: Option<String>,
    pub registrar: Option<String>,
    pub registrar_account: Option<String>,
    pub registrar_provider_account_id: Option<String>,
    pub purchase_date: Option<String>,
    pub purchase_price: Option<f64>,
    pub purchase_currency: String,
    pub renewal_price: Option<f64>,
    pub renewal_currency: String,
    pub expiry_date: Option<String>,
    pub auto_renew: bool,
    pub registration_years: i64,
    pub nameservers: Option<String>,
    pub cloudflare_account_id: Option<String>,
    pub cloudflare_zone_id: Option<String>,
    pub porkbun_account_id: Option<String>,
    pub arvan_account_id: Option<String>,
    pub dns_provider: String,
    pub whois_privacy: bool,
    pub status: String,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateDomain {
    pub name: String,
    pub owner_person_id: Option<String>,
    pub purchased_for_person_id: Option<String>,
    pub purchased_from_website_id: Option<String>,
    pub managed_by_website_id: Option<String>,
    pub registrar: Option<String>,
    pub registrar_account: Option<String>,
    pub registrar_provider_account_id: Option<String>,
    pub purchase_date: Option<String>,
    pub purchase_price: Option<f64>,
    pub purchase_currency: Option<String>,
    pub renewal_price: Option<f64>,
    pub renewal_currency: Option<String>,
    pub expiry_date: Option<String>,
    pub auto_renew: Option<bool>,
    pub registration_years: Option<i64>,
    pub nameservers: Option<String>,
    pub cloudflare_account_id: Option<String>,
    pub cloudflare_zone_id: Option<String>,
    pub porkbun_account_id: Option<String>,
    pub arvan_account_id: Option<String>,
    pub dns_provider: Option<String>,
    pub whois_privacy: Option<bool>,
    pub status: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateDomain {
    pub name: Option<String>,
    pub owner_person_id: Option<String>,
    pub purchased_for_person_id: Option<String>,
    pub purchased_from_website_id: Option<String>,
    pub managed_by_website_id: Option<String>,
    pub registrar: Option<String>,
    pub registrar_account: Option<String>,
    pub registrar_provider_account_id: Option<String>,
    pub purchase_date: Option<String>,
    pub purchase_price: Option<f64>,
    pub purchase_currency: Option<String>,
    pub renewal_price: Option<f64>,
    pub renewal_currency: Option<String>,
    pub expiry_date: Option<String>,
    pub auto_renew: Option<bool>,
    pub registration_years: Option<i64>,
    pub nameservers: Option<String>,
    pub cloudflare_account_id: Option<String>,
    pub cloudflare_zone_id: Option<String>,
    pub porkbun_account_id: Option<String>,
    pub arvan_account_id: Option<String>,
    pub dns_provider: Option<String>,
    pub whois_privacy: Option<bool>,
    pub status: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct DomainListParams {
    pub status: Option<String>,
    pub owner_person_id: Option<String>,
    pub purchased_for_person_id: Option<String>,
    pub purchased_from_website_id: Option<String>,
    pub managed_by_website_id: Option<String>,
    pub cloudflare_account_id: Option<String>,
    pub porkbun_account_id: Option<String>,
    pub arvan_account_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Domain {
    Domain {
        id: row.get("id"),
        name: row.get("name"), owner_person_id: row.get("owner_person_id"), purchased_for_person_id: row.get("purchased_for_person_id"), purchased_from_website_id: row.get("purchased_from_website_id"), managed_by_website_id: row.get("managed_by_website_id"), registrar: row.get("registrar"), registrar_account: row.get("registrar_account"), registrar_provider_account_id: row.get("registrar_provider_account_id"), purchase_date: row.get("purchase_date"), purchase_price: row.get("purchase_price"), purchase_currency: row.get("purchase_currency"), renewal_price: row.get("renewal_price"), renewal_currency: row.get("renewal_currency"), expiry_date: row.get("expiry_date"), auto_renew: crate::types::int_to_bool(row.get::<i64, _>("auto_renew")), registration_years: row.get("registration_years"), nameservers: row.get("nameservers"), cloudflare_account_id: row.get("cloudflare_account_id"), cloudflare_zone_id: row.get("cloudflare_zone_id"), porkbun_account_id: row.get("porkbun_account_id"), arvan_account_id: row.get("arvan_account_id"), dns_provider: row.get("dns_provider"), whois_privacy: crate::types::int_to_bool(row.get::<i64, _>("whois_privacy")), status: row.get("status"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &DomainListParams) -> AppResult<Vec<Domain>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM domains WHERE 1=1");
    if let Some(ref v) = params.status {
        qb.push(" AND status = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.owner_person_id {
        qb.push(" AND owner_person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.purchased_for_person_id {
        qb.push(" AND purchased_for_person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.purchased_from_website_id {
        qb.push(" AND purchased_from_website_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.managed_by_website_id {
        qb.push(" AND managed_by_website_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.cloudflare_account_id {
        qb.push(" AND cloudflare_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.porkbun_account_id {
        qb.push(" AND porkbun_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.arvan_account_id {
        qb.push(" AND arvan_account_id = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Domain> {
    ids::validate_for_table(pool, "domains", id).await?;
    let row = sqlx::query("SELECT * FROM domains WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("domain", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateDomain) -> AppResult<Domain> {
    let name = req.name;
let owner_person_id = req.owner_person_id;
let purchased_for_person_id = req.purchased_for_person_id;
let purchased_from_website_id = req.purchased_from_website_id;
let managed_by_website_id = req.managed_by_website_id;
let registrar = req.registrar;
let registrar_account = req.registrar_account;
let registrar_provider_account_id = req.registrar_provider_account_id;
let purchase_date = req.purchase_date;
let purchase_price = req.purchase_price;
let purchase_currency = req.purchase_currency.unwrap_or_else(|| "USD".to_string());
let renewal_price = req.renewal_price;
let renewal_currency = req.renewal_currency.unwrap_or_else(|| "USD".to_string());
let expiry_date = req.expiry_date;
let auto_renew = req.auto_renew.unwrap_or(true);
let registration_years = req.registration_years.unwrap_or(1);
let nameservers = req.nameservers;
let cloudflare_account_id = req.cloudflare_account_id;
let cloudflare_zone_id = req.cloudflare_zone_id;
let porkbun_account_id = req.porkbun_account_id;
let arvan_account_id = req.arvan_account_id;
let dns_provider = req.dns_provider.unwrap_or_else(|| "Cloudflare".to_string());
let whois_privacy = req.whois_privacy.unwrap_or(true);
let status = req.status.unwrap_or_else(|| "active".to_string());
let notes = req.notes;
    let id = ids::generate(pool, "domains").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO domains (id, name, owner_person_id, purchased_for_person_id, purchased_from_website_id, managed_by_website_id, registrar, registrar_account, registrar_provider_account_id, purchase_date, purchase_price, purchase_currency, renewal_price, renewal_currency, expiry_date, auto_renew, registration_years, nameservers, cloudflare_account_id, cloudflare_zone_id, porkbun_account_id, arvan_account_id, dns_provider, whois_privacy, status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(name)
        .bind(owner_person_id)
        .bind(purchased_for_person_id)
        .bind(purchased_from_website_id)
        .bind(managed_by_website_id)
        .bind(registrar)
        .bind(registrar_account)
        .bind(registrar_provider_account_id)
        .bind(purchase_date)
        .bind(purchase_price)
        .bind(purchase_currency)
        .bind(renewal_price)
        .bind(renewal_currency)
        .bind(expiry_date)
        .bind(crate::types::bool_to_int(auto_renew))
        .bind(registration_years)
        .bind(nameservers)
        .bind(cloudflare_account_id)
        .bind(cloudflare_zone_id)
        .bind(porkbun_account_id)
        .bind(arvan_account_id)
        .bind(dns_provider)
        .bind(crate::types::bool_to_int(whois_privacy))
        .bind(status)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateDomain) -> AppResult<Domain> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE domains SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.owner_person_id {
        qb.push(", owner_person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.purchased_for_person_id {
        qb.push(", purchased_for_person_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.purchased_from_website_id {
        qb.push(", purchased_from_website_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.managed_by_website_id {
        qb.push(", managed_by_website_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.registrar {
        qb.push(", registrar = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.registrar_account {
        qb.push(", registrar_account = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.registrar_provider_account_id {
        qb.push(", registrar_provider_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.purchase_date {
        qb.push(", purchase_date = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.purchase_price {
        qb.push(", purchase_price = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.purchase_currency {
        qb.push(", purchase_currency = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.renewal_price {
        qb.push(", renewal_price = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.renewal_currency {
        qb.push(", renewal_currency = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.expiry_date {
        qb.push(", expiry_date = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.auto_renew {
        qb.push(", auto_renew = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(v) = req.registration_years {
        qb.push(", registration_years = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.nameservers {
        qb.push(", nameservers = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.cloudflare_account_id {
        qb.push(", cloudflare_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.cloudflare_zone_id {
        qb.push(", cloudflare_zone_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.porkbun_account_id {
        qb.push(", porkbun_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.arvan_account_id {
        qb.push(", arvan_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.dns_provider {
        qb.push(", dns_provider = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.whois_privacy {
        qb.push(", whois_privacy = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.status {
        qb.push(", status = ");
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
    let result = sqlx::query("DELETE FROM domains WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("domain", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/domains",
    tag = "Domains",
    params(
        ("status" = Option<String>, Query, description = "Filter by status"),
        ("owner_person_id" = Option<String>, Query, description = "Filter by owner_person_id"),
        ("purchased_for_person_id" = Option<String>, Query, description = "Filter by purchased_for_person_id"),
        ("purchased_from_website_id" = Option<String>, Query, description = "Filter by purchased_from_website_id"),
        ("managed_by_website_id" = Option<String>, Query, description = "Filter by managed_by_website_id"),
        ("cloudflare_account_id" = Option<String>, Query, description = "Filter by cloudflare_account_id"),
        ("porkbun_account_id" = Option<String>, Query, description = "Filter by porkbun_account_id"),
        ("arvan_account_id" = Option<String>, Query, description = "Filter by arvan_account_id")
    ),    responses(
        (status = 200, description = "List Domains", body = Vec<Domain>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<DomainListParams>) -> AppResult<Json<Vec<Domain>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/domains/{id}",
    tag = "Domains",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Domain),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Domain>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/domains",
    tag = "Domains",
    request_body = CreateDomain,
    responses(
        (status = 200, description = "Created", body = Domain),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateDomain>) -> AppResult<Json<Domain>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/domains/{id}",
    tag = "Domains",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateDomain,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Domain),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateDomain>) -> AppResult<Json<Domain>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/domains/{id}",
    tag = "Domains",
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
