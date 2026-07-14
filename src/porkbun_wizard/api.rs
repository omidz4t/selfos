use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};
use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::import::run_import_job;
use super::jobs::PorkbunWizardJobResponse;
use super::preview::{resolve_auth, WizardPreviewResponse};
use super::sync::run_account_sync_job;

#[derive(Debug, Deserialize)]
pub struct WizardPreviewRequest {
    pub account_name: String,
    #[serde(default)]
    pub api_key: Option<String>,
    #[serde(default)]
    pub secret_api_key: Option<String>,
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
            "/porkbun-accounts/wizard/preview",
            axum::routing::post(preview_porkbun_account),
        )
        .route(
            "/porkbun-accounts/wizard/import",
            axum::routing::post(import_porkbun_account),
        )
        .route("/porkbun-wizard-jobs/{job_id}", get(get_porkbun_wizard_job))
        .route(
            "/porkbun-accounts/{id}/sync",
            axum::routing::post(sync_porkbun_account),
        )
}

async fn preview_porkbun_account(
    State(state): State<AppState>,
    Json(req): Json<WizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let WizardPreviewRequest {
        account_name,
        api_key,
        secret_api_key,
    } = req;
    let auth = resolve_auth(&state.pool(), None, api_key, secret_api_key).await?;
    let preview = state
        .porkbun_wizard_previews()
        .build_preview(&state.pool(), account_name, auth)
        .await?;

    Ok(Json(preview))
}

async fn import_porkbun_account(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    let preview_id = req.preview_id.trim().to_string();
    if preview_id.is_empty() {
        return Err(AppError::BadRequest("preview_id is required".to_string()));
    }

    state
        .porkbun_wizard_previews()
        .load_for_import(&state.pool(), &preview_id)
        .await?;

    let jobs = state.porkbun_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_import_job(
        state.pool(),
        jobs,
        state.porkbun_wizard_previews().clone(),
        job_id.clone(),
        preview_id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn sync_porkbun_account(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WizardImportResponse>> {
    crate::entities::porkbun_account::find_by_id(&state.pool(), &id).await?;

    let jobs = state.porkbun_wizard_jobs().clone();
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

async fn get_porkbun_wizard_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<PorkbunWizardJobResponse>> {
    let job = state
        .porkbun_wizard_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("porkbun wizard job", job_id))?;

    Ok(Json(job))
}
