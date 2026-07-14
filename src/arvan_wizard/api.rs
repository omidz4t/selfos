use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};

use serde::{Deserialize, Serialize};

use crate::entities::arvan_account;
use crate::entities::domain::{self, DomainListParams};
use crate::entities::server::{self, ServerListParams};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::client::{format_rials, ArvanAuth, ArvanClient};
use super::import::run_import_job;
use super::jobs::ArvanWizardJobResponse;
use super::preview::{resolve_auth, WizardPreviewResponse};

#[derive(Debug, Deserialize)]
pub struct AccountWizardPreviewRequest {
    pub account_name: String,
    pub account_email: String,
    pub api_key: String,
}

#[derive(Debug, Deserialize)]
pub struct ServersWizardPreviewRequest {
    #[serde(default)]
    pub arvan_account_id: Option<String>,
    #[serde(default)]
    pub api_key: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct WizardImportRequest {
    pub preview_id: String,
}

#[derive(Debug, Serialize)]
pub struct WizardImportResponse {
    pub job_id: String,
    pub status: &'static str,
}

#[derive(Debug, Serialize)]
pub struct ArvanAccountStatsResponse {
    pub account_id: String,
    pub account_email: String,
    pub account_name: Option<String>,
    pub server_count: usize,
    pub linked_domain_count: usize,
    pub instances_used: Option<i64>,
    pub cores_used: Option<i64>,
    pub ram_used_mb: Option<i64>,
    pub cdn_domain_count: Option<i64>,
    pub account_balance_rials: Option<i64>,
    pub account_balance_display: Option<String>,
    pub monthly_estimate_rials: Option<i64>,
    pub monthly_estimate_display: Option<String>,
    pub balance_synced_at: Option<String>,
    pub billing_synced_at: Option<String>,
    pub regions: Vec<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/arvan-accounts/wizard/preview",
            axum::routing::post(preview_arvan_account),
        )
        .route(
            "/arvan-accounts/wizard/import",
            axum::routing::post(import_arvan_account),
        )
        .route(
            "/arvan-accounts/{id}/sync",
            axum::routing::post(sync_arvan_account),
        )
        .route("/arvan-accounts/{id}/stats", get(get_arvan_account_stats))
        .route(
            "/servers/wizard/arvan/preview",
            axum::routing::post(preview_arvan_servers),
        )
        .route(
            "/servers/wizard/arvan/import",
            axum::routing::post(import_arvan_servers),
        )
        .route("/arvan-wizard-jobs/{job_id}", get(get_arvan_wizard_job))
}

fn parse_auth(api_key: String) -> AppResult<ArvanAuth> {
    super::client::validate_auth(&ArvanAuth { api_key })
}

fn parse_inline_auth(req: &ServersWizardPreviewRequest) -> AppResult<Option<ArvanAuth>> {
    let Some(api_key) = req.api_key.as_ref() else {
        return Ok(None);
    };

    parse_auth(api_key.clone()).map(Some)
}

async fn preview_arvan_account(
    State(state): State<AppState>,
    Json(req): Json<AccountWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let auth = parse_auth(req.api_key)?;
    let preview = state
        .arvan_wizard_previews()
        .build_account_preview(&state.pool(), req.account_name, req.account_email, auth)
        .await?;

    Ok(Json(preview))
}

async fn preview_arvan_servers(
    State(state): State<AppState>,
    Json(req): Json<ServersWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let inline_auth = parse_inline_auth(&req)?;
    let preview = state
        .arvan_wizard_previews()
        .build_servers_preview(&state.pool(), req.arvan_account_id, inline_auth)
        .await?;

    Ok(Json(preview))
}

async fn start_import(state: AppState, preview_id: &str) -> AppResult<Json<WizardImportResponse>> {
    let preview_id = preview_id.trim().to_string();
    if preview_id.is_empty() {
        return Err(AppError::BadRequest("preview_id is required".to_string()));
    }

    state
        .arvan_wizard_previews()
        .load_for_import(&state.pool(), &preview_id)
        .await?;

    let jobs = state.arvan_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_import_job(
        state.pool(),
        jobs,
        state.arvan_wizard_previews().clone(),
        job_id.clone(),
        preview_id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn sync_arvan_account(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WizardImportResponse>> {
    arvan_account::find_by_id(&state.pool(), &id).await?;

    let jobs = state.arvan_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(super::sync::run_account_sync_job(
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

async fn import_arvan_account(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn import_arvan_servers(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn get_arvan_wizard_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<ArvanWizardJobResponse>> {
    let job = state
        .arvan_wizard_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("arvan wizard job", job_id))?;

    Ok(Json(job))
}

async fn get_arvan_account_stats(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<ArvanAccountStatsResponse>> {
    let account = arvan_account::find_by_id(&state.pool(), &id).await?;
    let linked_servers = server::list(
        &state.pool(),
        &ServerListParams {
            arvan_account_id: Some(id.clone()),
            ..Default::default()
        },
    )
    .await?;
    let linked_domains = domain::list(
        &state.pool(),
        &DomainListParams {
            arvan_account_id: Some(id.clone()),
            ..Default::default()
        },
    )
    .await?;
    let instances_used = account.instances_used.unwrap_or(0).max(0);
    let server_count = linked_servers.len();
    let linked_domain_count = linked_domains.len();

    let regions = match resolve_auth(&state.pool(), Some(&id), None).await {
        Ok(auth) => match ArvanClient::new(auth) {
            Ok(client) => client.list_regions().await.unwrap_or_default(),
            Err(_) => Vec::new(),
        },
        Err(_) => Vec::new(),
    };

    let monthly_estimate_rials = account.monthly_estimate_rials;
    let monthly_estimate_display = account
        .monthly_estimate_display
        .clone()
        .or(monthly_estimate_rials.map(format_rials));

    Ok(Json(ArvanAccountStatsResponse {
        account_id: account.id,
        account_email: account.account_email,
        account_name: account.account_name,
        server_count,
        linked_domain_count,
        instances_used: Some(instances_used),
        cores_used: account.cores_used,
        ram_used_mb: account.ram_used_mb,
        cdn_domain_count: account.cdn_domain_count,
        account_balance_rials: account.account_balance_rials,
        account_balance_display: account.account_balance_display,
        monthly_estimate_rials,
        monthly_estimate_display,
        balance_synced_at: account.balance_synced_at,
        billing_synced_at: account.billing_synced_at,
        regions,
    }))
}
