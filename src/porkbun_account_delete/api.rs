use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_porkbun_account, preview_porkbun_account_delete, PorkbunAccountDeletePreview,
};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeletePorkbunAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeletePorkbunAccountResponse {
    pub deleted: bool,
    pub preview: PorkbunAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/porkbun-accounts/{id}/delete-preview",
            get(get_delete_preview),
        )
        .route(
            "/porkbun-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<PorkbunAccountDeletePreview>> {
    let preview = preview_porkbun_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeletePorkbunAccountRequest>,
) -> AppResult<Json<DeletePorkbunAccountResponse>> {
    let preview = delete_porkbun_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeletePorkbunAccountResponse {
        deleted: true,
        preview,
    }))
}
