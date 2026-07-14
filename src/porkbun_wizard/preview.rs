use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use crate::error::{AppError, AppResult};

use super::client::{
    dns_host_from_name, normalize_domain_name, pb_auto_renew, pb_date_to_iso, pb_priority, pb_ttl,
    pb_whois_privacy, PbDnsRecord, PbDomain, PorkbunAuth, PorkbunClient,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DnsRecordPreview {
    pub porkbun_record_id: String,
    pub record_type: String,
    pub host: String,
    pub full_hostname: String,
    pub value: String,
    pub ttl: i64,
    pub priority: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DomainPreview {
    pub name: String,
    pub status: String,
    pub dns_fetch_error: Option<String>,
    pub fetched_dns_count: usize,
    pub fetched_dns_records: Vec<DnsRecordPreview>,
    pub domain_exists: bool,
    pub existing_domain_id: Option<String>,
    pub will_create_domain: bool,
    pub dns_to_create: Vec<DnsRecordPreview>,
    pub dns_existing_count: usize,
    #[serde(default)]
    pub purchase_date: Option<String>,
    #[serde(default)]
    pub expiry_date: Option<String>,
    #[serde(default)]
    pub auto_renew: Option<bool>,
    #[serde(default)]
    pub whois_privacy: Option<bool>,
    #[serde(default)]
    pub api_access: bool,
    /// Registry nameservers from Porkbun `getNs` (empty if fetch failed).
    #[serde(default)]
    pub nameservers: Vec<String>,
    /// True when nameservers look like Cloudflare DNS.
    #[serde(default)]
    pub uses_cloudflare_dns: bool,
    /// Existing SelfOS Cloudflare account already linked to this domain name, if any.
    #[serde(default)]
    pub existing_cloudflare_account_id: Option<String>,
    #[serde(default)]
    pub existing_cloudflare_zone_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreviewSummary {
    pub domain_count: usize,
    pub domains_to_create: usize,
    pub domains_existing: usize,
    pub dns_fetched: usize,
    pub dns_to_create: usize,
    pub dns_existing: usize,
    pub domains_with_dns_errors: usize,
    pub domains_without_api_access: usize,
    #[serde(default)]
    pub domains_cloudflare_ns: usize,
    #[serde(default)]
    pub domains_with_cloudflare_account: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WizardPreviewResponse {
    pub preview_id: String,
    pub account_name: String,
    pub domains: Vec<DomainPreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) account_name: String,
    pub(crate) auth: PorkbunAuth,
    pub(crate) response: WizardPreviewResponse,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredAuthJson {
    api_key: String,
    secret_api_key: String,
}

#[derive(Clone, Default)]
pub struct PreviewStore;

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    porkbun_account_id: Option<&str>,
    api_key: Option<String>,
    secret_api_key: Option<String>,
) -> AppResult<PorkbunAuth> {
    let key = api_key.unwrap_or_default().trim().to_string();
    let secret = secret_api_key.unwrap_or_default().trim().to_string();
    if !key.is_empty() && !secret.is_empty() {
        return Ok(PorkbunAuth {
            api_key: key,
            secret_api_key: secret,
        });
    }

    let account_id = porkbun_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("Provide api_key and secret_api_key".to_string()))?;

    let account = crate::entities::porkbun_account::find_by_id(pool, account_id).await?;
    let api_key = account
        .api_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "Porkbun account {account_id} has no stored API key"
            ))
        })?;
    let secret_api_key = account
        .secret_api_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "Porkbun account {account_id} has no stored secret API key"
            ))
        })?;

    Ok(PorkbunAuth {
        api_key: api_key.to_string(),
        secret_api_key: secret_api_key.to_string(),
    })
}

pub(crate) async fn fetch_porkbun_domains(
    pool: &SqlitePool,
    auth: PorkbunAuth,
) -> AppResult<WizardPreviewResponse> {
    let client = PorkbunClient::new(auth);
    client.ping().await?;

    let remote_domains = client.list_all_domains().await?;
    let existing_domains = load_existing_domains(pool).await?;
    let existing_dns = load_existing_dns(pool).await?;

    let mut domains = Vec::with_capacity(remote_domains.len());
    let mut summary = PreviewSummary {
        domain_count: remote_domains.len(),
        domains_to_create: 0,
        domains_existing: 0,
        dns_fetched: 0,
        dns_to_create: 0,
        dns_existing: 0,
        domains_with_dns_errors: 0,
        domains_without_api_access: 0,
        domains_cloudflare_ns: 0,
        domains_with_cloudflare_account: 0,
    };

    for remote in remote_domains {
        let preview = build_domain_preview(
            &client,
            &remote,
            &existing_domains,
            &existing_dns,
            &mut summary,
        )
        .await;
        domains.push(preview);
    }

    Ok(WizardPreviewResponse {
        preview_id: String::new(),
        account_name: String::new(),
        domains,
        summary,
    })
}

