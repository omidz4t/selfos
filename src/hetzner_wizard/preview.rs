use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::entities::hetzner_account;
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::{
    account_email_from_name, included_traffic_gb, ipv6_address, memory_gb, parse_image,
    server_labels_csv, storage_gb, HetznerAuth, HetznerClient, HetznerServer,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PreviewKind {
    Account,
    Servers,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerPreview {
    pub hetzner_server_id: String,
    pub label: String,
    pub status: String,
    pub region: String,
    pub instance_type: String,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    pub storage_gb: Option<i64>,
    pub bandwidth_gb: Option<i64>,
    pub created: String,
    pub tags: Vec<String>,
    pub server_exists: bool,
    pub existing_server_id: Option<String>,
    pub will_create_server: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreviewSummary {
    pub instance_count: usize,
    pub servers_to_create: usize,
    pub servers_existing: usize,
    pub invoice_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WizardPreviewResponse {
    pub preview_id: String,
    pub preview_kind: PreviewKind,
    pub account_name: Option<String>,
    pub hetzner_account_id: Option<String>,
    pub hetzner_account_label: Option<String>,
    pub hetzner_email: Option<String>,
    pub instances: Vec<ServerPreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) preview_kind: PreviewKind,
    pub(crate) account_name: Option<String>,
    pub(crate) hetzner_account_id: Option<String>,
    pub(crate) auth: HetznerAuth,
    pub(crate) response: WizardPreviewResponse,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredAuthJson {
    api_token: String,
}

#[derive(Clone, Default)]
pub struct PreviewStore;

impl PreviewStore {
    pub async fn build_account_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        auth: HetznerAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();
        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        self.build_preview(pool, PreviewKind::Account, Some(account_name), None, auth)
            .await
    }

    pub async fn build_servers_preview(
        &self,
        pool: &SqlitePool,
        hetzner_account_id: Option<String>,
        api_token: Option<String>,
    ) -> AppResult<WizardPreviewResponse> {
        let auth = resolve_auth(pool, hetzner_account_id.as_deref(), api_token).await?;
        self.build_preview(pool, PreviewKind::Servers, None, hetzner_account_id, auth)
            .await
    }

    async fn build_preview(
        &self,
        pool: &SqlitePool,
        preview_kind: PreviewKind,
        account_name: Option<String>,
        hetzner_account_id: Option<String>,
        auth: HetznerAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let client = HetznerClient::new(auth.clone());
        let servers = client.list_all_servers().await?;
        let existing_servers = load_existing_servers(pool).await?;
        let invoice_count = client
            .pricing()
            .await
            .map(|pricing| super::invoices::count_billing_records_for_servers(&servers, &pricing))
            .unwrap_or(0);

        let mut instance_previews = Vec::with_capacity(servers.len());
        let mut summary = PreviewSummary {
            instance_count: servers.len(),
            servers_to_create: 0,
            servers_existing: 0,
            invoice_count,
        };

        for server in servers {
            let preview = map_server_preview(&server, &existing_servers);
            if preview.server_exists {
                summary.servers_existing += 1;
            } else if preview.will_create_server {
                summary.servers_to_create += 1;
            }
            instance_previews.push(preview);
        }

        let hetzner_account_label = if let Some(account_id) = hetzner_account_id.as_deref() {
            existing_account_label(pool, account_id)
                .await
                .ok()
                .flatten()
        } else {
            None
        };

        let hetzner_email = account_name
            .as_deref()
            .map(account_email_from_name)
            .or_else(|| hetzner_account_label.clone());

        let preview_id = Uuid::new_v4().to_string();
        let response = WizardPreviewResponse {
            preview_id: preview_id.clone(),
            preview_kind,
            account_name: account_name.clone(),
            hetzner_account_id: hetzner_account_id.clone(),
            hetzner_account_label,
            hetzner_email,
            instances: instance_previews,
            summary,
        };

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO hetzner_wizard_previews
             (id, preview_kind, account_name, hetzner_account_id, auth_json, response_json)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&preview_id)
        .bind(preview_kind_to_str(preview_kind))
        .bind(account_name)
        .bind(hetzner_account_id)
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
            "SELECT preview_kind, account_name, hetzner_account_id, auth_json, response_json
             FROM hetzner_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("hetzner wizard preview", preview_id))?;

        let preview_kind = parse_preview_kind(row.get::<String, _>("preview_kind").as_str())?;
        let account_name: Option<String> = row.get("account_name");
        let hetzner_account_id: Option<String> = row.get("hetzner_account_id");
        let auth_json: String = row.get("auth_json");
        let response_json: String = row.get("response_json");

        let auth = deserialize_auth(&auth_json)?;
        let response: WizardPreviewResponse = serde_json::from_str(&response_json)
            .map_err(|error| AppError::BadRequest(format!("stored preview is invalid: {error}")))?;

        Ok(StoredPreview {
            preview_kind,
            account_name,
            hetzner_account_id,
            auth,
            response,
        })
    }

    pub(crate) async fn delete(&self, pool: &SqlitePool, preview_id: &str) -> AppResult<()> {
        let result = sqlx::query("DELETE FROM hetzner_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("hetzner wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM hetzner_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    hetzner_account_id: Option<&str>,
    api_token: Option<String>,
) -> AppResult<HetznerAuth> {
    let token = api_token.unwrap_or_default().trim().to_string();
    if !token.is_empty() {
        return Ok(HetznerAuth { api_token: token });
    }

    let account_id = hetzner_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Provide either hetzner_account_id or api_token".to_string())
        })?;

    let account = hetzner_account::find_by_id(pool, account_id).await?;
    let stored_token = account
        .api_token
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "Hetzner account {account_id} has no stored API token"
            ))
        })?;

    Ok(HetznerAuth {
        api_token: stored_token.to_string(),
    })
}

