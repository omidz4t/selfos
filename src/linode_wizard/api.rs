use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};

use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::client::LinodeAuth;
use super::create::{
    create_instance, list_images, list_regions, list_ssh_keys, list_tags, list_types,
    sync_managed_ssh_keys, CreateInstanceBody, CreateInstanceResponse, LinodeSshKeysResponse,
};
use super::import::run_import_job;
use super::jobs::LinodeWizardJobResponse;
use super::preview::WizardPreviewResponse;
use super::provision_sync::sync_server_provision_status;
use super::server_delete::{delete_server, sync_server_delete_status};
use super::server_shutdown::shutdown_server;
use super::sync::run_account_sync_job;

#[derive(Debug, Deserialize)]
pub struct AccountWizardPreviewRequest {
    pub account_name: String,
    pub api_token: String,
}

#[derive(Debug, Deserialize)]
pub struct ServersWizardPreviewRequest {
    #[serde(default)]
    pub linode_account_id: Option<String>,
    #[serde(default)]
    pub api_token: Option<String>,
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
            "/linode-accounts/wizard/preview",
            axum::routing::post(preview_linode_account),
        )
        .route(
            "/linode-accounts/wizard/import",
            axum::routing::post(import_linode_account),
        )
        .route(
            "/linode-accounts/{id}/sync",
            axum::routing::post(sync_linode_account),
        )
        .route(
            "/linode-accounts/{id}/create/regions",
            get(list_create_regions),
        )
        .route("/linode-accounts/{id}/create/types", get(list_create_types))
        .route(
            "/linode-accounts/{id}/create/images",
            get(list_create_images),
        )
        .route(
            "/linode-accounts/{id}/create/ssh-keys",
            get(list_create_ssh_keys),
        )
        .route(
            "/linode-accounts/{id}/create/sync-managed-keys",
            axum::routing::post(sync_create_managed_keys),
        )
        .route("/linode-accounts/{id}/create/tags", get(list_create_tags))
        .route(
            "/linode-accounts/{id}/create/instance",
            axum::routing::post(create_linode_instance),
        )
        .route(
            "/servers/{id}/linode-provision-sync",
            axum::routing::post(sync_server_linode_provision),
        )
        .route(
            "/servers/{id}/linode-delete",
            axum::routing::post(delete_server_linode),
        )
        .route(
            "/servers/{id}/linode-delete-sync",
            axum::routing::post(sync_server_linode_delete),
        )
        .route(
            "/servers/{id}/linode-shutdown",
            axum::routing::post(shutdown_server_linode),
        )
        .route(
            "/servers/wizard/linode/preview",
            axum::routing::post(preview_linode_servers),
        )
        .route(
            "/servers/wizard/linode/import",
            axum::routing::post(import_linode_servers),
        )
        .route("/linode-wizard-jobs/{job_id}", get(get_linode_wizard_job))
}

fn parse_token(api_token: String) -> AppResult<LinodeAuth> {
    let token = api_token.trim().to_string();
    if token.is_empty() {
        return Err(AppError::BadRequest("api_token is required".to_string()));
    }
    Ok(LinodeAuth { api_token: token })
}

async fn preview_linode_account(
    State(state): State<AppState>,
    Json(req): Json<AccountWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let auth = parse_token(req.api_token)?;
    let preview = state
        .linode_wizard_previews()
        .build_account_preview(&state.pool(), req.account_name, auth)
        .await?;

    Ok(Json(preview))
}

async fn preview_linode_servers(
    State(state): State<AppState>,
    Json(req): Json<ServersWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let preview = state
        .linode_wizard_previews()
        .build_servers_preview(&state.pool(), req.linode_account_id, req.api_token)
        .await?;

    Ok(Json(preview))
}

async fn start_import(state: AppState, preview_id: &str) -> AppResult<Json<WizardImportResponse>> {
    let preview_id = preview_id.trim().to_string();
    if preview_id.is_empty() {
        return Err(AppError::BadRequest("preview_id is required".to_string()));
    }

    state
        .linode_wizard_previews()
        .load_for_import(&state.pool(), &preview_id)
        .await?;

    let jobs = state.linode_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_import_job(
        state.pool(),
        jobs,
        state.linode_wizard_previews().clone(),
        job_id.clone(),
        preview_id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn sync_linode_account(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WizardImportResponse>> {
    crate::entities::linode_account::find_by_id(&state.pool(), &id).await?;

    let jobs = state.linode_wizard_jobs().clone();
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

async fn import_linode_account(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn import_linode_servers(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn list_create_regions(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<super::client::LinodeRegion>>> {
    let regions = list_regions(&state.pool(), &id).await?;
    Ok(Json(regions))
}

#[derive(Debug, Deserialize)]
struct CreateTypesQuery {
    region: String,
}

async fn list_create_types(
    State(state): State<AppState>,
    Path(id): Path<String>,
    axum::extract::Query(query): axum::extract::Query<CreateTypesQuery>,
) -> AppResult<Json<Vec<super::client::LinodeType>>> {
    let types = list_types(&state.pool(), &id, &query.region).await?;
    Ok(Json(types))
}

async fn list_create_images(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<super::client::LinodeImage>>> {
    let images = list_images(&state.pool(), &id).await?;
    Ok(Json(images))
}

async fn list_create_ssh_keys(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<LinodeSshKeysResponse>> {
    let keys = list_ssh_keys(&state.pool(), &id).await?;
    Ok(Json(keys))
}

async fn sync_create_managed_keys(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<LinodeSshKeysResponse>> {
    let keys = sync_managed_ssh_keys(&state.pool(), &id).await?;
    Ok(Json(keys))
}

async fn list_create_tags(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<super::client::LinodeTag>>> {
    let tags = list_tags(&state.pool(), &id).await?;
    Ok(Json(tags))
}

async fn create_linode_instance(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<CreateInstanceBody>,
) -> AppResult<Json<CreateInstanceResponse>> {
    let response = create_instance(&state.pool(), &id, body).await?;
    Ok(Json(response))
}

async fn sync_server_linode_provision(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::LinodeProvisionSyncResponse>> {
    let response = sync_server_provision_status(&state.pool(), &id).await?;
    Ok(Json(response))
}

async fn delete_server_linode(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::ServerDeleteResponse>> {
    let response = delete_server(&state.pool(), &id).await?;
    Ok(Json(response))
}

async fn sync_server_linode_delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::ServerDeleteResponse>> {
    let response = sync_server_delete_status(&state.pool(), &id).await?;
    Ok(Json(response))
}

async fn shutdown_server_linode(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::ServerShutdownResponse>> {
    let response = shutdown_server(&state.pool(), &id).await?;
    Ok(Json(response))
}

async fn get_linode_wizard_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<LinodeWizardJobResponse>> {
    let job = state
        .linode_wizard_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("linode wizard job", job_id))?;

    Ok(Json(job))
}