async fn build_domain_preview(
    client: &PorkbunClient,
    remote: &PbDomain,
    existing_domains: &HashMap<String, ExistingDomain>,
    existing_dns: &HashMap<String, Vec<DnsRecordPreview>>,
    summary: &mut PreviewSummary,
) -> DomainPreview {
    let name = remote.domain.trim().to_string();
    let normalized = normalize_domain_name(&name);
    let existing_domain = existing_domains
        .get(&name)
        .or_else(|| existing_domains.get(&normalized));
    let domain_exists = existing_domain.is_some();
    let will_create_domain = !domain_exists;

    if domain_exists {
        summary.domains_existing += 1;
    } else {
        summary.domains_to_create += 1;
    }

    let api_access = remote.api_access.unwrap_or(1) != 0;
    if !api_access {
        summary.domains_without_api_access += 1;
    }

    let (dns_fetch_error, fetched_records) = if api_access {
        match client.retrieve_dns_records(&name).await {
            Ok(records) => (None, records),
            Err(error) => {
                summary.domains_with_dns_errors += 1;
                (Some(error.to_string()), Vec::<PbDnsRecord>::new())
            }
        }
    } else {
        (
            Some("Domain is not opted in to Porkbun API access".to_string()),
            Vec::new(),
        )
    };

    // Registry NS: works for domains whose DNS is parked off Porkbun (e.g. Cloudflare).
    let nameservers: Vec<String> = client
        .get_nameservers(&name)
        .await
        .unwrap_or_default();
    let mut uses_cloudflare_dns =
        PorkbunClient::nameservers_look_like_cloudflare(&nameservers);

    let existing_cloudflare_account_id = existing_domain
        .and_then(|domain| domain.cloudflare_account_id.clone());
    let existing_cloudflare_zone_id = existing_domain
        .and_then(|domain| domain.cloudflare_zone_id.clone());
    if existing_cloudflare_account_id.is_some() {
        // Already CF-linked in SelfOS — treat as CF DNS even if getNs failed.
        uses_cloudflare_dns = true;
        summary.domains_with_cloudflare_account += 1;
    }
    if uses_cloudflare_dns {
        summary.domains_cloudflare_ns += 1;
    }

    let fetched_previews: Vec<DnsRecordPreview> = fetched_records
        .iter()
        .map(|record| map_dns_record(record, &name))
        .collect();
    summary.dns_fetched += fetched_previews.len();

    let domain_id = existing_domain.map(|domain| domain.id.clone());
    let domain_dns_key = domain_id.clone().unwrap_or_else(|| normalized.clone());
    let existing_for_domain = existing_dns.get(&domain_dns_key);

    let mut dns_to_create = Vec::new();
    let mut dns_existing_count = 0_usize;

    for preview in &fetched_previews {
        if record_exists(existing_for_domain, preview) {
            dns_existing_count += 1;
        } else {
            dns_to_create.push(preview.clone());
        }
    }

    summary.dns_to_create += dns_to_create.len();
    summary.dns_existing += dns_existing_count;

    DomainPreview {
        name,
        status: remote.status.clone(),
        dns_fetch_error,
        fetched_dns_count: fetched_previews.len(),
        fetched_dns_records: fetched_previews,
        domain_exists,
        existing_domain_id: domain_id,
        will_create_domain,
        dns_to_create,
        dns_existing_count,
        purchase_date: remote.create_date.as_deref().and_then(pb_date_to_iso),
        expiry_date: remote.expire_date.as_deref().and_then(pb_date_to_iso),
        auto_renew: pb_auto_renew(remote.auto_renew),
        whois_privacy: pb_whois_privacy(remote.whois_privacy),
        api_access,
        nameservers,
        uses_cloudflare_dns,
        existing_cloudflare_account_id,
        existing_cloudflare_zone_id,
    }
}

