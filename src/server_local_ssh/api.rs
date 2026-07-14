use std::path::PathBuf;

use axum::{
    extract::{Path, State},
    routing::post,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;

use crate::entities::server_access::{
    self, CreateServerAccess, ServerAccessListParams, UpdateServerAccess,
};
use crate::error::AppResult;
use crate::me_person::{ensure_me_person, import_local_ssh_keys};
use crate::ssh::exec::ssh_exec;
use crate::ssh::SshConnectConfig;
use crate::state::AppState;

const DEFAULT_KEY_REL_PATH: &str = ".ssh/id_rsa";
const PROBE_COMMAND: &str = "whoami";

#[derive(Debug, Deserialize)]
pub struct ProbeLocalSshKeyRequest {
    #[serde(default)]
    pub person_id: Option<String>,
    #[serde(default)]
    pub key_path: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ProbeLocalSshKeyResponse {
    pub ok: bool,
    pub imported: bool,
    pub already_configured: bool,
    pub keys_imported_to_me: bool,
    pub message: String,
    pub key_path: String,
    pub person_id: Option<String>,
    pub username: Option<String>,
    pub server_access_id: Option<String>,
    pub person_key_id: Option<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new().route(
        "/servers/{id}/probe-local-ssh-key",
        post(probe_local_ssh_key),
    )
}

#[derive(Debug, sqlx::FromRow)]
struct ServerSshRow {
    hostname: Option<String>,
    ipv4: Option<String>,
    ssh_user: String,
    ssh_port: i64,
}

fn expand_home_path(path: &str) -> PathBuf {
    if let Some(rest) = path.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join(rest);
        }
    }
    PathBuf::from(path)
}

fn default_key_path() -> PathBuf {
    expand_home_path(&format!("~/{DEFAULT_KEY_REL_PATH}"))
}

fn build_ssh_config(server: &ServerSshRow, username: &str, private_key: &str) -> SshConnectConfig {
    let host = server
        .ipv4
        .as_deref()
        .or(server.hostname.as_deref())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or("127.0.0.1")
        .to_string();

    SshConnectConfig {
        host,
        port: u16::try_from(server.ssh_port.max(1)).unwrap_or(22),
        username: username.to_string(),
        password: None,
        private_key: Some(private_key.to_string()),
        command: None,
    }
}

async fn load_server(pool: &SqlitePool, server_id: &str) -> AppResult<ServerSshRow> {
    sqlx::query_as::<_, ServerSshRow>(
        "SELECT hostname, ipv4, ssh_user, ssh_port FROM servers WHERE id = ?",
    )
    .bind(server_id)
    .fetch_optional(pool)
    .await?
    .map(Ok)
    .unwrap_or_else(|| Err(crate::error::AppError::not_found("server", server_id)))
}

async fn find_existing_access_for_person(
    pool: &SqlitePool,
    server_id: &str,
    person_id: &str,
    key_id: &str,
) -> AppResult<Option<(String, bool)>> {
    let rows = server_access::list(
        pool,
        &ServerAccessListParams {
            server_id: Some(server_id.to_string()),
            person_id: Some(person_id.to_string()),
        },
    )
    .await?;

    if let Some(existing) = rows.into_iter().find(|row| row.access_method == "ssh_key") {
        let already = existing.key_id.as_deref() == Some(key_id);
        return Ok(Some((existing.id, already)));
    }

    Ok(None)
}

async fn probe_with_usernames(server: &ServerSshRow, private_key: &str) -> Result<String, String> {
    let primary = server.ssh_user.trim();
    let mut candidates = vec![primary.to_string()];
    if primary != "root" {
        candidates.push("root".to_string());
    }

    let mut last_err = String::new();
    for username in candidates {
        let config = build_ssh_config(server, &username, private_key);
        match ssh_exec(&config, PROBE_COMMAND).await {
            Ok(output) => {
                let remote = output.trim().to_string();
                return Ok(if remote.is_empty() { username } else { remote });
            }
            Err(err) => last_err = err,
        }
    }

    Err(last_err)
}

