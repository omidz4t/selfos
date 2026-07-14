use axum::{
    extract::{Multipart, Path, State},
    routing::get,
    Json, Router,
};
use serde::Deserialize;
use serde_json::json;

use crate::background_jobs::{create_job, get_job, CreateBackgroundJob};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::bedrud_admin::{
    list_bedrud_users, load_bedrud_config, promote_bedrud_user, replace_bedrud_binary,
    save_bedrud_config, update_bedrud_from_release, BedrudConfigResponse, BedrudConfigSaveRequest,
    BedrudPromoteRequest, BedrudPromoteResponse, BedrudReplaceBinaryResponse,
    BedrudSshCredentials, BedrudUpdateReleaseRequest, BedrudUpdateReleaseResponse,
    BedrudUsersResponse,
};
use super::delete::{
    delete_deployment, preview_deployment_dns_deletions, DeleteDeploymentRequest,
    DeleteDeploymentResponse,
};
use super::jobs::{deployment_job_from_background, DeploymentJobResponse};
use super::madmail_admin::{sync_madmail_stats, MadmailSyncResponse};
use super::relay_registration::{
    set_relay_registration, sync_relay_registration, RelayRegistrationSyncResponse,
};
use super::releases::{list_bedrud_releases, BedrudReleaseInfo};
use super::runner::{run_deployment_job, DeploymentRequest};
use super::scripts::{DeployApp, RelayDeployConfig, RelayWwwFolder};
use super::shutdown::{shutdown_deployment, ShutdownDeploymentResponse};

#[derive(Debug, Deserialize)]
pub struct StartDeploymentRequest {
    pub app: String,
    pub linode_account_id: String,
    pub region: String,
    pub instance_type: String,
    pub label: String,
    pub image: String,
    pub root_pass: String,
    #[serde(default)]
    pub authorized_ssh_key_ids: Vec<i64>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(default)]
    pub use_domain: bool,
    #[serde(default)]
    pub domain_id: Option<String>,
    #[serde(default)]
    pub dns_host: Option<String>,
    #[serde(default)]
    pub app_domain: Option<String>,
    pub acme_email: String,
    #[serde(default = "default_lang")]
    pub lang: String,
    #[serde(default)]
    pub existing_server_id: Option<String>,
    /// GitHub release tag for Bedrud (e.g. `nightly-20260711`). When omitted, newest server build is used.
    #[serde(default)]
    pub bedrud_version: Option<String>,
    #[serde(default)]
    pub relay_config: Option<RelayDeployConfigRequest>,
}

#[derive(Debug, Deserialize, Default)]
pub struct RelayDeployConfigRequest {
    #[serde(default)]
    pub self_signed_tls: bool,
    #[serde(default)]
    pub disable_ipv6: bool,
    #[serde(default = "default_relay_www_folder")]
    pub www_folder: String,
    #[serde(default)]
    pub privacy_mail: String,
    #[serde(default)]
    pub privacy_postal: String,
    #[serde(default)]
    pub privacy_pdo: String,
    #[serde(default)]
    pub privacy_supervisor: String,
    #[serde(default)]
    pub iroh_relay: String,
    #[serde(default)]
    pub max_user_send_per_minute: String,
    #[serde(default)]
    pub max_user_send_burst_size: String,
    #[serde(default)]
    pub max_mailbox_size: String,
    #[serde(default)]
    pub max_message_size: String,
    #[serde(default)]
    pub delete_mails_after: String,
    #[serde(default)]
    pub delete_large_after: String,
    #[serde(default)]
    pub delete_inactive_users_after: String,
    #[serde(default)]
    pub username_min_length: String,
    #[serde(default)]
    pub username_max_length: String,
    #[serde(default)]
    pub password_min_length: String,
    #[serde(default)]
    pub mtail_address: String,
    #[serde(default)]
    pub imap_rawlog: bool,
    #[serde(default)]
    pub imap_compress: bool,
}

fn default_relay_www_folder() -> String {
    "default".to_string()
}