impl PreviewStore {
    pub async fn build_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        auth: PorkbunAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();
        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        let mut response = fetch_porkbun_domains(pool, auth.clone()).await?;
        let preview_id = Uuid::new_v4().to_string();
        response.preview_id = preview_id.clone();
        response.account_name = account_name.clone();

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO porkbun_wizard_previews (id, account_name, auth_json, response_json)
             VALUES (?, ?, ?, ?)",
        )
        .bind(&preview_id)
        .bind(&account_name)
        .bind(&auth_json)
        .bind(&response_json)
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
            "SELECT account_name, auth_json, response_json
             FROM porkbun_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("porkbun wizard preview", preview_id))?;

        let account_name: String = row.get("account_name");
        let auth_json: String = row.get("auth_json");
        let response_json: String = row.get("response_json");

        let auth = deserialize_auth(&auth_json)?;
        let response: WizardPreviewResponse = serde_json::from_str(&response_json)
            .map_err(|error| AppError::BadRequest(format!("stored preview is invalid: {error}")))?;

        Ok(StoredPreview {
            account_name,
            auth,
            response,
        })
    }

    pub(crate) async fn delete(&self, pool: &SqlitePool, preview_id: &str) -> AppResult<()> {
        let result = sqlx::query("DELETE FROM porkbun_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("porkbun wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM porkbun_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

fn serialize_auth(auth: &PorkbunAuth) -> AppResult<String> {
    serde_json::to_string(&StoredAuthJson {
        api_key: auth.api_key.clone(),
        secret_api_key: auth.secret_api_key.clone(),
    })
    .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<PorkbunAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;

    let api_key = payload.api_key.trim().to_string();
    let secret_api_key = payload.secret_api_key.trim().to_string();
    if api_key.is_empty() || secret_api_key.is_empty() {
        return Err(AppError::BadRequest(
            "stored preview auth is incomplete".to_string(),
        ));
    }

    Ok(PorkbunAuth {
        api_key,
        secret_api_key,
    })
}

#[derive(Debug, Clone)]
struct ExistingDomain {
    id: String,
    name: String,
    cloudflare_account_id: Option<String>,
    cloudflare_zone_id: Option<String>,
}

async fn load_existing_domains(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingDomain>> {
    let rows = sqlx::query(
        "SELECT id, name, cloudflare_account_id, cloudflare_zone_id FROM domains",
    )
    .fetch_all(pool)
    .await?;

    let mut map = HashMap::new();
    for row in rows {
        let domain = ExistingDomain {
            id: row.get("id"),
            name: row.get("name"),
            cloudflare_account_id: row
                .get::<Option<String>, _>("cloudflare_account_id")
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty()),
            cloudflare_zone_id: row
                .get::<Option<String>, _>("cloudflare_zone_id")
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty()),
        };
        map.insert(domain.name.clone(), domain.clone());
        map.insert(normalize_domain_name(&domain.name), domain);
    }
    Ok(map)
}

async fn load_existing_dns(pool: &SqlitePool) -> AppResult<HashMap<String, Vec<DnsRecordPreview>>> {
    let rows = sqlx::query(
        "SELECT domain_id, record_type, host, full_hostname, value, ttl, priority FROM dns_records",
    )
    .fetch_all(pool)
    .await?;

    let mut map: HashMap<String, Vec<DnsRecordPreview>> = HashMap::new();
    for row in rows {
        let domain_id: String = row.get("domain_id");
        let preview = DnsRecordPreview {
            porkbun_record_id: String::new(),
            record_type: row.get("record_type"),
            host: row.get("host"),
            full_hostname: row
                .get::<Option<String>, _>("full_hostname")
                .unwrap_or_default(),
            value: row.get("value"),
            ttl: row.get("ttl"),
            priority: row.get("priority"),
        };
        map.entry(domain_id).or_default().push(preview);
    }
    Ok(map)
}

fn map_dns_record(record: &PbDnsRecord, domain_name: &str) -> DnsRecordPreview {
    DnsRecordPreview {
        porkbun_record_id: record.id.clone(),
        record_type: record.record_type.clone(),
        host: dns_host_from_name(&record.name, domain_name),
        full_hostname: record.name.clone(),
        value: record.content.clone(),
        ttl: pb_ttl(&record.ttl),
        priority: pb_priority(record.prio.as_deref()),
    }
}

fn record_exists(existing: Option<&Vec<DnsRecordPreview>>, candidate: &DnsRecordPreview) -> bool {
    let Some(records) = existing else {
        return false;
    };

    records.iter().any(|record| {
        record.record_type == candidate.record_type
            && record.host == candidate.host
            && record.value == candidate.value
            && record.full_hostname == candidate.full_hostname
    })
}
