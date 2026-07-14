use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_linode_account, preview_linode_account_delete, LinodeAccountDeletePreview,
};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeleteLinodeAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteLinodeAccountResponse {
    pub deleted: bool,
    pub preview: LinodeAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/linode-accounts/{id}/delete-preview",
            get(get_delete_preview),
        )
        .route(
            "/linode-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<LinodeAccountDeletePreview>> {
    let preview = preview_linode_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeleteLinodeAccountRequest>,
) -> AppResult<Json<DeleteLinodeAccountResponse>> {
    let preview = delete_linode_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeleteLinodeAccountResponse {
        deleted: true,
        preview,
    }))
}
