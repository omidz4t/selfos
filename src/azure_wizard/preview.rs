use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::entities::azure_account;
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::{normalize_vm_id, AzureAuth, AzureAuthKind, AzureClient, AzureVm};
use super::identity::normalize_auth;
use super::oauth::OAuthSession;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PreviewKind {
    Account,
    Servers,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ServerPreview {
    pub azure_vm_id: String,
    pub vm_name: String,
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
    pub azure_account_id: Option<String>,
    pub azure_account_label: Option<String>,
    pub azure_subscription_id: Option<String>,
    pub azure_subscription_name: Option<String>,
    pub azure_tenant_id: Option<String>,
    pub servers: Vec<ServerPreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) preview_kind: PreviewKind,
    pub(crate) account_name: Option<String>,
    pub(crate) azure_account_id: Option<String>,
    pub(crate) auth: AzureAuth,
    pub(crate) response: WizardPreviewResponse,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredAuthJson {
    #[serde(default = "default_auth_kind")]
    auth_kind: String,
    tenant_id: String,
    client_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    client_secret: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    refresh_token: Option<String>,
    subscription_id: String,
}

#[derive(Clone, Default)]
pub struct PreviewStore;

impl PreviewStore {
    pub async fn build_account_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        auth: AzureAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();
        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        self.build_preview(pool, PreviewKind::Account, Some(account_name), None, auth)
            .await
    }

    pub async fn build_oauth_account_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        subscription_id: String,
        session: OAuthSession,
        oauth_client_secret: Option<String>,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();
        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        let subscription_id = subscription_id.trim().to_string();
        if subscription_id.is_empty() {
            return Err(AppError::BadRequest(
                "subscription_id is required".to_string(),
            ));
        }

        let auth = normalize_auth(AzureAuth::user_oauth(
            session.tenant_id,
            session.client_id,
            oauth_client_secret,
            session.refresh_token,
            subscription_id,
        ))?;

        self.build_preview(pool, PreviewKind::Account, Some(account_name), None, auth)
            .await
    }

    pub async fn build_servers_preview(
        &self,
        pool: &SqlitePool,
        azure_account_id: Option<String>,
        inline_auth: Option<AzureAuth>,
    ) -> AppResult<WizardPreviewResponse> {
        let auth = resolve_auth(pool, azure_account_id.as_deref(), inline_auth).await?;
        self.build_preview(pool, PreviewKind::Servers, None, azure_account_id, auth)
            .await
    }

    async fn build_preview(
        &self,
        pool: &SqlitePool,
        preview_kind: PreviewKind,
        account_name: Option<String>,
        azure_account_id: Option<String>,
        auth: AzureAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let client = AzureClient::new(auth.clone())?;
        let subscription = client.subscription().await?;
        let vms = client.list_all_vms().await?;
        let existing_servers = load_existing_servers(pool).await?;

        let mut server_previews = Vec::with_capacity(vms.len());
        let mut summary = PreviewSummary {
            server_count: vms.len(),
            servers_to_create: 0,
            servers_existing: 0,
        };

        for vm in vms {
            let preview = map_server_preview(&vm, &existing_servers);
            if preview.server_exists {
                summary.servers_existing += 1;
            } else if preview.will_create_server {
                summary.servers_to_create += 1;
            }
            server_previews.push(preview);
        }

        let azure_account_label = if let Some(account_id) = azure_account_id.as_deref() {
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
            azure_account_id: azure_account_id.clone(),
            azure_account_label,
            azure_subscription_id: Some(subscription.subscription_id.clone()),
            azure_subscription_name: Some(subscription.display_name.clone()),
            azure_tenant_id: Some(auth.tenant_id.clone()),
            servers: server_previews,
            summary,
        };

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO azure_wizard_previews
             (id, preview_kind, account_name, azure_account_id, auth_json, response_json)
             VALUES (?, ?, ?, ?, ?, ?)",
        )
        .bind(&preview_id)
        .bind(preview_kind_to_str(preview_kind))
        .bind(account_name)
        .bind(azure_account_id)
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
            "SELECT preview_kind, account_name, azure_account_id, auth_json, response_json
             FROM azure_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("azure wizard preview", preview_id))?;

        let preview_kind = parse_preview_kind(row.get::<String, _>("preview_kind").as_str())?;
        let account_name: Option<String> = row.get("account_name");
        let azure_account_id: Option<String> = row.get("azure_account_id");
        let auth_json: String = row.get("auth_json");
        let response_json: String = row.get("response_json");

        let auth = deserialize_auth(&auth_json)?;
        let response: WizardPreviewResponse = serde_json::from_str(&response_json)
            .map_err(|error| AppError::BadRequest(format!("stored preview is invalid: {error}")))?;

        Ok(StoredPreview {
            preview_kind,
            account_name,
            azure_account_id,
            auth,
            response,
        })
    }

    pub(crate) async fn delete(&self, pool: &SqlitePool, preview_id: &str) -> AppResult<()> {
        let result = sqlx::query("DELETE FROM azure_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("azure wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM azure_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    azure_account_id: Option<&str>,
    inline_auth: Option<AzureAuth>,
) -> AppResult<AzureAuth> {
    if let Some(auth) = inline_auth {
        return validate_auth(&auth);
    }

    let account_id = azure_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(
                "Provide either azure_account_id or service principal credentials".to_string(),
            )
        })?;

    let account = azure_account::find_by_id(pool, account_id).await?;
    auth_from_account(&account)
}

