use axum::{
    extract::{Multipart, Path, State},
    routing::get,
    Json, Router,
};

use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::client::HetznerAuth;
use super::create::{
    create_server, list_images, list_labels, list_locations, list_ssh_keys, list_type_catalog,
    list_types, CreateServerBody, CreateServerResponse,
};
use super::import::run_import_job;
use super::invoice_import::import_invoice_pdf;
use super::invoice_items::sync_invoice_items_from_record;
use super::jobs::HetznerWizardJobResponse;
use super::preview::WizardPreviewResponse;
use super::provision_sync::sync_server_provision_status;
use super::sync::run_account_sync_job;

#[derive(Debug, Deserialize)]
pub struct AccountWizardPreviewRequest {
    pub account_name: String,
    pub api_token: String,
}

#[derive(Debug, Deserialize)]
pub struct ServersWizardPreviewRequest {
    #[serde(default)]
    pub hetzner_account_id: Option<String>,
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
            "/hetzner-accounts/wizard/preview",
            axum::routing::post(preview_hetzner_account),
        )
        .route(
            "/hetzner-accounts/wizard/import",
            axum::routing::post(import_hetzner_account),
        )
        .route(
            "/hetzner-accounts/{id}/sync",
            axum::routing::post(sync_hetzner_account),
        )
        .route(
            "/hetzner-accounts/{id}/invoices/import",
            axum::routing::post(import_hetzner_invoice_pdf),
        )
        .route(
            "/hetzner-invoices/{id}/sync-items",
            axum::routing::post(sync_hetzner_invoice_items),
        )
        .route(
            "/hetzner-accounts/{id}/create/regions",
            get(list_create_regions),
        )
        .route(
            "/hetzner-accounts/{id}/create/types",
            get(list_create_types),
        )
        .route(
            "/hetzner-accounts/{id}/create/type-catalog",
            get(list_create_type_catalog),
        )
        .route(
            "/hetzner-accounts/{id}/create/images",
            get(list_create_images),
        )
        .route(
            "/hetzner-accounts/{id}/create/ssh-keys",
            get(list_create_ssh_keys),
        )
        .route(
            "/hetzner-accounts/{id}/create/labels",
            get(list_create_labels),
        )
        .route(
            "/hetzner-accounts/{id}/create/server",
            axum::routing::post(create_hetzner_server),
        )
        .route(
            "/servers/{id}/hetzner-provision-sync",
            axum::routing::post(sync_server_hetzner_provision),
        )
        .route(
            "/servers/wizard/hetzner/preview",
            axum::routing::post(preview_hetzner_servers),
        )
        .route(
            "/servers/wizard/hetzner/import",
            axum::routing::post(import_hetzner_servers),
        )
        .route("/hetzner-wizard-jobs/{job_id}", get(get_hetzner_wizard_job))
}

fn parse_token(api_token: String) -> AppResult<HetznerAuth> {
    let token = api_token.trim().to_string();
    if token.is_empty() {
        return Err(AppError::BadRequest("api_token is required".to_string()));
    }
    Ok(HetznerAuth { api_token: token })
}

async fn preview_hetzner_account(
    State(state): State<AppState>,
    Json(req): Json<AccountWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let auth = parse_token(req.api_token)?;
    let preview = state
        .hetzner_wizard_previews()
        .build_account_preview(&state.pool(), req.account_name, auth)
        .await?;

    Ok(Json(preview))
}

async fn preview_hetzner_servers(
    State(state): State<AppState>,
    Json(req): Json<ServersWizardPreviewRequest>,
) -> AppResult<Json<WizardPreviewResponse>> {
    let preview = state
        .hetzner_wizard_previews()
        .build_servers_preview(&state.pool(), req.hetzner_account_id, req.api_token)
        .await?;

    Ok(Json(preview))
}

async fn start_import(state: AppState, preview_id: &str) -> AppResult<Json<WizardImportResponse>> {
    let preview_id = preview_id.trim().to_string();
    if preview_id.is_empty() {
        return Err(AppError::BadRequest("preview_id is required".to_string()));
    }

    state
        .hetzner_wizard_previews()
        .load_for_import(&state.pool(), &preview_id)
        .await?;

    let jobs = state.hetzner_wizard_jobs().clone();
    let job_id = jobs.create_job().await;

    tokio::spawn(run_import_job(
        state.pool(),
        jobs,
        state.hetzner_wizard_previews().clone(),
        job_id.clone(),
        preview_id,
    ));

    Ok(Json(WizardImportResponse {
        job_id,
        status: "pending",
    }))
}

