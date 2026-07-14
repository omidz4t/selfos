use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};

use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::client::OvhAuth;
use super::import::run_import_job;
use super::jobs::OvhWizardJobResponse;
use super::preview::WizardPreviewResponse;
use super::sync::run_account_sync_job;

#[derive(Debug, Deserialize)]
pub struct AccountWizardPreviewRequest {
    pub account_name: String,
    pub application_key: String,
    pub application_secret: String,
    pub consumer_key: String,
    #[serde(default)]
    pub endpoint: Option<String>,
    #[serde(default)]
    pub consumer_key_expires_at: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ServersWizardPreviewRequest {
    #[serde(default)]
    pub ovh_account_id: Option<String>,
    #[serde(default)]
    pub application_key: Option<String>,
    #[serde(default)]
    pub application_secret: Option<String>,
    #[serde(default)]
    pub consumer_key: Option<String>,
    #[serde(default)]
    pub endpoint: Option<String>,
    #[serde(default)]
    pub consumer_key_expires_at: Option<String>,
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
        .route(
            "/ovh-accounts/wizard/preview",
            axum::routing::post(preview_ovh_account),
        )
        .route(
            "/ovh-accounts/wizard/import",
            axum::routing::post(import_ovh_account),
        )
        .route(
            "/ovh-accounts/{id}/sync",
            axum::routing::post(sync_ovh_account),
        )
        .route(
            "/servers/wizard/ovh/preview",
            axum::routing::post(preview_ovh_servers),
        )
        .route(
            "/servers/wizard/ovh/import",
            axum::routing::post(import_ovh_servers),
        )
        .route("/ovh-wizard-jobs/{job_id}", get(get_ovh_wizard_job))
}

fn parse_auth(
    application_key: String,
    application_secret: String,
    consumer_key: String,
    endpoint: Option<String>,
) -> AppResult<OvhAuth> {
    super::preview::validate_auth(&OvhAuth {
        application_key,
        application_secret,
        consumer_key,
        endpoint: endpoint.unwrap_or_else(|| "ovh-ca".to_string()),
    })
}

fn parse_inline_auth(req: &ServersWizardPreviewRequest) -> AppResult<Option<OvhAuth>> {
    let has_any = req.application_key.is_some()
        || req.application_secret.is_some()
        || req.consumer_key.is_some();

    if !has_any {
        return Ok(None);
    }

    let application_key = req
        .application_key
        .clone()
        .unwrap_or_default()
        .trim()
        .to_string();
    let application_secret = req
        .application_secret
        .clone()
        .unwrap_or_default()
        .trim()
        .to_string();
    let consumer_key = req
        .consumer_key
        .clone()
        .unwrap_or_default()
        .trim()
        .to_string();

    parse_auth(
        application_key,
        application_secret,
        consumer_key,
        req.endpoint.clone(),
    )
    .map(Some)
}

async fn preview_ovh_account(
    State(state): State<AppState>,
    Json(req): Json<AccountWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let auth = parse_auth(
        req.application_key,
        req.application_secret,
        req.consumer_key,
        req.endpoint,
    )?;
    let preview = state
        .ovh_wizard_previews()
        .build_account_preview(
            &state.pool(),
            req.account_name,
            auth,
            req.consumer_key_expires_at,
        )
        .await?;

    Ok(Json(preview))
}

async fn preview_ovh_servers(
    State(state): State<AppState>,
    Json(req): Json<ServersWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let inline_auth = parse_inline_auth(&req)?;
    let preview = state
        .ovh_wizard_previews()
        .build_servers_preview(
            &state.pool(),
            req.ovh_account_id,
            inline_auth,
            req.consumer_key_expires_at,
        )
        .await?;

    Ok(Json(preview))
}

async fn start_import(state: AppState, preview_id: &str) -> AppResult<Json<WizardImportResponse>> {
    let preview_id = preview_id.trim().to_string();
    if preview_id.is_empty() {
        return Err(AppError::BadRequest("preview_id is required".to_string()));
    }

    state
        .ovh_wizard_previews()
        .load_for_import(&state.pool(), &preview_id)
        .await?;

    let jobs = state.ovh_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_import_job(
        state.pool(),
        jobs,
        state.ovh_wizard_previews().clone(),
        job_id.clone(),
        preview_id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn sync_ovh_account(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WizardImportResponse>> {
    crate::entities::ovh_account::find_by_id(&state.pool(), &id).await?;

    let jobs = state.ovh_wizard_jobs().clone();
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

async fn import_ovh_account(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn import_ovh_servers(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn get_ovh_wizard_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<OvhWizardJobResponse>> {
    let job = state
        .ovh_wizard_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("ovh wizard job", job_id))?;

    Ok(Json(job))
}
