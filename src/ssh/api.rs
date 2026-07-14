use axum::{
    extract::{Path, State},
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::exec::ssh_exec_with_timeout;
use super::protocol::{
    CreateSshSessionRequest, SshConnectConfig, SshSessionResponse, UpdateSshSessionRequest,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/ssh-sessions", get(list_sessions).post(create_session))
        .route(
            "/ssh-sessions/{id}",
            get(get_session)
                .put(rename_session)
                .patch(rename_session)
                .delete(disconnect_session),
        )
        .route("/ssh/exec", post(ssh_exec_handler))
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct SshExecRequest {
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    pub username: String,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
    /// Remote command to run (non-interactive exec, not a full PTY shell).
    pub command: String,
    /// Max seconds to wait for command completion (default 60, max 600).
    #[serde(default = "default_timeout_secs")]
    pub timeout_secs: u64,
}

fn default_ssh_port() -> u16 {
    22
}

fn default_timeout_secs() -> u64 {
    60
}

#[derive(Debug, Serialize, ToSchema)]
pub struct SshExecResponse {
    pub host: String,
    pub port: u16,
    pub username: String,
    pub command: String,
    pub output: String,
    pub success: bool,
    pub error: Option<String>,
    pub timeout_secs: u64,
}

/// One-shot remote command over SSH (uses backend `ssh_exec`, not WebSocket PTY).
#[utoipa::path(
    post,
    path = "/api/v1/ssh/exec",
    tag = "SSH",
    request_body = SshExecRequest,
    responses(
        (status = 200, description = "Command finished", body = SshExecResponse),
        (status = 400, description = "Bad request", body = crate::error::ErrorBody),
    )
)]
async fn ssh_exec_handler(
    Json(req): Json<SshExecRequest>,
) -> AppResult<Json<SshExecResponse>> {
    if req.host.trim().is_empty() {
        return Err(AppError::BadRequest("host is required".into()));
    }
    if req.username.trim().is_empty() {
        return Err(AppError::BadRequest("username is required".into()));
    }
    if req.command.trim().is_empty() {
        return Err(AppError::BadRequest("command is required".into()));
    }
    if req.password.is_none() && req.private_key.is_none() {
        return Err(AppError::BadRequest(
            "password or private_key is required".into(),
        ));
    }

    let timeout_secs = req.timeout_secs.clamp(1, 600);
    let host = req.host.trim().to_string();
    let port = if req.port == 0 { 22 } else { req.port };
    let username = req.username.trim().to_string();
    let command = req.command.trim().to_string();
    let config = SshConnectConfig {
        host: host.clone(),
        port,
        username: username.clone(),
        password: req.password,
        private_key: req.private_key,
        command: None,
    };

    match ssh_exec_with_timeout(&config, &command, timeout_secs).await {
        Ok(output) => Ok(Json(SshExecResponse {
            host,
            port,
            username,
            command,
            output,
            success: true,
            error: None,
            timeout_secs,
        })),
        Err(error) => {
            // Still 200 with success=false so agents can read partial/failed output cleanly.
            Ok(Json(SshExecResponse {
                host,
                port,
                username,
                command,
                output: error.clone(),
                success: false,
                error: Some(error),
                timeout_secs,
            }))
        }
    }
}

async fn list_sessions(State(state): State<AppState>) -> AppResult<Json<Vec<SshSessionResponse>>> {
    let sessions = state.ssh_sessions().list_sessions().await?;
    Ok(Json(sessions))
}

async fn create_session(
    State(state): State<AppState>,
    Json(req): Json<CreateSshSessionRequest>,
) -> AppResult<Json<SshSessionResponse>> {
    if req.label.trim().is_empty() {
        return Err(crate::error::AppError::BadRequest(
            "label is required".to_string(),
        ));
    }
    if req.host.trim().is_empty() {
        return Err(crate::error::AppError::BadRequest(
            "host is required".to_string(),
        ));
    }
    if req.username.trim().is_empty() {
        return Err(crate::error::AppError::BadRequest(
            "username is required".to_string(),
        ));
    }

    let session = state.ssh_sessions().create_session(req).await?;
    Ok(Json(session))
}

async fn get_session(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<SshSessionResponse>> {
    let session = state.ssh_sessions().get_session(&id).await?;
    Ok(Json(session))
}

async fn rename_session(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<UpdateSshSessionRequest>,
) -> AppResult<Json<SshSessionResponse>> {
    let session = state.ssh_sessions().rename_session(&id, &req.label).await?;
    Ok(Json(session))
}

async fn disconnect_session(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<serde_json::Value>> {
    state.ssh_sessions().disconnect_session(&id).await?;
    Ok(Json(serde_json::json!({ "deleted": true })))
}
