//! Person entity — repository functions and HTTP handlers.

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
pub struct Person {
    pub id: String,
    pub full_name: String,
    pub emoji: Option<String>,
    pub icon: Option<String>,
    pub photo_blob_id: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub role: Option<String>,
    #[schema(value_type = crate::wallet_networks::WalletNetwork)]
    pub wallet_network: Option<String>,
    pub wallet_address: Option<String>,
    pub default_key_id: Option<String>,
    pub notes: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct CreatePerson {
    pub full_name: String,
    pub emoji: Option<String>,
    pub icon: Option<String>,
    pub photo_blob_id: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub role: Option<String>,
    #[schema(value_type = crate::wallet_networks::WalletNetwork)]
    pub wallet_network: Option<String>,
    pub wallet_address: Option<String>,
    pub default_key_id: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct UpdatePerson {
    pub full_name: Option<String>,
    pub emoji: Option<String>,
    pub icon: Option<String>,
    pub photo_blob_id: Option<String>,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub role: Option<String>,
    #[schema(value_type = crate::wallet_networks::WalletNetwork)]
    pub wallet_network: Option<String>,
    pub wallet_address: Option<String>,
    pub default_key_id: Option<String>,
    pub notes: Option<String>,
}

fn from_row(row: &sqlx::sqlite::SqliteRow) -> Person {
    Person {
        id: row.get("id"),
        full_name: row.get("full_name"), emoji: row.get("emoji"), icon: row.get("icon"), photo_blob_id: row.get("photo_blob_id"), email: row.get("email"), phone: row.get("phone"), role: row.get("role"), wallet_network: row.get("wallet_network"), wallet_address: row.get("wallet_address"), default_key_id: row.get("default_key_id"), notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

pub async fn list(pool: &SqlitePool) -> AppResult<Vec<Person>> {
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM people WHERE 1=1");

    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<Person> {
    ids::validate_for_table(pool, "people", id).await?;
    let row = sqlx::query("SELECT * FROM people WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("person", id))?;
    Ok(from_row(&row))
}

pub async fn create(pool: &SqlitePool, req: CreatePerson) -> AppResult<Person> {
    let full_name = req.full_name;
let emoji = req.emoji;
let icon = req.icon;
let photo_blob_id = req.photo_blob_id;
let email = req.email;
let phone = req.phone;
let role = req.role;
let wallet_network = req.wallet_network;
let wallet_address = req.wallet_address;
let default_key_id = req.default_key_id;
let notes = req.notes;
    let id = ids::generate(pool, "people").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO people (id, full_name, emoji, icon, photo_blob_id, email, phone, role, wallet_network, wallet_address, default_key_id, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
        .bind(&id)
        .bind(full_name)
        .bind(emoji)
        .bind(icon)
        .bind(photo_blob_id)
        .bind(email)
        .bind(phone)
        .bind(role)
        .bind(wallet_network)
        .bind(wallet_address)
        .bind(default_key_id)
        .bind(notes)
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
    Ok(created)
}

pub async fn update(pool: &SqlitePool, id: &str, req: UpdatePerson) -> AppResult<Person> {
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE people SET updated_at = ");
    qb.push_bind(types::now());
    if let Some(ref v) = req.full_name {
        qb.push(", full_name = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.emoji {
        qb.push(", emoji = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.icon {
        qb.push(", icon = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.photo_blob_id {
        qb.push(", photo_blob_id = ");
        if v.trim().is_empty() {
            qb.push_bind(None::<String>);
        } else {
            qb.push_bind(v);
        }
    }
    if let Some(ref v) = req.email {
        qb.push(", email = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.phone {
        qb.push(", phone = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.role {
        qb.push(", role = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.wallet_network {
        qb.push(", wallet_network = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.wallet_address {
        qb.push(", wallet_address = ");
        qb.push_bind(v);
    }
    if let Some(ref v) = req.default_key_id {
        qb.push(", default_key_id = ");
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
    let result = sqlx::query("DELETE FROM people WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("person", id));
    }
    Ok(())
}

#[utoipa::path(
    get,
    path = "/api/v1/people",
    tag = "People",
    responses(
        (status = 200, description = "List People", body = Vec<Person>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn list_handler(State(state): State<AppState>) -> AppResult<Json<Vec<Person>>> {
    Ok(Json(list(&state.pool()).await?))
}

#[utoipa::path(
    get,
    path = "/api/v1/people/{id}",
    tag = "People",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = Person),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<Person>> {
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}

#[utoipa::path(
    post,
    path = "/api/v1/people",
    tag = "People",
    request_body = CreatePerson,
    responses(
        (status = 200, description = "Created", body = Person),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<CreatePerson>) -> AppResult<Json<Person>> {
    Ok(Json(create(&state.pool(), req).await?))
}

#[utoipa::path(
    put,
    path = "/api/v1/people/{id}",
    tag = "People",
    params(("id" = String, Path, description = "Record ID")),
    request_body = UpdatePerson,
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = Person),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<UpdatePerson>) -> AppResult<Json<Person>> {
    Ok(Json(update(&state.pool(), &id, req).await?))
}

#[utoipa::path(
    delete,
    path = "/api/v1/people/{id}",
    tag = "People",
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