async fn existing_account_label(pool: &SqlitePool, account_id: &str) -> AppResult<Option<String>> {
    let account = hetzner_account::find_by_id(pool, account_id).await.ok();
    Ok(account.and_then(|value| {
        value
            .account_name
            .filter(|name| !name.trim().is_empty())
            .or(Some(value.account_email))
    }))
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    hetzner_server_id: Option<String>,
}

async fn load_existing_servers(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingServer>> {
    let rows = sqlx::query("SELECT id, hetzner_server_id FROM servers")
        .fetch_all(pool)
        .await?;

    let mut map = HashMap::new();
    for row in rows {
        let server = ExistingServer {
            id: row.get("id"),
            hetzner_server_id: row.get("hetzner_server_id"),
        };
        if let Some(server_id) = &server.hetzner_server_id {
            map.insert(server_id.clone(), server);
        }
    }
    Ok(map)
}

fn map_server_preview(
    server: &HetznerServer,
    existing_servers: &HashMap<String, ExistingServer>,
) -> ServerPreview {
    let server_id = server.id.to_string();
    let existing = existing_servers.get(&server_id);
    let server_exists = existing.is_some();
    let (os_name, os_version) = parse_image(server.image.as_ref());
    let tags = server_labels_csv(&server.labels)
        .map(|value| value.split(", ").map(str::to_string).collect())
        .unwrap_or_default();

    ServerPreview {
        hetzner_server_id: server_id,
        label: server.name.clone(),
        status: server_status::from_hetzner(&server.status),
        region: server.location.name.clone(),
        instance_type: server.server_type.name.clone(),
        ipv4: server
            .public_net
            .ipv4
            .as_ref()
            .map(|value| value.ip.clone()),
        ipv6: ipv6_address(
            server
                .public_net
                .ipv6
                .as_ref()
                .map(|value| value.ip.as_str()),
        ),
        os_name,
        os_version,
        cpu_cores: Some(server.server_type.cores),
        ram_gb: Some(memory_gb(server.server_type.memory)),
        storage_gb: Some(storage_gb(server.server_type.disk)),
        bandwidth_gb: included_traffic_gb(server.included_traffic),
        created: server.created.clone(),
        tags,
        server_exists,
        existing_server_id: existing.map(|value| value.id.clone()),
        will_create_server: !server_exists,
    }
}

fn serialize_auth(auth: &HetznerAuth) -> AppResult<String> {
    serde_json::to_string(&StoredAuthJson {
        api_token: auth.api_token.clone(),
    })
    .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<HetznerAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;

    let token = payload.api_token.trim().to_string();
    if token.is_empty() {
        return Err(AppError::BadRequest(
            "stored preview auth is incomplete".to_string(),
        ));
    }

    Ok(HetznerAuth { api_token: token })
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
            "unknown hetzner wizard preview kind: {value}"
        ))),
    }
}
