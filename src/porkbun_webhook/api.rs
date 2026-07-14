use axum::{
    body::Bytes,
    extract::{Path, State},
    http::{HeaderMap, StatusCode},
    routing::post,
    Json, Router,
};
use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{handle_delivery, register_webhook, test_webhook};

#[derive(Debug, Deserialize)]
pub struct RegisterWebhookRequest {
    #[serde(default)]
    pub webhook_url: Option<String>,
}

#[derive(Debug, serde::Serialize)]
pub struct RegisterWebhookResponse {
    pub endpoint_id: String,
    pub webhook_url: String,
    pub registered: bool,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/porkbun/webhook/{account_id}", post(receive_webhook))
        .route(
            "/porkbun-accounts/{id}/webhook/register",
            post(register_account_webhook),
        )
        .route(
            "/porkbun-accounts/{id}/webhook/test",
            post(test_account_webhook),
        )
}

async fn receive_webhook(
    State(state): State<AppState>,
    Path(account_id): Path<String>,
    headers: HeaderMap,
    body: Bytes,
) -> Result<StatusCode, crate::error::AppError> {
    handle_delivery(&state.pool(), &account_id, &headers, body).await?;
    Ok(StatusCode::OK)
}

async fn register_account_webhook(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<RegisterWebhookRequest>,
) -> AppResult<Json<RegisterWebhookResponse>> {
    let (endpoint_id, _secret) =
        register_webhook(&state.pool(), &id, req.webhook_url.clone()).await?;

    let base = req
        .webhook_url
        .or_else(super::service::webhook_base_url)
        .unwrap_or_default();
    let webhook_url = super::service::webhook_url_for_account(&base, &id);

    Ok(Json(RegisterWebhookResponse {
        endpoint_id,
        webhook_url,
        registered: true,
    }))
}

async fn test_account_webhook(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    test_webhook(&state.pool(), &id).await?;
    Ok(Json(serde_json::json!({ "queued": true })))
}
