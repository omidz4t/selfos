//! DnsRecord entity — repository functions and HTTP handlers.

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
pub struct DnsRecord {
    pub id: String,
    pub domain_id: String,
    pub server_id: Option<String>,
    pub record_type: String,
    pub host: String,
    pub full_hostname: Option<String>,
    pub value: String,
    pub ttl: i64,
    pub priority: Option<i64>,
    pub proxied: bool,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateDnsRecord {
    pub domain_id: String,
    pub server_id: Option<String>,
    pub record_type: String,
    pub host: Option<String>,
    pub full_hostname: Option<String>,
    pub value: String,
    pub ttl: Option<i64>,
    pub priority: Option<i64>,
    pub proxied: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateDnsRecord {
    pub domain_id: Option<String>,
    pub server_id: Option<String>,
    pub record_type: Option<String>,
    pub host: Option<String>,
    pub full_hostname: Option<String>,
    pub value: Option<String>,
    pub ttl: Option<i64>,
    pub priority: Option<i64>,
    pub proxied: Option<bool>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct DnsRecordListParams {
    pub domain_id: Option<String>,
    pub server_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> DnsRecord {
    DnsRecord {
        id: row.get("id"),
        domain_id: row.get("domain_id"), server_id: row.get("server_id"), record_type: row.get("record_type"), host: row.get("host"), full_hostname: row.get("full_hostname"), value: row.get("value"), ttl: row.get("ttl"), priority: row.get("priority"), proxied: crate::types::int_to_bool(row.get::<i64, _>("proxied")), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

async fn cleanup_orphan_server_dns_links(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<()> {
    let now = types::now();
    sqlx::query(
        "UPDATE dns_records SET server_id = NULL, updated_at = ?
         WHERE server_id = ?
           AND domain_id NOT IN (SELECT id FROM domains)",
    )
    .bind(&now)
    .bind(server_id)
    .execute(pool)
    .await?;
    Ok(())
}

fn dedupe_server_dns_records(records: Vec<DnsRecord>) -> Vec<DnsRecord> {
    use std::collections::HashMap;

    let mut best_by_key: HashMap<String, DnsRecord> = HashMap::new();
    for record in records {
        let hostname = record
            .full_hostname
            .as_deref()
            .unwrap_or(&record.host)
            .trim()
            .to_lowercase();
        let key = format!("{}:{}", hostname, record.record_type.to_uppercase());
        match best_by_key.get(&key) {
            None => {
                best_by_key.insert(key, record);
            }
            Some(existing) => {
                if record.updated_at > existing.updated_at {
                    best_by_key.insert(key, record);
                }
            }
        }
    }

    let mut out: Vec<DnsRecord> = best_by_key.into_values().collect();
    out.sort_by(|a, b| a.created_at.cmp(&b.created_at));
    out
}

pub async fn list(pool: &SqlitePool, params: &DnsRecordListParams) -> AppResult<Vec<DnsRecord>> {
    if let Some(ref server_id) = params.server_id {
        cleanup_orphan_server_dns_links(pool, server_id).await?;
    }

    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM dns_records WHERE 1=1");
    if let Some(ref v) = params.domain_id {
        qb.push(" AND domain_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.server_id {
        qb.push(" AND server_id = ");
        qb.push_bind(v);
    }
    if params.server_id.is_some() {
        qb.push(" AND domain_id IN (SELECT id FROM domains)");
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    let mut records: Vec<DnsRecord> = rows.iter().map(from_row).collect();
    if params.server_id.is_some() {
        records = dedupe_server_dns_records(records);
    }
    Ok(records)
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<DnsRecord> {
    ids::validate_for_table(pool, "dns_records", id).await?;
    let row = sqlx::query("SELECT * FROM dns_records WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("dns_record", id))?;
    Ok(from_row(&row))
}

pub async fn find_by_natural_key(
    pool: &SqlitePool,
    domain_id: &str, record_type: &str, host: &str,
) -> AppResult<Option<DnsRecord>> {
    let row = sqlx::query(
        "SELECT * FROM dns_records WHERE domain_id = ? AND record_type = ? AND host = ?",
    )
    .bind(domain_id)
    .bind(record_type)
    .bind(host)
    .fetch_optional(pool)
    .await?;
    Ok(row.as_ref().map(from_row))
}

async fn insert(pool: &SqlitePool, req: CreateDnsRecord) -> AppResult<DnsRecord> {
    let domain_id = req.domain_id;
let server_id = req.server_id;
let record_type = req.record_type;
let host = req.host.unwrap_or_else(|| "@".to_string());
let full_hostname = req.full_hostname;
let value = req.value;
let ttl = req.ttl.unwrap_or(3600);
let priority = req.priority;
let proxied = req.proxied.unwrap_or(false);
let notes = req.notes;
    let id = ids::generate(pool, "dns_records").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO dns_records (id, domain_id, server_id, record_type, host, full_hostname, value, ttl, priority, proxied, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(domain_id)
        .bind(server_id)
        .bind(record_type)
        .bind(host)
        .bind(full_hostname)
        .bind(value)
        .bind(ttl)
        .bind(priority)
        .bind(crate::types::bool_to_int(proxied))
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_id(pool, &id).await
}

/// Creates a record, or updates the existing row for the same natural key.
pub async fn create(pool: &SqlitePool, req: CreateDnsRecord) -> AppResult<DnsRecord> {
    let domain_id = req.domain_id.clone();
    let record_type = req.record_type.clone();
    let host = req.host.clone().unwrap_or_else(|| "@".to_string());

    if let Some(existing) = find_by_natural_key(
        pool,
        &domain_id, &record_type, &host,
    )
    .await?
    {
        return update(
            pool,
            &existing.id,
            UpdateDnsRecord {
                server_id: req.server_id,
                full_hostname: req.full_hostname,
                value: Some(req.value),
                ttl: req.ttl,
                priority: req.priority,
                proxied: req.proxied,
                notes: req.notes,
                ..Default::default()
            },
        )
        .await;
    }

    insert(pool, req).await
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateDnsRecord) -> AppResult<DnsRecord> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE dns_records SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.domain_id {
        qb.push(", domain_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.server_id {
        qb.push(", server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.record_type {
        qb.push(", record_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.host {
        qb.push(", host = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.full_hostname {
        qb.push(", full_hostname = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.value {
        qb.push(", value = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.ttl {
        qb.push(", ttl = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.priority {
        qb.push(", priority = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.proxied {
        qb.push(", proxied = ");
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
    let result = sqlx::query("DELETE FROM dns_records WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("dns_record", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/dns-records",
    tag = "Dns Records",
    params(
        ("domain_id" = Option<String>, Query, description = "Filter by domain_id"),
        ("server_id" = Option<String>, Query, description = "Filter by server_id")
    ),    responses(
        (status = 200, description = "List Dns Records", body = Vec<DnsRecord>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<DnsRecordListParams>) -> AppResult<Json<Vec<DnsRecord>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/dns-records/{id}",
    tag = "Dns Records",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = DnsRecord),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<DnsRecord>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/dns-records",
    tag = "Dns Records",
    request_body = CreateDnsRecord,
    responses(
        (status = 200, description = "Created", body = DnsRecord),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateDnsRecord>) -> AppResult<Json<DnsRecord>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/dns-records/{id}",
    tag = "Dns Records",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateDnsRecord,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = DnsRecord),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateDnsRecord>) -> AppResult<Json<DnsRecord>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/dns-records/{id}",
    tag = "Dns Records",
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