async fn import_hetzner_invoice_pdf(
    State(state): State<AppState>,
    Path(id): Path<String>,
    mut multipart: Multipart,
) -> AppResult<Json<super::ImportHetznerInvoiceResponse>> {
    let mut filename = String::from("invoice.pdf");
    let mut pdf_bytes: Option<Vec<u8>> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|error| AppError::BadRequest(error.to_string()))?
    {
        let field_name = field.name().unwrap_or_default().to_string();
        if field_name != "file" && field_name != "invoice" {
            continue;
        }

        filename = field
            .file_name()
            .map(ToString::to_string)
            .unwrap_or_else(|| filename.clone());
        pdf_bytes = Some(
            field
                .bytes()
                .await
                .map_err(|error| AppError::BadRequest(error.to_string()))?
                .to_vec(),
        );
        break;
    }

    let pdf_bytes = pdf_bytes.ok_or_else(|| {
        AppError::BadRequest("multipart field `file` with PDF content is required".to_string())
    })?;

    if pdf_bytes.is_empty() {
        return Err(AppError::BadRequest("uploaded PDF is empty".to_string()));
    }

    let response = import_invoice_pdf(&state.pool(), &id, &filename, &pdf_bytes).await?;
    Ok(Json(response))
}

#[derive(Debug, serde::Serialize)]
struct SyncHetznerInvoiceItemsResponse {
    items: Vec<crate::entities::hetzner_invoice_item::HetznerInvoiceItem>,
}

async fn sync_hetzner_invoice_items(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<SyncHetznerInvoiceItemsResponse>> {
    let invoice = crate::entities::hetzner_invoice::find_by_id(&state.pool(), &id).await?;
    let items = sync_invoice_items_from_record(
        &state.pool(),
        &invoice.id,
        &invoice.hetzner_account_id,
        &invoice.extracted_data,
    )
    .await?;

    Ok(Json(SyncHetznerInvoiceItemsResponse { items }))
}

async fn sync_hetzner_account(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WizardImportResponse>> {
    crate::entities::hetzner_account::find_by_id(&state.pool(), &id).await?;

    let jobs = state.hetzner_wizard_jobs().clone();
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

async fn import_hetzner_account(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

async fn import_hetzner_servers(
    State(state): State<AppState>,
    Json(req): Json<WizardImportRequest>,
) -> AppResult<Json<WizardImportResponse>> {
    start_import(state, &req.preview_id).await
}

#[derive(Debug, Deserialize)]
struct CreateTypesQuery {
    location: String,
}

async fn list_create_regions(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<super::client::HetznerLocation>>> {
    let regions = list_locations(&state.pool(), &id).await?;
    Ok(Json(regions))
}

async fn list_create_types(
    State(state): State<AppState>,
    Path(id): Path<String>,
    axum::extract::Query(query): axum::extract::Query<CreateTypesQuery>,
) -> AppResult<Json<Vec<super::create::HetznerCreateType>>> {
    let types = list_types(&state.pool(), &id, &query.location).await?;
    Ok(Json(types))
}

async fn list_create_type_catalog(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::create::HetznerCreateTypeCatalog>> {
    let catalog = list_type_catalog(&state.pool(), &id).await?;
    Ok(Json(catalog))
}

async fn list_create_images(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<super::create::HetznerCreateImage>>> {
    let images = list_images(&state.pool(), &id).await?;
    Ok(Json(images))
}

async fn list_create_ssh_keys(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::create::HetznerSshKeysResponse>> {
    let keys = list_ssh_keys(&state.pool(), &id).await?;
    Ok(Json(keys))
}

async fn list_create_labels(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<super::create::HetznerCreateLabel>>> {
    let labels = list_labels(&state.pool(), &id).await?;
    Ok(Json(labels))
}

async fn create_hetzner_server(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(body): Json<CreateServerBody>,
) -> AppResult<Json<CreateServerResponse>> {
    let response = create_server(&state.pool(), &id, body).await?;
    Ok(Json(response))
}

async fn sync_server_hetzner_provision(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<super::HetznerProvisionSyncResponse>> {
    let response = sync_server_provision_status(&state.pool(), &id).await?;
    Ok(Json(response))
}

async fn get_hetzner_wizard_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<HetznerWizardJobResponse>> {
    let job = state
        .hetzner_wizard_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("hetzner wizard job", job_id))?;

    Ok(Json(job))
}