fn relay_trimmed_option(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

fn relay_config_from_request(req: &RelayDeployConfigRequest) -> RelayDeployConfig {
    RelayDeployConfig {
        self_signed_tls: req.self_signed_tls,
        disable_ipv6: req.disable_ipv6,
        www_folder: RelayWwwFolder::parse(&req.www_folder),
        privacy_mail: relay_trimmed_option(&req.privacy_mail),
        privacy_postal: relay_trimmed_option(&req.privacy_postal),
        privacy_pdo: relay_trimmed_option(&req.privacy_pdo),
        privacy_supervisor: relay_trimmed_option(&req.privacy_supervisor),
        iroh_relay: relay_trimmed_option(&req.iroh_relay),
        max_user_send_per_minute: relay_trimmed_option(&req.max_user_send_per_minute),
        max_user_send_burst_size: relay_trimmed_option(&req.max_user_send_burst_size),
        max_mailbox_size: relay_trimmed_option(&req.max_mailbox_size),
        max_message_size: relay_trimmed_option(&req.max_message_size),
        delete_mails_after: relay_trimmed_option(&req.delete_mails_after),
        delete_large_after: relay_trimmed_option(&req.delete_large_after),
        delete_inactive_users_after: relay_trimmed_option(&req.delete_inactive_users_after),
        username_min_length: relay_trimmed_option(&req.username_min_length),
        username_max_length: relay_trimmed_option(&req.username_max_length),
        password_min_length: relay_trimmed_option(&req.password_min_length),
        mtail_address: relay_trimmed_option(&req.mtail_address),
        imap_rawlog: req.imap_rawlog,
        imap_compress: req.imap_compress,
    }
}

fn default_lang() -> String {
    "en".to_string()
}

#[derive(Debug, serde::Serialize)]
pub struct StartDeploymentResponse {
    pub job_id: String,
    pub status: &'static str,
}

#[derive(Debug, Deserialize)]
pub struct SyncMadmailStatsRequest {
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/deployments", axum::routing::post(start_deployment))
        .route("/deployments/bedrud-releases", get(list_bedrud_releases_handler))
        .route("/deployment-jobs/{job_id}", get(get_deployment_job))
        .route(
            "/deployment-jobs/{job_id}/madmail/sync",
            axum::routing::post(sync_madmail_stats_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/bedrud/users",
            axum::routing::post(list_bedrud_users_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/bedrud/promote",
            axum::routing::post(promote_bedrud_user_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/bedrud/replace-binary",
            axum::routing::post(replace_bedrud_binary_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/bedrud/update-release",
            axum::routing::post(update_bedrud_from_release_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/bedrud/config/load",
            axum::routing::post(load_bedrud_config_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/bedrud/config/save",
            axum::routing::post(save_bedrud_config_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/relay/registration/sync",
            axum::routing::post(sync_relay_registration_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/relay/registration",
            axum::routing::post(set_relay_registration_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/delete",
            axum::routing::post(delete_deployment_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/shutdown",
            axum::routing::post(shutdown_deployment_handler),
        )
        .route(
            "/deployment-jobs/{job_id}/delete-dns-preview",
            get(preview_deployment_dns_delete_handler),
        )
}

async fn delete_deployment_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<DeleteDeploymentRequest>,
) -> AppResult<Json<DeleteDeploymentResponse>> {
    let response = delete_deployment(&state.pool(), &job_id, req).await?;
    Ok(Json(response))
}

async fn shutdown_deployment_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<ShutdownDeploymentResponse>> {
    let response = shutdown_deployment(&state.pool(), &job_id).await?;
    Ok(Json(response))
}

async fn preview_deployment_dns_delete_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<Vec<crate::server_delete_dns::ServerDnsDeleteCandidate>>> {
    let candidates = preview_deployment_dns_deletions(&state.pool(), &job_id).await?;
    Ok(Json(candidates))
}

fn validate_request(req: &StartDeploymentRequest) -> AppResult<DeploymentRequest> {
    let app = DeployApp::parse(&req.app)
        .ok_or_else(|| AppError::BadRequest("app must be madmail, bedrud, or relay".to_string()))?;

    let root_pass = req.root_pass.trim();
    if root_pass.len() < 8 {
        return Err(AppError::BadRequest(
            "root_pass must be at least 8 characters for deployment SSH".to_string(),
        ));
    }

    let acme_email = req.acme_email.trim();
    if acme_email.is_empty() {
        return Err(AppError::BadRequest("acme_email is required".to_string()));
    }

    if req.use_domain {
        let domain_id = req
            .domain_id
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty());
        let app_domain = req
            .app_domain
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty());

        if domain_id.is_none() {
            return Err(AppError::BadRequest(
                "domain_id is required when use_domain is true".to_string(),
            ));
        }
        if app_domain.is_none() {
            return Err(AppError::BadRequest(
                "app_domain is required when use_domain is true".to_string(),
            ));
        }
    }

    Ok(DeploymentRequest {
        app,
        linode_account_id: req.linode_account_id.trim().to_string(),
        region: req.region.trim().to_string(),
        instance_type: req.instance_type.trim().to_string(),
        label: req.label.trim().to_string(),
        image: req.image.trim().to_string(),
        root_pass: root_pass.to_string(),
        authorized_ssh_key_ids: req.authorized_ssh_key_ids.clone(),
        tags: req
            .tags
            .iter()
            .map(|tag| tag.trim().to_string())
            .filter(|tag| !tag.is_empty())
            .collect(),
        use_domain: req.use_domain,
        domain_id: req
            .domain_id
            .as_ref()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty()),
        dns_host: req
            .dns_host
            .as_ref()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty()),
        app_domain: req
            .app_domain
            .as_ref()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty()),
        acme_email: acme_email.to_string(),
        lang: if req.lang.trim().is_empty() {
            "en".to_string()
        } else {
            req.lang.trim().to_string()
        },
        existing_server_id: req
            .existing_server_id
            .as_ref()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty()),
        bedrud_version: if app == DeployApp::Bedrud {
            req.bedrud_version
                .as_ref()
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty())
        } else {
            None
        },
        relay_config: req
            .relay_config
            .as_ref()
            .map(relay_config_from_request)
            .unwrap_or_default(),
    })
}

#[derive(Debug, serde::Serialize)]
pub struct BedrudReleasesResponse {
    pub releases: Vec<BedrudReleaseInfo>,
}

async fn list_bedrud_releases_handler() -> AppResult<Json<BedrudReleasesResponse>> {
    let releases = list_bedrud_releases()
        .await
        .map_err(AppError::BadRequest)?;
    Ok(Json(BedrudReleasesResponse { releases }))
}

async fn start_deployment(
    State(state): State<AppState>,
    Json(req): Json<StartDeploymentRequest>,
) -> AppResult<Json<StartDeploymentResponse>> {
    let deployment = validate_request(&req)?;
    let pool = state.pool();

    let title = format!("Deploy {}", deployment.app.as_str());
    let payload = json!({
        "app": deployment.app.as_str(),
        "label": deployment.label,
        "region": deployment.region,
        "instance_type": deployment.instance_type,
        "use_domain": deployment.use_domain,
        "domain_id": deployment.domain_id,
        "app_domain": deployment.app_domain,
        "linode_account_id": deployment.linode_account_id,
        "bedrud_version": deployment.bedrud_version,
    });

    let job_id = create_job(
        &pool,
        CreateBackgroundJob {
            job_type: "deployment".to_string(),
            title,
            payload: Some(payload),
        },
    )
    .await
    .map_err(AppError::BadRequest)?;

    let log_hub = state.job_logs();
    tokio::spawn(run_deployment_job(
        pool,
        log_hub,
        job_id.clone(),
        deployment,
    ));

    Ok(Json(StartDeploymentResponse {
        job_id,
        status: "pending",
    }))
}

async fn sync_madmail_stats_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<SyncMadmailStatsRequest>,
) -> AppResult<Json<MadmailSyncResponse>> {
    let response = sync_madmail_stats(
        &state.pool(),
        &job_id,
        req.username,
        req.password,
        req.private_key,
    )
    .await
    .map_err(AppError::BadRequest)?;

    Ok(Json(response))
}

async fn list_bedrud_users_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<BedrudSshCredentials>,
) -> AppResult<Json<BedrudUsersResponse>> {
    let response = list_bedrud_users(&state.pool(), &job_id, req).await?;
    Ok(Json(response))
}

async fn promote_bedrud_user_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<BedrudPromoteRequest>,
) -> AppResult<Json<BedrudPromoteResponse>> {
    let response =
        promote_bedrud_user(&state.pool(), &job_id, &req.email, req.credentials).await?;
    Ok(Json(response))
}

