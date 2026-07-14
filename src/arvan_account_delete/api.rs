use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_arvan_account, preview_arvan_account_delete, ArvanAccountDeletePreview,
};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeleteArvanAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteArvanAccountResponse {
    pub deleted: bool,
    pub preview: ArvanAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/arvan-accounts/{id}/delete-preview",
            get(get_delete_preview),
        )
        .route(
            "/arvan-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<ArvanAccountDeletePreview>> {
    let preview = preview_arvan_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeleteArvanAccountRequest>,
) -> AppResult<Json<DeleteArvanAccountResponse>> {
    let preview = delete_arvan_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeleteArvanAccountResponse {
        deleted: true,
        preview,
    }))
}
