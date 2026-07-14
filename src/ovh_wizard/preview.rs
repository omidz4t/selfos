use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::entities::ovh_account;
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::{
    ipv6_address, normalize_ovh_expiration, ovh_server_id, OvhAuth, OvhClient, OvhServer,
    OvhServerKind,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PreviewKind {
    Account,
    Servers,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerPreview {
    pub ovh_server_id: String,
    pub service_name: String,
    pub kind: OvhServerKind,
    pub label: String,
    pub status: String,
    pub region: Option<String>,
    pub server_type: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub os_name: Option<String>,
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
    pub ovh_account_id: Option<String>,
    pub ovh_account_label: Option<String>,
    pub ovh_nichandle: Option<String>,
    pub ovh_email: Option<String>,
    pub ovh_endpoint: Option<String>,
    pub consumer_key_expires_at: Option<String>,
    pub servers: Vec<ServerPreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) preview_kind: PreviewKind,
    pub(crate) account_name: Option<String>,
    pub(crate) ovh_account_id: Option<String>,
    pub(crate) auth: OvhAuth,
    pub(crate) response: WizardPreviewResponse,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredAuthJson {
    application_key: String,
    application_secret: String,
    consumer_key: String,
    endpoint: String,
}

#[derive(Clone, Default)]
pub struct PreviewStore;

impl PreviewStore {
    pub async fn build_account_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        auth: OvhAuth,
        consumer_key_expires_at: Option<String>,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();
        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        self.build_preview(
            pool,
            PreviewKind::Account,
            Some(account_name),
            None,
            auth,
            consumer_key_expires_at,
        )
        .await
    }

    pub async fn build_servers_preview(
        &self,
        pool: &SqlitePool,
        ovh_account_id: Option<String>,
        inline_auth: Option<OvhAuth>,
        consumer_key_expires_at: Option<String>,
    ) -> AppResult<WizardPreviewResponse> {
        let auth = resolve_auth(pool, ovh_account_id.as_deref(), inline_auth).await?;
        self.build_preview(
            pool,
            PreviewKind::Servers,
            None,
            ovh_account_id,
            auth,
            consumer_key_expires_at,
        )
        .await
    }

    async fn build_preview(
        &self,
        pool: &SqlitePool,
        preview_kind: PreviewKind,
        account_name: Option<String>,
        ovh_account_id: Option<String>,
        auth: OvhAuth,
        manual_consumer_key_expires_at: Option<String>,
    ) -> AppResult<WizardPreviewResponse> {
        let client = OvhClient::new(auth.clone())?;
        let profile = client.me().await?;
        let consumer_key_expires_at = manual_consumer_key_expires_at
            .as_deref()
            .and_then(|value| normalize_ovh_expiration(Some(value)))
            .or(client.fetch_consumer_key_expiration().await);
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

        let ovh_account_label = if let Some(account_id) = ovh_account_id.as_deref() {
            existing_account_label(pool, account_id)
                .await
                .ok()
                .flatten()
        } else {
            None
        };

        let preview_id = Uuid::new_v4().to_string();
        let response = WizardPreviewResponse {
            preview_id: preview_id.clone(),
            preview_kind,
            account_name: account_name.clone(),
            ovh_account_id: ovh_account_id.clone(),
            ovh_account_label,
            ovh_nichandle: Some(profile.nichandle.clone()),
            ovh_email: Some(profile.email.clone()),
            ovh_endpoint: Some(auth.normalized_endpoint()),
            consumer_key_expires_at,
            servers: server_previews,
            summary,
        };

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO ovh_wizard_previews
             (id, preview_kind, account_name, ovh_account_id, auth_json, response_json)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&preview_id)
        .bind(preview_kind_to_str(preview_kind))
        .bind(account_name)
        .bind(ovh_account_id)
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
            "SELECT preview_kind, account_name, ovh_account_id, auth_json, response_json
             FROM ovh_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("ovh wizard preview", preview_id))?;

        let preview_kind = parse_preview_kind(row.get::<String, _>("preview_kind").as_str())?;
        let account_name: Option<String> = row.get("account_name");
        let ovh_account_id: Option<String> = row.get("ovh_account_id");
        let auth_json: String = row.get("auth_json");
        let response_json: String = row.get("response_json");

        let auth = deserialize_auth(&auth_json)?;
        let response: WizardPreviewResponse = serde_json::from_str(&response_json)
            .map_err(|error| AppError::BadRequest(format!("stored preview is invalid: {error}")))?;

        Ok(StoredPreview {
            preview_kind,
            account_name,
            ovh_account_id,
            auth,
            response,
        })
    }

    pub(crate) async fn delete(&self, pool: &SqlitePool, preview_id: &str) -> AppResult<()> {
        let result = sqlx::query("DELETE FROM ovh_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("ovh wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM ovh_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    ovh_account_id: Option<&str>,
    inline_auth: Option<OvhAuth>,
) -> AppResult<OvhAuth> {
    if let Some(auth) = inline_auth {
        return validate_auth(&auth);
    }

    let account_id = ovh_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Provide either ovh_account_id or API credentials".to_string())
        })?;

    let account = ovh_account::find_by_id(pool, account_id).await?;
    auth_from_account(&account)
}

