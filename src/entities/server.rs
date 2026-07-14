//! Server entity — repository functions and HTTP handlers.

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
pub struct Server {
    pub id: String,
    pub provider_account_id: Option<String>,
    pub linode_account_id: Option<String>,
    pub linode_instance_id: Option<String>,
    pub hetzner_account_id: Option<String>,
    pub hetzner_server_id: Option<String>,
    pub ovh_account_id: Option<String>,
    pub ovh_server_id: Option<String>,
    pub azure_account_id: Option<String>,
    pub azure_vm_id: Option<String>,
    pub arvan_account_id: Option<String>,
    pub arvan_server_id: Option<String>,
    pub name: String,
    pub hostname: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub region: Option<String>,
    pub country_code: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub server_type: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    pub storage_gb: Option<i64>,
    pub bandwidth_gb: Option<i64>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub init_system: String,
    pub ssh_user: String,
    pub ssh_port: i64,
    pub ssh_key_path: Option<String>,
    pub ssh_password_hash: Option<String>,
    pub purchase_date: Option<String>,
    pub renewal_date: Option<String>,
    pub billing_period: String,
    pub monthly_cost: Option<f64>,
    pub currency: String,
    #[schema(value_type = crate::server_status::ServerStatus)]
    pub status: String,
    pub tags: Option<String>,
    pub notes: Option<String>,
    pub last_backup_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateServer {
    pub provider_account_id: Option<String>,
    pub linode_account_id: Option<String>,
    pub linode_instance_id: Option<String>,
    pub hetzner_account_id: Option<String>,
    pub hetzner_server_id: Option<String>,
    pub ovh_account_id: Option<String>,
    pub ovh_server_id: Option<String>,
    pub azure_account_id: Option<String>,
    pub azure_vm_id: Option<String>,
    pub arvan_account_id: Option<String>,
    pub arvan_server_id: Option<String>,
    pub name: String,
    pub hostname: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub region: Option<String>,
    pub country_code: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub server_type: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    pub storage_gb: Option<i64>,
    pub bandwidth_gb: Option<i64>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub init_system: Option<String>,
    pub ssh_user: Option<String>,
    pub ssh_port: Option<i64>,
    pub ssh_key_path: Option<String>,
    pub ssh_password_hash: Option<String>,
    pub purchase_date: Option<String>,
    pub renewal_date: Option<String>,
    pub billing_period: Option<String>,
    pub monthly_cost: Option<f64>,
    pub currency: Option<String>,
    #[schema(value_type = crate::server_status::ServerStatus)]
    pub status: Option<String>,
    pub tags: Option<String>,
    pub notes: Option<String>,
    pub last_backup_at: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateServer {
    pub provider_account_id: Option<String>,
    pub linode_account_id: Option<String>,
    pub linode_instance_id: Option<String>,
    pub hetzner_account_id: Option<String>,
    pub hetzner_server_id: Option<String>,
    pub ovh_account_id: Option<String>,
    pub ovh_server_id: Option<String>,
    pub azure_account_id: Option<String>,
    pub azure_vm_id: Option<String>,
    pub arvan_account_id: Option<String>,
    pub arvan_server_id: Option<String>,
    pub name: Option<String>,
    pub hostname: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub region: Option<String>,
    pub country_code: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub server_type: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    pub storage_gb: Option<i64>,
    pub bandwidth_gb: Option<i64>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub init_system: Option<String>,
    pub ssh_user: Option<String>,
    pub ssh_port: Option<i64>,
    pub ssh_key_path: Option<String>,
    pub ssh_password_hash: Option<String>,
    pub purchase_date: Option<String>,
    pub renewal_date: Option<String>,
    pub billing_period: Option<String>,
    pub monthly_cost: Option<f64>,
    pub currency: Option<String>,
    #[schema(value_type = crate::server_status::ServerStatus)]
    pub status: Option<String>,
    pub tags: Option<String>,
    pub notes: Option<String>,
    pub last_backup_at: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct ServerListParams {
    pub status: Option<String>,
    pub provider_account_id: Option<String>,
    pub linode_account_id: Option<String>,
    pub hetzner_account_id: Option<String>,
    pub ovh_account_id: Option<String>,
    pub azure_account_id: Option<String>,
    pub arvan_account_id: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Server {
    Server {
        id: row.get("id"),
        provider_account_id: row.get("provider_account_id"), linode_account_id: row.get("linode_account_id"), linode_instance_id: row.get("linode_instance_id"), hetzner_account_id: row.get("hetzner_account_id"), hetzner_server_id: row.get("hetzner_server_id"), ovh_account_id: row.get("ovh_account_id"), ovh_server_id: row.get("ovh_server_id"), azure_account_id: row.get("azure_account_id"), azure_vm_id: row.get("azure_vm_id"), arvan_account_id: row.get("arvan_account_id"), arvan_server_id: row.get("arvan_server_id"), name: row.get("name"), hostname: row.get("hostname"), ipv4: row.get("ipv4"), ipv6: row.get("ipv6"), region: row.get("region"), country_code: row.get("country_code"), latitude: row.get("latitude"), longitude: row.get("longitude"), server_type: row.get("server_type"), cpu_cores: row.get("cpu_cores"), ram_gb: row.get("ram_gb"), storage_gb: row.get("storage_gb"), bandwidth_gb: row.get("bandwidth_gb"), os_name: row.get("os_name"), os_version: row.get("os_version"), init_system: row.get("init_system"), ssh_user: row.get("ssh_user"), ssh_port: row.get("ssh_port"), ssh_key_path: row.get("ssh_key_path"), ssh_password_hash: row.get("ssh_password_hash"), purchase_date: row.get("purchase_date"), renewal_date: row.get("renewal_date"), billing_period: row.get("billing_period"), monthly_cost: row.get("monthly_cost"), currency: row.get("currency"), status: row.get("status"), tags: row.get("tags"), notes: row.get("notes"), last_backup_at: row.get("last_backup_at"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &ServerListParams) -> AppResult<Vec<Server>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM servers WHERE 1=1");
    if let Some(ref v) = params.status {
        qb.push(" AND status = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.provider_account_id {
        qb.push(" AND provider_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.linode_account_id {
        qb.push(" AND linode_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.hetzner_account_id {
        qb.push(" AND hetzner_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.ovh_account_id {
        qb.push(" AND ovh_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = params.azure_account_id {
        qb.push(" AND azure_account_id = ");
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

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Server> {
    ids::validate_for_table(pool, "servers", id).await?;
    let row = sqlx::query("SELECT * FROM servers WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("server", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateServer) -> AppResult<Server> {
    let provider_account_id = req.provider_account_id;
let linode_account_id = req.linode_account_id;
let linode_instance_id = req.linode_instance_id;
let hetzner_account_id = req.hetzner_account_id;
let hetzner_server_id = req.hetzner_server_id;
let ovh_account_id = req.ovh_account_id;
let ovh_server_id = req.ovh_server_id;
let azure_account_id = req.azure_account_id;
let azure_vm_id = req.azure_vm_id;
let arvan_account_id = req.arvan_account_id;
let arvan_server_id = req.arvan_server_id;
let name = req.name;
let hostname = req.hostname;
let ipv4 = req.ipv4;
let ipv6 = req.ipv6;
let region = req.region;
let country_code = req.country_code;
let latitude = req.latitude;
let longitude = req.longitude;
let server_type = req.server_type;
let cpu_cores = req.cpu_cores;
let ram_gb = req.ram_gb;
let storage_gb = req.storage_gb;
let bandwidth_gb = req.bandwidth_gb;
let os_name = req.os_name;
let os_version = req.os_version;
let init_system = req.init_system.unwrap_or_else(|| "systemd".to_string());
let ssh_user = req.ssh_user.unwrap_or_else(|| "root".to_string());
let ssh_port = req.ssh_port.unwrap_or(22);
let ssh_key_path = req.ssh_key_path;
let ssh_password_hash = req.ssh_password_hash;
let purchase_date = req.purchase_date;
let renewal_date = req.renewal_date;
let billing_period = req.billing_period.unwrap_or_else(|| "monthly".to_string());
let monthly_cost = req.monthly_cost;
let currency = req.currency.unwrap_or_else(|| "USD".to_string());
let mut status = req.status.unwrap_or_else(|| "active".to_string());
let tags = req.tags;
let notes = req.notes;
let last_backup_at = req.last_backup_at;
    status = crate::server_status::validated(&status)?;
    let id = ids::generate(pool, "servers").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO servers (id, provider_account_id, linode_account_id, linode_instance_id, hetzner_account_id, hetzner_server_id, ovh_account_id, ovh_server_id, azure_account_id, azure_vm_id, arvan_account_id, arvan_server_id, name, hostname, ipv4, ipv6, region, country_code, latitude, longitude, server_type, cpu_cores, ram_gb, storage_gb, bandwidth_gb, os_name, os_version, init_system, ssh_user, ssh_port, ssh_key_path, ssh_password_hash, purchase_date, renewal_date, billing_period, monthly_cost, currency, status, tags, notes, last_backup_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(provider_account_id)
        .bind(linode_account_id)
        .bind(linode_instance_id)
        .bind(hetzner_account_id)
        .bind(hetzner_server_id)
        .bind(ovh_account_id)
        .bind(ovh_server_id)
        .bind(azure_account_id)
        .bind(azure_vm_id)
        .bind(arvan_account_id)
        .bind(arvan_server_id)
        .bind(name)
        .bind(hostname)
        .bind(ipv4)
        .bind(ipv6)
        .bind(region)
        .bind(country_code)
        .bind(latitude)
        .bind(longitude)
        .bind(server_type)
        .bind(cpu_cores)
        .bind(ram_gb)
        .bind(storage_gb)
        .bind(bandwidth_gb)
        .bind(os_name)
        .bind(os_version)
        .bind(init_system)
        .bind(ssh_user)
        .bind(ssh_port)
        .bind(ssh_key_path)
        .bind(ssh_password_hash)
        .bind(purchase_date)
        .bind(renewal_date)
        .bind(billing_period)
        .bind(monthly_cost)
        .bind(currency)
        .bind(status)
        .bind(tags)
        .bind(notes)
        .bind(last_backup_at)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateServer) -> AppResult<Server> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE servers SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.provider_account_id {
        qb.push(", provider_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.linode_account_id {
        qb.push(", linode_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.linode_instance_id {
        qb.push(", linode_instance_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.hetzner_account_id {
        qb.push(", hetzner_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.hetzner_server_id {
        qb.push(", hetzner_server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ovh_account_id {
        qb.push(", ovh_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ovh_server_id {
        qb.push(", ovh_server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.azure_account_id {
        qb.push(", azure_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.azure_vm_id {
        qb.push(", azure_vm_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.arvan_account_id {
        qb.push(", arvan_account_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.arvan_server_id {
        qb.push(", arvan_server_id = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.hostname {
        qb.push(", hostname = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ipv4 {
        qb.push(", ipv4 = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ipv6 {
        qb.push(", ipv6 = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.region {
        qb.push(", region = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.country_code {
        qb.push(", country_code = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.latitude {
        qb.push(", latitude = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.longitude {
        qb.push(", longitude = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.server_type {
        qb.push(", server_type = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.cpu_cores {
        qb.push(", cpu_cores = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.ram_gb {
        qb.push(", ram_gb = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.storage_gb {
        qb.push(", storage_gb = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.bandwidth_gb {
        qb.push(", bandwidth_gb = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.os_name {
        qb.push(", os_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.os_version {
        qb.push(", os_version = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.init_system {
        qb.push(", init_system = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ssh_user {
        qb.push(", ssh_user = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.ssh_port {
        qb.push(", ssh_port = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ssh_key_path {
        qb.push(", ssh_key_path = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.ssh_password_hash {
        qb.push(", ssh_password_hash = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.purchase_date {
        qb.push(", purchase_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.renewal_date {
        qb.push(", renewal_date = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.billing_period {
        qb.push(", billing_period = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.monthly_cost {
        qb.push(", monthly_cost = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.currency {
        qb.push(", currency = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.status {
        let validated = crate::server_status::validated(v)?;
        qb.push(", status = ");
        qb.push_bind(validated);
    }
    if let Some(ref v) = req.tags {
        qb.push(", tags = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.notes {
        qb.push(", notes = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.last_backup_at {
        qb.push(", last_backup_at = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM servers WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("server", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/servers",
    tag = "Servers",
    params(
        ("status" = Option<String>, Query, description = "Filter by status"),
        ("provider_account_id" = Option<String>, Query, description = "Filter by provider_account_id"),
        ("linode_account_id" = Option<String>, Query, description = "Filter by linode_account_id"),
        ("hetzner_account_id" = Option<String>, Query, description = "Filter by hetzner_account_id"),
        ("ovh_account_id" = Option<String>, Query, description = "Filter by ovh_account_id"),
        ("azure_account_id" = Option<String>, Query, description = "Filter by azure_account_id"),
        ("arvan_account_id" = Option<String>, Query, description = "Filter by arvan_account_id")
    ),    responses(
        (status = 200, description = "List Servers", body = Vec<Server>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<ServerListParams>) -> AppResult<Json<Vec<Server>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/servers/{id}",
    tag = "Servers",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Server),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Server>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/servers",
    tag = "Servers",
    request_body = CreateServer,
    responses(
        (status = 200, description = "Created", body = Server),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateServer>) -> AppResult<Json<Server>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/servers/{id}",
    tag = "Servers",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateServer,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Server),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateServer>) -> AppResult<Json<Server>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/servers/{id}",
    tag = "Servers",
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
