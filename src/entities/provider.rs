//! Provider entity — repository functions and HTTP handlers.

use axum::{extract::{Path, State}, routing::get as route_get, Json, Router};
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
pub struct Provider {
    pub id: String,
    pub name: String,
    pub website: Option<String>,
    pub api_base_url: Option<String>,
    pub favicon: Option<String>,
    pub site_title: Option<String>,
    pub site_description: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreateProvider {
    pub name: String,
    pub website: Option<String>,
    pub api_base_url: Option<String>,
    pub favicon: Option<String>,
    pub site_title: Option<String>,
    pub site_description: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdateProvider {
    pub name: Option<String>,
    pub website: Option<String>,
    pub api_base_url: Option<String>,
    pub favicon: Option<String>,
    pub site_title: Option<String>,
    pub site_description: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Provider {
    Provider {
        id: row.get("id"),
        name: row.get("name"), website: row.get("website"), api_base_url: row.get("api_base_url"), favicon: row.get("favicon"), site_title: row.get("site_title"), site_description: row.get("site_description"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<Provider>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM providers WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Provider> {
    ids::validate_for_table(pool, "providers", id).await?;
    let row = sqlx::query("SELECT * FROM providers WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("provider", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreateProvider) -> AppResult<Provider> {
    let name = req.name;
let website = req.website;
let api_base_url = req.api_base_url;
let favicon = req.favicon;
let site_title = req.site_title;
let site_description = req.site_description;
    let id = ids::generate(pool, "providers").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO providers (id, name, website, api_base_url, favicon, site_title, site_description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(name)
        .bind(website)
        .bind(api_base_url)
        .bind(favicon)
        .bind(site_title)
        .bind(site_description)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdateProvider) -> AppResult<Provider> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE providers SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.name {
        qb.push(", name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.website {
        qb.push(", website = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.api_base_url {
        qb.push(", api_base_url = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.favicon {
        qb.push(", favicon = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.site_title {
        qb.push(", site_title = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.site_description {
        qb.push(", site_description = ");
        qb.push_bind(v);
    }
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
    Ok(updated)
}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {
    let result = sqlx::query("DELETE FROM providers WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("provider", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/providers",
    tag = "Providers",
    responses(
        (status = 200, description = "List Providers", body = Vec<Provider>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<Provider>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/providers/{id}",
    tag = "Providers",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Provider),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Provider>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/providers",
    tag = "Providers",
    request_body = CreateProvider,
    responses(
        (status = 200, description = "Created", body = Provider),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreateProvider>) -> AppResult<Json<Provider>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/providers/{id}",
    tag = "Providers",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdateProvider,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Provider),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdateProvider>) -> AppResult<Json<Provider>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/providers/{id}",
    tag = "Providers",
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