pub fn auth_from_account(account: &crate::entities::ovh_account::OvhAccount) -> AppResult<OvhAuth> {
    let application_key = account
        .application_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("OVH account is missing application_key".to_string())
        })?;
    let application_secret = account
        .application_secret
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("OVH account is missing application_secret".to_string())
        })?;
    let consumer_key = account
        .consumer_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("OVH account is missing consumer_key".to_string()))?;

    validate_auth(&OvhAuth {
        application_key: application_key.to_string(),
        application_secret: application_secret.to_string(),
        consumer_key: consumer_key.to_string(),
        endpoint: account.endpoint.clone(),
    })
}

pub(crate) fn validate_auth(auth: &OvhAuth) -> AppResult<OvhAuth> {
    let application_key = auth.application_key.trim().to_string();
    let application_secret = auth.application_secret.trim().to_string();
    let consumer_key = auth.consumer_key.trim().to_string();

    if application_key.is_empty() || application_secret.is_empty() || consumer_key.is_empty() {
        return Err(AppError::BadRequest(
            "application_key, application_secret, and consumer_key are required".to_string(),
        ));
    }

    Ok(OvhAuth {
        application_key,
        application_secret,
        consumer_key,
        endpoint: auth.normalized_endpoint(),
    })
}

async fn existing_account_label(pool: &SqlitePool, account_id: &str) -> AppResult<Option<String>> {
    let account = ovh_account::find_by_id(pool, account_id).await.ok();
    Ok(account.map(|value| value.account_email))
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    ovh_server_id: Option<String>,
}

async fn load_existing_servers(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingServer>> {
    let rows = sqlx::query("SELECT id, ovh_server_id FROM servers")
        .fetch_all(pool)
        .await?;

    let mut map = HashMap::new();
    for row in rows {
        let server = ExistingServer {
            id: row.get("id"),
            ovh_server_id: row.get("ovh_server_id"),
        };
        if let Some(remote_id) = &server.ovh_server_id {
            map.insert(remote_id.clone(), server);
        }
    }
    Ok(map)
}

fn map_server_preview(
    server: &OvhServer,
    existing_servers: &HashMap<String, ExistingServer>,
) -> ServerPreview {
    let remote_id = ovh_server_id(server.kind, &server.service_name);
    let existing = existing_servers.get(&remote_id);
    let server_exists = existing.is_some();

    ServerPreview {
        ovh_server_id: remote_id,
        service_name: server.service_name.clone(),
        kind: server.kind,
        label: server.display_name.clone(),
        status: server_status::from_ovh(&server.state),
        region: server.region.clone(),
        server_type: server.server_type.clone(),
        ipv4: server.ipv4.clone(),
        ipv6: ipv6_address(server.ipv6.as_deref()),
        os_name: server.os_name.clone(),
        cpu_cores: server.cpu_cores,
        ram_gb: server.ram_gb,
        server_exists,
        existing_server_id: existing.map(|value| value.id.clone()),
        will_create_server: !server_exists,
    }
}

fn serialize_auth(auth: &OvhAuth) -> AppResult<String> {
    serde_json::to_string(&StoredAuthJson {
        application_key: auth.application_key.clone(),
        application_secret: auth.application_secret.clone(),
        consumer_key: auth.consumer_key.clone(),
        endpoint: auth.normalized_endpoint(),
    })
    .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<OvhAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;
    validate_auth(&OvhAuth {
        application_key: payload.application_key,
        application_secret: payload.application_secret,
        consumer_key: payload.consumer_key,
        endpoint: payload.endpoint,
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
            "unknown ovh wizard preview kind: {value}"
        ))),
    }
}
