use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::entities::linode_account;
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::{
    ipv6_address, parse_image, region_country_code, LinodeAuth, LinodeClient, LinodeInstance,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PreviewKind {
    Account,
    Servers,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstancePreview {
    pub linode_instance_id: String,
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
    pub linode_account_id: Option<String>,
    pub linode_account_label: Option<String>,
    pub linode_user_id: Option<String>,
    pub linode_username: Option<String>,
    pub linode_email: Option<String>,
    pub instances: Vec<InstancePreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) preview_kind: PreviewKind,
    pub(crate) account_name: Option<String>,
    pub(crate) linode_account_id: Option<String>,
    pub(crate) auth: LinodeAuth,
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
        auth: LinodeAuth,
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
        linode_account_id: Option<String>,
        api_token: Option<String>,
    ) -> AppResult<WizardPreviewResponse> {
        let auth = resolve_auth(pool, linode_account_id.as_deref(), api_token).await?;
        self.build_preview(pool, PreviewKind::Servers, None, linode_account_id, auth)
            .await
    }

    async fn build_preview(
        &self,
        pool: &SqlitePool,
        preview_kind: PreviewKind,
        account_name: Option<String>,
        linode_account_id: Option<String>,
        auth: LinodeAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let client = LinodeClient::new(auth.clone());
        let profile = client.profile().await?;
        let instances = client.list_all_instances().await?;
        let existing_servers = load_existing_servers(pool).await?;

        let mut instance_previews = Vec::with_capacity(instances.len());
        let invoice_count = client
            .list_all_invoices()
            .await
            .map(|invoices| invoices.len())
            .unwrap_or(0);

        let mut summary = PreviewSummary {
            instance_count: instances.len(),
            servers_to_create: 0,
            servers_existing: 0,
            invoice_count,
        };

        for instance in instances {
            let preview = map_instance_preview(&instance, &existing_servers);
            if preview.server_exists {
                summary.servers_existing += 1;
            } else if preview.will_create_server {
                summary.servers_to_create += 1;
            }
            instance_previews.push(preview);
        }

        let linode_account_label = if let Some(account_id) = linode_account_id.as_deref() {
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
            linode_account_id: linode_account_id.clone(),
            linode_account_label,
            linode_user_id: Some(profile.uid.to_string()),
            linode_username: Some(profile.username.clone()),
            linode_email: Some(profile.email.clone()),
            instances: instance_previews,
            summary,
        };

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO linode_wizard_previews
             (id, preview_kind, account_name, linode_account_id, auth_json, response_json)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&preview_id)
        .bind(preview_kind_to_str(preview_kind))
        .bind(account_name)
        .bind(linode_account_id)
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
            "SELECT preview_kind, account_name, linode_account_id, auth_json, response_json
             FROM linode_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("linode wizard preview", preview_id))?;

        let preview_kind = parse_preview_kind(row.get::<String, _>("preview_kind").as_str())?;
        let account_name: Option<String> = row.get("account_name");
        let linode_account_id: Option<String> = row.get("linode_account_id");
        let auth_json: String = row.get("auth_json");
        let response_json: String = row.get("response_json");

        let auth = deserialize_auth(&auth_json)?;
        let response: WizardPreviewResponse = serde_json::from_str(&response_json)
            .map_err(|error| AppError::BadRequest(format!("stored preview is invalid: {error}")))?;

        Ok(StoredPreview {
            preview_kind,
            account_name,
            linode_account_id,
            auth,
            response,
        })
    }

    pub(crate) async fn delete(&self, pool: &SqlitePool, preview_id: &str) -> AppResult<()> {
        let result = sqlx::query("DELETE FROM linode_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("linode wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM linode_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    linode_account_id: Option<&str>,
    api_token: Option<String>,
) -> AppResult<LinodeAuth> {
    let token = api_token.unwrap_or_default().trim().to_string();
    if !token.is_empty() {
        return Ok(LinodeAuth { api_token: token });
    }

    let account_id = linode_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Provide either linode_account_id or api_token".to_string())
        })?;

    let account = linode_account::find_by_id(pool, account_id).await?;
    let stored_token = account
        .api_token
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "Linode account {account_id} has no stored API token"
            ))
        })?;

    Ok(LinodeAuth {
        api_token: stored_token.to_string(),
    })
}

async fn existing_account_label(pool: &SqlitePool, account_id: &str) -> AppResult<Option<String>> {
    let account = linode_account::find_by_id(pool, account_id).await.ok();
    Ok(account.map(|value| value.account_email))
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    linode_instance_id: Option<String>,
}

async fn load_existing_servers(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingServer>> {
    let rows = sqlx::query("SELECT id, linode_instance_id FROM servers")
        .fetch_all(pool)
        .await?;

    let mut map = HashMap::new();
    for row in rows {
        let server = ExistingServer {
            id: row.get("id"),
            linode_instance_id: row.get("linode_instance_id"),
        };
        if let Some(instance_id) = &server.linode_instance_id {
            map.insert(instance_id.clone(), server);
        }
    }
    Ok(map)
}

fn map_instance_preview(
    instance: &LinodeInstance,
    existing_servers: &HashMap<String, ExistingServer>,
) -> InstancePreview {
    let instance_id = instance.id.to_string();
    let existing = existing_servers.get(&instance_id);
    let server_exists = existing.is_some();
    let (os_name, os_version) = parse_image(instance.image.as_deref());

    InstancePreview {
        linode_instance_id: instance_id,
        label: instance.label.clone(),
        status: server_status::from_linode(&instance.status),
        region: instance.region.clone(),
        instance_type: instance.instance_type.clone(),
        ipv4: instance.ipv4.first().cloned(),
        ipv6: ipv6_address(instance.ipv6.as_deref()),
        os_name,
        os_version,
        cpu_cores: Some(instance.specs.vcpus),
        ram_gb: Some((instance.specs.memory + 1023) / 1024),
        storage_gb: Some((instance.specs.disk + 1023) / 1024),
        bandwidth_gb: Some(instance.specs.transfer),
        created: instance.created.clone(),
        tags: instance.tags.clone(),
        server_exists,
        existing_server_id: existing.map(|server| server.id.clone()),
        will_create_server: !server_exists,
    }
}

fn serialize_auth(auth: &LinodeAuth) -> AppResult<String> {
    serde_json::to_string(&StoredAuthJson {
        api_token: auth.api_token.clone(),
    })
    .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<LinodeAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;

    let token = payload.api_token.trim().to_string();
    if token.is_empty() {
        return Err(AppError::BadRequest(
            "stored preview auth is incomplete".to_string(),
        ));
    }

    Ok(LinodeAuth { api_token: token })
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
            "unknown linode wizard preview kind: {value}"
        ))),
    }
}

pub fn server_tags_csv(tags: &[String]) -> Option<String> {
    if tags.is_empty() {
        None
    } else {
        Some(tags.join(", "))
    }
}

pub fn server_region_country(region: &str) -> Option<String> {
    region_country_code(region)
}
