use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};

use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{delete_ovh_account, preview_ovh_account_delete, OvhAccountDeletePreview};

#[derive(Debug, Deserialize)]
pub struct DeletePreviewQuery {
    #[serde(default)]
    pub cascade: bool,
}

#[derive(Debug, Deserialize)]
pub struct DeleteOvhAccountRequest {
    pub cascade: bool,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteOvhAccountResponse {
    pub deleted: bool,
    pub preview: OvhAccountDeletePreview,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/ovh-accounts/{id}/delete-preview", get(get_delete_preview))
        .route(
            "/ovh-accounts/{id}/delete-with-options",
            post(delete_with_options),
        )
}

async fn get_delete_preview(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Query(query): Query<DeletePreviewQuery>,
) -> AppResult<Json<OvhAccountDeletePreview>> {
    let preview = preview_ovh_account_delete(&state.pool(), &id, query.cascade).await?;
    Ok(Json(preview))
}

async fn delete_with_options(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<DeleteOvhAccountRequest>,
) -> AppResult<Json<DeleteOvhAccountResponse>> {
    let preview = delete_ovh_account(&state.pool(), &id, body.cascade).await?;
    Ok(Json(DeleteOvhAccountResponse {
        deleted: true,
        preview,
    }))
}
