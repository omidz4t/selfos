use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_azure_account, preview_azure_account_delete, AzureAccountDeletePreview,
};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeleteAzureAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteAzureAccountResponse {
    pub deleted: bool,
    pub preview: AzureAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/azure-accounts/{id}/delete-preview",
            get(get_delete_preview),
        )
        .route(
            "/azure-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<AzureAccountDeletePreview>> {
    let preview = preview_azure_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeleteAzureAccountRequest>,
) -> AppResult<Json<DeleteAzureAccountResponse>> {
    let preview = delete_azure_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeleteAzureAccountResponse {
        deleted: true,
        preview,
    }))
}
