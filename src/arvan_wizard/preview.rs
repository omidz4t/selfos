use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::entities::arvan_account;
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::{ipv6_address, ArvanAuth, ArvanClient, ArvanServer};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PreviewKind {
    Account,
    Servers,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerPreview {
    pub arvan_server_id: String,
    pub region: String,
    pub label: String,
    pub status: String,
    pub server_type: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    pub server_exists: bool,
    pub existing_server_id: Option<String>,
    pub will_create_server: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreviewSummary {
    pub server_count: usize,
    pub servers_to_create: usize,
    pub servers_existing: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WizardPreviewResponse {
    pub preview_id: String,
    pub preview_kind: PreviewKind,
    pub account_name: Option<String>,
    pub arvan_account_id: Option<String>,
    pub arvan_account_label: Option<String>,
    pub arvan_email: Option<String>,
    pub servers: Vec<ServerPreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) preview_kind: PreviewKind,
    pub(crate) account_name: Option<String>,
    pub(crate) account_email: Option<String>,
    pub(crate) arvan_account_id: Option<String>,
    pub(crate) auth: ArvanAuth,
    pub(crate) response: WizardPreviewResponse,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredAuthJson {
    api_key: String,
}

#[derive(Clone, Default)]
pub struct PreviewStore;

impl PreviewStore {
    pub async fn build_account_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        account_email: String,
        auth: ArvanAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();
        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        let account_email = account_email.trim().to_string();
        if account_email.is_empty() {
            return Err(AppError::BadRequest(
                "account_email is required".to_string(),
            ));
        }

        self.build_preview(
            pool,
            PreviewKind::Account,
            Some(account_name),
            Some(account_email),
            None,
            auth,
        )
        .await
    }

    pub async fn build_servers_preview(
        &self,
        pool: &SqlitePool,
        arvan_account_id: Option<String>,
        inline_auth: Option<ArvanAuth>,
    ) -> AppResult<WizardPreviewResponse> {
        let auth = resolve_auth(pool, arvan_account_id.as_deref(), inline_auth).await?;
        self.build_preview(
            pool,
            PreviewKind::Servers,
            None,
            None,
            arvan_account_id,
            auth,
        )
        .await
    }

    async fn build_preview(
        &self,
        pool: &SqlitePool,
        preview_kind: PreviewKind,
        account_name: Option<String>,
        account_email: Option<String>,
        arvan_account_id: Option<String>,
        auth: ArvanAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let client = ArvanClient::new(auth.clone())?;
        client.validate_credentials().await?;
        let servers = client.list_all_servers().await?;
        let existing_servers = load_existing_servers(pool).await?;

        let mut server_previews = Vec::with_capacity(servers.len());
        let mut summary = PreviewSummary {
            server_count: servers.len(),
            servers_to_create: 0,
            servers_existing: 0,
        };

        for server in servers {
            let preview = map_server_preview(&server, &existing_servers);
            if preview.server_exists {
                summary.servers_existing += 1;
            } else if preview.will_create_server {
                summary.servers_to_create += 1;
            }
            server_previews.push(preview);
        }

        let arvan_account_label = if let Some(account_id) = arvan_account_id.as_deref() {
            existing_account_label(pool, account_id)
                .await
                .ok()
                .flatten()
        } else {
            None
        };

        let resolved_email = if let Some(email) = account_email.clone() {
            Some(email)
        } else if let Some(account_id) = arvan_account_id.as_deref() {
            arvan_account::find_by_id(pool, account_id)
                .await
                .ok()
                .map(|account| account.account_email)
        } else {
            None
        };

        let preview_id = Uuid::new_v4().to_string();
        let response = WizardPreviewResponse {
            preview_id: preview_id.clone(),
            preview_kind,
            account_name: account_name.clone(),
            arvan_account_id: arvan_account_id.clone(),
            arvan_account_label,
            arvan_email: resolved_email.clone(),
            servers: server_previews,
            summary,
        };

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO arvan_wizard_previews
             (id, preview_kind, account_name, arvan_account_id, auth_json, response_json)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&preview_id)
        .bind(preview_kind_to_str(preview_kind))
        .bind(account_name)
        .bind(arvan_account_id)
        .bind(auth_json)
        .bind(response_json)
        .execute(pool)
        .await?;

        self.prune_expired(pool).await;
        Ok(response)
    }

    pub(crate) async fn load_for_import(
        &self,
        pool: &SqlitePool,
        preview_id: &str,
    ) -> AppResult<StoredPreview> {
        self.prune_expired(pool).await;

        let row = sqlx::query(
            "SELECT preview_kind, account_name, arvan_account_id, auth_json, response_json
             FROM arvan_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("arvan wizard preview", preview_id))?;

        let preview_kind = parse_preview_kind(row.get::<String, _>("preview_kind").as_str())?;
        let account_name: Option<String> = row.get("account_name");
        let arvan_account_id: Option<String> = row.get("arvan_account_id");
        let auth_json: String = row.get("auth_json");
        let response_json: String = row.get("response_json");

        let auth = deserialize_auth(&auth_json)?;
        let response: WizardPreviewResponse = serde_json::from_str(&response_json)
            .map_err(|error| AppError::BadRequest(format!("stored preview is invalid: {error}")))?;

        Ok(StoredPreview {
            preview_kind,
            account_name,
            account_email: response.arvan_email.clone(),
            arvan_account_id,
            auth,
            response,
        })
    }

    pub(crate) async fn delete(&self, pool: &SqlitePool, preview_id: &str) -> AppResult<()> {
        let result = sqlx::query("DELETE FROM arvan_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("arvan wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM arvan_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    arvan_account_id: Option<&str>,
    inline_auth: Option<ArvanAuth>,
) -> AppResult<ArvanAuth> {
    if let Some(auth) = inline_auth {
        return super::client::validate_auth(&auth);
    }

    let account_id = arvan_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Provide either arvan_account_id or API credentials".to_string())
        })?;

    let account = arvan_account::find_by_id(pool, account_id).await?;
    auth_from_account(&account)
}

pub fn auth_from_account(
    account: &crate::entities::arvan_account::ArvanAccount,
) -> AppResult<ArvanAuth> {
    let api_key = account
        .api_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("Arvan account is missing api_key".to_string()))?;

    super::client::validate_auth(&ArvanAuth {
        api_key: api_key.to_string(),
    })
}

