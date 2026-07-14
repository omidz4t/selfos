use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_hetzner_account, preview_hetzner_account_delete, HetznerAccountDeletePreview,
};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeleteHetznerAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteHetznerAccountResponse {
    pub deleted: bool,
    pub preview: HetznerAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/hetzner-accounts/{id}/delete-preview",
            get(get_delete_preview),
        )
        .route(
            "/hetzner-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<HetznerAccountDeletePreview>> {
    let preview = preview_hetzner_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeleteHetznerAccountRequest>,
) -> AppResult<Json<DeleteHetznerAccountResponse>> {
    let preview = delete_hetzner_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeleteHetznerAccountResponse {
        deleted: true,
        preview,
    }))
}
