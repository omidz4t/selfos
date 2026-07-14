//! Website entity — repository functions and HTTP handlers.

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
pub struct Website {
    pub id: String,
    pub name: String,
    pub site_type: String,
    pub url: Option<String>,
    pub is_cloudflare: bool,
    pub api_base_url: Option<String>,
    pub favicon: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateWebsite {
    pub name: String,
    pub site_type: String,
    pub url: Option<String>,
    pub is_cloudflare: Option<bool>,
    pub api_base_url: Option<String>,
    pub favicon: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateWebsite {
    pub name: Option<String>,
    pub site_type: Option<String>,
    pub url: Option<String>,
    pub is_cloudflare: Option<bool>,
    pub api_base_url: Option<String>,
    pub favicon: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct WebsiteListParams {
    pub site_type: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Website {
    Website {
        id: row.get("id"),
        name: row.get("name"), site_type: row.get("site_type"), url: row.get("url"), is_cloudflare: crate::types::int_to_bool(row.get::<i64, _>("is_cloudflare")), api_base_url: row.get("api_base_url"), favicon: row.get("favicon"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool, params: &WebsiteListParams) -> AppResult<Vec<Website>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM websites WHERE 1=1");
    if let Some(ref v) = params.site_type {
        qb.push(" AND site_type = ");
        qb.push_bind(v);
    }
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Website> {
    ids::validate_for_table(pool, "websites", id).await?;
    let row = sqlx::query("SELECT * FROM websites WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("website", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateWebsite) -> AppResult<Website> {
    let name = req.name;
let site_type = req.site_type;
let url = req.url;
let is_cloudflare = req.is_cloudflare.unwrap_or(false);
let api_base_url = req.api_base_url;
let favicon = req.favicon;
let notes = req.notes;
    let id = ids::generate(pool, "websites").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO websites (id, name, site_type, url, is_cloudflare, api_base_url, favicon, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(name)
        .bind(site_type)
        .bind(url)
        .bind(crate::types::bool_to_int(is_cloudflare))
        .bind(api_base_url)
        .bind(favicon)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateWebsite) -> AppResult<Website> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE websites SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.site_type {
        qb.push(", site_type = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.url {
        qb.push(", url = ");
        qb.push_bind(v);
    }
    if let Some(v) = req.is_cloudflare {
        qb.push(", is_cloudflare = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }
    if let Some(ref v) = req.api_base_url {
        qb.push(", api_base_url = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.favicon {
        qb.push(", favicon = ");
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
    let result = sqlx::query("DELETE FROM websites WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("website", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/websites",
    tag = "Websites",
    params(
        ("site_type" = Option<String>, Query, description = "Filter by site_type")
    ),    responses(
        (status = 200, description = "List Websites", body = Vec<Website>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<WebsiteListParams>) -> AppResult<Json<Vec<Website>>> {
    Ok(Json(list(&state.pool(), &params).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/websites/{id}",
    tag = "Websites",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Website),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Website>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/websites",
    tag = "Websites",
    request_body = CreateWebsite,
    responses(
        (status = 200, description = "Created", body = Website),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateWebsite>) -> AppResult<Json<Website>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/websites/{id}",
    tag = "Websites",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateWebsite,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Website),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateWebsite>) -> AppResult<Json<Website>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/websites/{id}",
    tag = "Websites",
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