async fn upsert_server_access(
    pool: &SqlitePool,
    server_id: &str,
    person_id: &str,
    key_id: &str,
    username: &str,
) -> AppResult<(String, bool)> {
    if let Some((access_id, already)) =
        find_existing_access_for_person(pool, server_id, person_id, key_id).await?
    {
        if already {
            return Ok((access_id, false));
        }

        let updated = server_access::update(
            pool,
            &access_id,
            UpdateServerAccess {
                key_id: Some(key_id.to_string()),
                username: Some(username.to_string()),
                ..Default::default()
            },
        )
        .await?;
        return Ok((updated.id, true));
    }

    let created = server_access::create(
        pool,
        CreateServerAccess {
            server_id: server_id.to_string(),
            person_id: person_id.to_string(),
            key_id: Some(key_id.to_string()),
            username: Some(username.to_string()),
            password_hash: None,
            access_method: Some("ssh_key".to_string()),
            access_type: None,
            granted_at: None,
            expires_at: None,
            notes: Some("Granted to Me via local SSH key".to_string()),
        },
    )
    .await?;

    Ok((created.id, true))
}

async fn probe_local_ssh_key(
    State(state): State<AppState>,
    Path(server_id): Path<String>,
    Json(req): Json<ProbeLocalSshKeyRequest>,
) -> AppResult<Json<ProbeLocalSshKeyResponse>> {
    let pool = state.pool();
    let me = ensure_me_person(&pool).await?;
    let imported_keys = import_local_ssh_keys(&pool, &me.id).await?;
    let keys_imported_to_me = !imported_keys.is_empty();

    let key_path = req
        .key_path
        .as_deref()
        .map(expand_home_path)
        .unwrap_or_else(default_key_path);
    let key_path_display = key_path.display().to_string();

    let default_key = imported_keys
        .iter()
        .find(|key| key.key_path == key_path_display)
        .or_else(|| imported_keys.first());

    let person_key_id = default_key.map(|key| key.person_key_id.clone());
    let person_id = req.person_id.as_deref().unwrap_or(&me.id).to_string();

    if person_key_id.is_none() {
        return Ok(Json(ProbeLocalSshKeyResponse {
            ok: false,
            imported: false,
            already_configured: false,
            keys_imported_to_me,
            message: "no local private key found (checked ~/.ssh/id_rsa and siblings)".to_string(),
            key_path: key_path_display,
            person_id: Some(person_id),
            username: None,
            server_access_id: None,
            person_key_id: None,
        }));
    }

    let person_key_id = person_key_id.unwrap();
    let private_key = std::fs::read_to_string(&key_path)
        .map(|content| content.trim().to_string())
        .unwrap_or_default();

    let server = load_server(&pool, &server_id).await?;
    let remote_username = probe_with_usernames(&server, &private_key).await;
    let access_username = remote_username
        .clone()
        .unwrap_or_else(|_| server.ssh_user.trim().to_string());

    let (server_access_id, access_created) = upsert_server_access(
        &pool,
        &server_id,
        &person_id,
        &person_key_id,
        &access_username,
    )
    .await?;

    if let Ok(remote_username) = remote_username {
        let imported = access_created || keys_imported_to_me;
        let already_configured = !access_created && !keys_imported_to_me;

        return Ok(Json(ProbeLocalSshKeyResponse {
            ok: true,
            imported,
            already_configured,
            keys_imported_to_me,
            message: if imported {
                format!("SSH works as {remote_username}; access saved for Me")
            } else {
                "SSH works and access already configured for Me".to_string()
            },
            key_path: key_path_display,
            person_id: Some(person_id),
            username: Some(remote_username),
            server_access_id: Some(server_access_id),
            person_key_id: Some(person_key_id),
        }));
    }

    let ssh_error = remote_username.err().unwrap_or_default();
    Ok(Json(ProbeLocalSshKeyResponse {
        ok: false,
        imported: access_created || keys_imported_to_me,
        already_configured: !access_created && !keys_imported_to_me,
        keys_imported_to_me,
        message: if keys_imported_to_me || access_created {
            format!(
                "Saved local keys to Me and linked access; SSH auth not verified yet: {ssh_error}"
            )
        } else {
            ssh_error
        },
        key_path: key_path_display,
        person_id: Some(person_id),
        username: Some(access_username),
        server_access_id: Some(server_access_id),
        person_key_id: Some(person_key_id),
    }))
}