async fn existing_account_label(pool: &SqlitePool, account_id: &str) -> AppResult<Option<String>> {
    let account = arvan_account::find_by_id(pool, account_id).await.ok();
    Ok(account.map(|value| value.account_email))
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    arvan_server_id: Option<String>,
}

async fn load_existing_servers(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingServer>> {
    let rows = sqlx::query("SELECT id, arvan_server_id FROM servers")
        .fetch_all(pool)
        .await?;

    let mut map = HashMap::new();
    for row in rows {
        let server = ExistingServer {
            id: row.get("id"),
            arvan_server_id: row.get("arvan_server_id"),
        };
        if let Some(remote_id) = &server.arvan_server_id {
            map.insert(remote_id.clone(), server);
        }
    }
    Ok(map)
}

fn map_server_preview(
    server: &ArvanServer,
    existing_servers: &HashMap<String, ExistingServer>,
) -> ServerPreview {
    let remote_id = server.arvan_server_id.clone();
    let existing = existing_servers.get(&remote_id);
    let server_exists = existing.is_some();
    let ram_gb = server.ram_mb.map(|mb| (mb + 1023) / 1024);

    ServerPreview {
        arvan_server_id: remote_id,
        region: server.region.clone(),
        label: server.display_name.clone(),
        status: server_status::from_arvan(&server.status),
        server_type: server.server_type.clone(),
        ipv4: server.ipv4.clone(),
        ipv6: ipv6_address(server.ipv6.as_deref()),
        os_name: server.os_name.clone(),
        os_version: server.os_version.clone(),
        cpu_cores: server.cpu_cores,
        ram_gb,
        server_exists,
        existing_server_id: existing.map(|value| value.id.clone()),
        will_create_server: !server_exists,
    }
}

fn serialize_auth(auth: &ArvanAuth) -> AppResult<String> {
    serde_json::to_string(&StoredAuthJson {
        api_key: auth.api_key.clone(),
    })
    .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<ArvanAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;
    super::client::validate_auth(&ArvanAuth {
        api_key: payload.api_key,
    })
}

fn preview_kind_to_str(kind: PreviewKind) -> &'static str {
    match kind {
        PreviewKind::Account => "account",
        PreviewKind::Servers => "servers",
    }
}

fn parse_preview_kind(value: &str) -> AppResult<PreviewKind> {
    match value {
        "account" => Ok(PreviewKind::Account),
        "servers" => Ok(PreviewKind::Servers),
        _ => Err(AppError::BadRequest(format!(
            "unknown arvan wizard preview kind: {value}"
        ))),
    }
}
