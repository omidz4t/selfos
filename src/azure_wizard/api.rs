use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};

use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::client::AzureAuth;
use super::import::run_import_job;
use super::jobs::AzureWizardJobResponse;
use super::oauth::{AuthorizeResponse, OAuthExchangeResponse};
use super::preview::WizardPreviewResponse;
use super::sync::run_account_sync_job;

#[derive(Debug, Deserialize)]
pub struct AccountWizardPreviewRequest {
    pub account_name: String,
    pub tenant_id: String,
    pub client_id: String,
    pub client_secret: String,
    pub subscription_id: String,
}

#[derive(Debug, Deserialize)]
pub struct OAuthWizardPreviewRequest {
    pub oauth_session_id: String,
    pub account_name: String,
    pub subscription_id: String,
}

#[derive(Debug, Deserialize)]
pub struct OAuthExchangeRequest {
    pub code: String,
    pub state: String,
    #[serde(default)]
    pub tenant_id: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct OAuthStatusResponse {
    pub enabled: bool,
}

#[derive(Debug, Deserialize)]
pub struct ServersWizardPreviewRequest {
    #[serde(default)]
    pub azure_account_id: Option<String>,
    #[serde(default)]
    pub tenant_id: Option<String>,
    #[serde(default)]
    pub client_id: Option<String>,
    #[serde(default)]
    pub client_secret: Option<String>,
    #[serde(default)]
    pub subscription_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct WizardImportRequest {
    pub preview_id: String,
}

#[derive(Debug, serde::Serialize)]
pub struct WizardImportResponse {
    pub job_id: String,
    pub status: &'static str,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/azure-accounts/oauth/status", get(azure_oauth_status))
        .route(
            "/azure-accounts/oauth/authorize",
            get(azure_oauth_authorize),
        )
        .route(
            "/azure-accounts/oauth/exchange",
            axum::routing::post(azure_oauth_exchange),
        )
        .route(
            "/azure-accounts/wizard/preview-oauth",
            axum::routing::post(preview_azure_account_oauth),
        )
        .route(
            "/azure-accounts/wizard/preview",
            axum::routing::post(preview_azure_account),
        )
        .route(
            "/azure-accounts/wizard/import",
            axum::routing::post(import_azure_account),
        )
        .route(
            "/azure-accounts/{id}/sync",
            axum::routing::post(sync_azure_account),
        )
        .route(
            "/servers/wizard/azure/preview",
            axum::routing::post(preview_azure_servers),
        )
        .route(
            "/servers/wizard/azure/import",
            axum::routing::post(import_azure_servers),
        )
        .route("/azure-wizard-jobs/{job_id}", get(get_azure_wizard_job))
}

fn parse_auth(
    tenant_id: String,
    client_id: String,
    client_secret: String,
    subscription_id: String,
) -> AppResult<AzureAuth> {
    super::preview::validate_auth(&AzureAuth::service_principal(
        tenant_id,
        client_id,
        client_secret,
        subscription_id,
    ))
}

fn parse_inline_auth(req: &ServersWizardPreviewRequest) -> AppResult<Option<AzureAuth>> {
    let has_any = req.tenant_id.is_some()
        || req.client_id.is_some()
        || req.client_secret.is_some()
        || req.subscription_id.is_some();

    if !has_any {
        return Ok(None);
    }

    parse_auth(
        req.tenant_id.clone().unwrap_or_default(),
        req.client_id.clone().unwrap_or_default(),
        req.client_secret.clone().unwrap_or_default(),
        req.subscription_id.clone().unwrap_or_default(),
    )
    .map(Some)
}

fn require_oauth_config(state: &AppState) -> AppResult<&super::identity::AzureOAuthConfig> {
    state.azure_oauth_config().as_ref().ok_or_else(|| {
        AppError::BadRequest(
            "Azure OAuth is not configured — set AZURE_OAUTH_CLIENT_ID on the backend".to_string(),
        )
    })
}

async fn azure_oauth_status(State(state): State<AppState>) -> Json<OAuthStatusResponse> {
    Json(OAuthStatusResponse {
        enabled: state.azure_oauth_config().is_some(),
    })
}

async fn azure_oauth_authorize(
    State(state): State<AppState>,
) -> AppResult<Json<AuthorizeResponse>> {
    let config = require_oauth_config(&state)?;
    let response = state.azure_oauth().create_authorize_url(config).await?;
    Ok(Json(response))
}

async fn azure_oauth_exchange(
    State(state): State<AppState>,
    Json(req): Json<OAuthExchangeRequest>,
) -> AppResult<Json<OAuthExchangeResponse>> {
    let config = require_oauth_config(&state)?;
    let response = state
        .azure_oauth()
        .exchange_code(config, &req.state, &req.code, req.tenant_id.as_deref())
        .await?;
    Ok(Json(response))
}

async fn preview_azure_account_oauth(
    State(state): State<AppState>,
    Json(req): Json<OAuthWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let config = require_oauth_config(&state)?;
    let session = state
        .azure_oauth()
        .take_session(&req.oauth_session_id)
        .await?;

    let preview = state
        .azure_wizard_previews()
        .build_oauth_account_preview(
            &state.pool(),
            req.account_name,
            req.subscription_id,
            session,
            config.client_secret.clone(),
        )
        .await?;

    Ok(Json(preview))
}

async fn preview_azure_account(
    State(state): State<AppState>,
    Json(req): Json<AccountWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let auth = parse_auth(
        req.tenant_id,
        req.client_id,
        req.client_secret,
        req.subscription_id,
    )?;
    let preview = state
        .azure_wizard_previews()
        .build_account_preview(&state.pool(), req.account_name, auth)
        .await?;

    Ok(Json(preview))
}

async fn preview_azure_servers(
    State(state): State<AppState>,
    Json(req): Json<ServersWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let inline_auth = parse_inline_auth(&req)?;
    let preview = state
        .azure_wizard_previews()
        .build_servers_preview(&state.pool(), req.azure_account_id, inline_auth)
        .await?;

    Ok(Json(preview))
}

async fn start_import(state: AppState, preview_id: &str) -> AppResult<Json<WizardImportResponse>> {
    let preview_id = preview_id.trim().to_string();
    if preview_id.is_empty() {
        return Err(AppError::BadRequest("preview_id is required".to_string()));
    }

    state
        .azure_wizard_previews()
        .load_for_import(&state.pool(), &preview_id)
        .await?;

    let jobs = state.azure_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_import_job(
        state.pool(),
        jobs,
        state.azure_wizard_previews().clone(),
        job_id.clone(),
        preview_id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn sync_azure_account(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WizardImportResponse>> {
    crate::entities::azure_account::find_by_id(&state.pool(), &id).await?;

    let jobs = state.azure_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_account_sync_job(
        state.pool(),
        jobs,
        job_id.clone(),
        id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn import_azure_account(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn import_azure_servers(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn get_azure_wizard_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<AzureWizardJobResponse>> {
    let job = state
        .azure_wizard_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("azure wizard job", job_id))?;

    Ok(Json(job))
}