async fn load_bedrud_config_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<BedrudSshCredentials>,
) -> AppResult<Json<BedrudConfigResponse>> {
    let response = load_bedrud_config(&state.pool(), &job_id, req).await?;
    Ok(Json(response))
}

async fn save_bedrud_config_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<BedrudConfigSaveRequest>,
) -> AppResult<Json<BedrudConfigResponse>> {
    let response = save_bedrud_config(
        &state.pool(),
        &job_id,
        &req.content,
        req.restart,
        req.credentials,
    )
    .await?;
    Ok(Json(response))
}

async fn replace_bedrud_binary_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    mut multipart: Multipart,
) -> AppResult<Json<BedrudReplaceBinaryResponse>> {
    let mut filename = String::from("bedrud");
    let mut bytes: Option<Vec<u8>> = None;
    let mut username: Option<String> = None;
    let mut password: Option<String> = None;
    let mut private_key: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|error| AppError::BadRequest(error.to_string()))?
    {
        let field_name = field.name().unwrap_or_default().to_string();
        match field_name.as_str() {
            "file" | "binary" => {
                filename = field
                    .file_name()
                    .map(ToString::to_string)
                    .unwrap_or_else(|| filename.clone());
                bytes = Some(
                    field
                        .bytes()
                        .await
                        .map_err(|error| AppError::BadRequest(error.to_string()))?
                        .to_vec(),
                );
            }
            "username" => {
                username = Some(
                    field
                        .text()
                        .await
                        .map_err(|error| AppError::BadRequest(error.to_string()))?,
                );
            }
            "password" => {
                password = Some(
                    field
                        .text()
                        .await
                        .map_err(|error| AppError::BadRequest(error.to_string()))?,
                );
            }
            "private_key" => {
                private_key = Some(
                    field
                        .text()
                        .await
                        .map_err(|error| AppError::BadRequest(error.to_string()))?,
                );
            }
            _ => {}
        }
    }

    let bytes = bytes.ok_or_else(|| {
        AppError::BadRequest("multipart field `file` with bedrud binary is required".to_string())
    })?;

    let response = replace_bedrud_binary(
        &state.pool(),
        &job_id,
        &filename,
        bytes,
        BedrudSshCredentials {
            username,
            password,
            private_key,
        },
    )
    .await?;

    Ok(Json(response))
}

