use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_cloudflare_account, preview_cloudflare_account_delete, CloudflareAccountDeletePreview,
};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeleteCloudflareAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteCloudflareAccountResponse {
    pub deleted: bool,
    pub preview: CloudflareAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/cloudflare-accounts/{id}/delete-preview",
            get(get_delete_preview),
        )
        .route(
            "/cloudflare-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<CloudflareAccountDeletePreview>> {
    let preview = preview_cloudflare_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeleteCloudflareAccountRequest>,
) -> AppResult<Json<DeleteCloudflareAccountResponse>> {
    let preview = delete_cloudflare_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeleteCloudflareAccountResponse {
        deleted: true,
        preview,
    }))
}