pub fn auth_from_account(
    account: &crate::entities::azure_account::AzureAccount,
) -> AppResult<AzureAuth> {
    let tenant_id = account
        .tenant_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("Azure account is missing tenant_id".to_string()))?;
    let client_id = account
        .client_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("Azure account is missing client_id".to_string()))?;
    let subscription_id = account
        .subscription_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Azure account is missing subscription_id".to_string())
        })?;

    let auth_kind = AzureAuthKind::parse(account.auth_kind.as_str())?;
    let client_secret = account
        .client_secret
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let refresh_token = account
        .refresh_token
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);

    normalize_auth(AzureAuth {
        tenant_id: tenant_id.to_string(),
        client_id: client_id.to_string(),
        client_secret,
        refresh_token,
        subscription_id: subscription_id.to_string(),
        auth_kind,
    })
}

pub(crate) fn validate_auth(auth: &AzureAuth) -> AppResult<AzureAuth> {
    normalize_auth(auth.clone())
}

async fn existing_account_label(pool: &SqlitePool, account_id: &str) -> AppResult<Option<String>> {
    let account = azure_account::find_by_id(pool, account_id).await.ok();
    Ok(account.map(|value| value.account_email))
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    azure_vm_id: Option<String>,
}

async fn load_existing_servers(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingServer>> {
    let rows = sqlx::query("SELECT id, azure_vm_id FROM servers")
        .fetch_all(pool)
        .await?;

    let mut map = HashMap::new();
    for row in rows {
        let server = ExistingServer {
            id: row.get("id"),
            azure_vm_id: row.get("azure_vm_id"),
        };
        if let Some(remote_id) = &server.azure_vm_id {
            map.insert(remote_id.clone(), server);
        }
    }
    Ok(map)
}

fn map_server_preview(
    vm: &AzureVm,
    existing_servers: &HashMap<String, ExistingServer>,
) -> ServerPreview {
    let remote_id = normalize_vm_id(&vm.vm_id);
    let existing = existing_servers.get(&remote_id);
    let server_exists = existing.is_some();

    ServerPreview {
        azure_vm_id: remote_id,
        vm_name: vm.name.clone(),
        label: vm.name.clone(),
        status: server_status::from_azure(&vm.power_state),
        region: Some(vm.location.clone()),
        server_type: vm.vm_size.clone(),
        ipv4: vm.ipv4.clone(),
        ipv6: vm.ipv6.clone(),
        os_name: vm.os_name.clone(),
        cpu_cores: vm.cpu_cores,
        ram_gb: vm.ram_gb,
        server_exists,
        existing_server_id: existing.map(|value| value.id.clone()),
        will_create_server: !server_exists,
    }
}

fn serialize_auth(auth: &AzureAuth) -> AppResult<String> {
    serde_json::to_string(&StoredAuthJson {
        auth_kind: auth.auth_kind.as_str().to_string(),
        tenant_id: auth.tenant_id.clone(),
        client_id: auth.client_id.clone(),
        client_secret: auth.client_secret.clone(),
        refresh_token: auth.refresh_token.clone(),
        subscription_id: auth.subscription_id.clone(),
    })
    .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<AzureAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;
    validate_auth(&AzureAuth {
        tenant_id: payload.tenant_id,
        client_id: payload.client_id,
        client_secret: payload.client_secret,
        refresh_token: payload.refresh_token,
        subscription_id: payload.subscription_id,
        auth_kind: AzureAuthKind::parse(payload.auth_kind.as_str())?,
    })
}

fn default_auth_kind() -> String {
    AzureAuthKind::ServicePrincipal.as_str().to_string()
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
            "unknown azure wizard preview kind: {value}"
        ))),
    }
}