async fn update_bedrud_from_release_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<BedrudUpdateReleaseRequest>,
) -> AppResult<Json<BedrudUpdateReleaseResponse>> {
    let response = update_bedrud_from_release(
        &state.pool(),
        &job_id,
        req.version.as_deref(),
        req.credentials,
    )
    .await?;
    Ok(Json(response))
}

#[derive(Debug, Deserialize)]
pub struct SetRelayRegistrationRequest {
    pub enabled: bool,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
}

async fn sync_relay_registration_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<SyncMadmailStatsRequest>,
) -> AppResult<Json<RelayRegistrationSyncResponse>> {
    let response = sync_relay_registration(
        &state.pool(),
        &job_id,
        req.username,
        req.password,
        req.private_key,
    )
    .await
    .map_err(AppError::BadRequest)?;

    Ok(Json(response))
}

async fn set_relay_registration_handler(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
    Json(req): Json<SetRelayRegistrationRequest>,
) -> AppResult<Json<RelayRegistrationSyncResponse>> {
    let response = set_relay_registration(
        &state.pool(),
        &job_id,
        req.enabled,
        req.username,
        req.password,
        req.private_key,
    )
    .await
    .map_err(AppError::BadRequest)?;

    Ok(Json(response))
}

async fn get_deployment_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<DeploymentJobResponse>> {
    let job = get_job(&state.pool(), &job_id)
        .await
        .map_err(AppError::BadRequest)?
        .ok_or_else(|| AppError::not_found("deployment job", job_id.clone()))?;

    deployment_job_from_background(job)
        .ok_or_else(|| AppError::not_found("deployment job", job_id))
        .map(Json)
}
