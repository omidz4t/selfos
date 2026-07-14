use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use sqlx::{Row, SqlitePool};

use super::client::{
    dns_host_from_name, is_owned_registrar_domain, iso_timestamp_to_date, normalize_domain_name,
    registrar_domain_name, CfDnsRecord, CfRegistrarDomain, CloudflareAuth, CloudflareClient,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DnsRecordPreview {
    pub cloudflare_record_id: String,
    pub record_type: String,
    pub host: String,
    pub full_hostname: String,
    pub value: String,
    pub ttl: i64,
    pub priority: Option<i64>,
    pub proxied: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ZonePreview {
    pub zone_id: String,
    pub name: String,
    pub status: String,
    #[serde(default = "default_zone_source")]
    pub source: String,
    pub dns_fetch_error: Option<String>,
    pub fetched_dns_count: usize,
    pub fetched_dns_records: Vec<DnsRecordPreview>,
    pub domain_exists: bool,
    pub existing_domain_id: Option<String>,
    pub will_create_domain: bool,
    pub dns_to_create: Vec<DnsRecordPreview>,
    pub dns_existing_count: usize,
    #[serde(default)]
    pub registrar_purchase_date: Option<String>,
    #[serde(default)]
    pub registrar_expiry_date: Option<String>,
    #[serde(default)]
    pub registrar_auto_renew: Option<bool>,
}

fn default_zone_source() -> String {
    "zone".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreviewSummary {
    pub zone_count: usize,
    pub registrar_domain_count: usize,
    pub registrar_only_count: usize,
    pub domains_to_create: usize,
    pub domains_existing: usize,
    pub dns_fetched: usize,
    pub dns_to_create: usize,
    pub dns_existing: usize,
    pub zones_with_dns_errors: usize,
    pub registrar_fetch_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WizardPreviewResponse {
    pub preview_id: String,
    pub account_name: String,
    pub cloudflare_account_id: Option<String>,
    pub cloudflare_account_label: Option<String>,
    pub dns_auth_hint: Option<String>,
    pub registrar_auth_hint: Option<String>,
    pub zones: Vec<ZonePreview>,
    pub summary: PreviewSummary,
}

#[derive(Debug, Clone)]
pub(crate) struct StoredPreview {
    pub(crate) account_name: String,
    pub(crate) auth: CloudflareAuth,
    pub(crate) response: WizardPreviewResponse,
}

#[derive(Debug, Serialize, Deserialize)]
struct StoredAuthJson {
    #[serde(skip_serializing_if = "Option::is_none")]
    api_token: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    cloudflare_email: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    global_api_key: Option<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct FetchedCloudflareData {
    pub zones: Vec<ZonePreview>,
    pub summary: PreviewSummary,
    pub cloudflare_account_id: Option<String>,
    pub cloudflare_account_label: Option<String>,
    pub dns_auth_hint: Option<String>,
    pub registrar_auth_hint: Option<String>,
}

pub(crate) async fn resolve_auth(
    pool: &SqlitePool,
    cloudflare_account_id: Option<&str>,
    api_token: Option<String>,
    cloudflare_email: Option<String>,
    global_api_key: Option<String>,
) -> AppResult<CloudflareAuth> {
    let token = api_token.unwrap_or_default().trim().to_string();
    if !token.is_empty() {
        return Ok(CloudflareAuth::ApiToken(token));
    }

    let email = cloudflare_email.unwrap_or_default().trim().to_string();
    let global_key = global_api_key.unwrap_or_default().trim().to_string();
    if !email.is_empty() && !global_key.is_empty() {
        return Ok(CloudflareAuth::GlobalApiKey {
            email,
            key: global_key,
        });
    }

    let account_id = cloudflare_account_id
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(
                "Provide either api_token or cloudflare_email + global_api_key".to_string(),
            )
        })?;

    let account = crate::entities::cloudflare_account::find_by_id(pool, account_id).await?;
    if let Some(token) = account
        .api_token
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        return Ok(CloudflareAuth::ApiToken(token.to_string()));
    }

    let email = account.account_email.trim().to_string();
    let key = account
        .api_key
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "Cloudflare account {account_id} has no stored API credentials"
            ))
        })?;

    Ok(CloudflareAuth::GlobalApiKey {
        email,
        key: key.to_string(),
    })
}

pub(crate) async fn fetch_cloudflare_zones(
    pool: &SqlitePool,
    auth: CloudflareAuth,
    _account_label: &str,
    filter_cf_account_id: Option<&str>,
) -> AppResult<FetchedCloudflareData> {
    let client = CloudflareClient::new(auth.clone());
    let mut zones = client.list_all_zones().await?;

    if let Some(cf_account_id) = filter_cf_account_id {
        zones.retain(|zone| zone.account.id == cf_account_id);
    }

    let cloudflare_account_id = filter_cf_account_id
        .map(str::to_string)
        .or_else(|| zones.first().map(|zone| zone.account.id.clone()));
    let cloudflare_account_label = zones.first().and_then(|zone| zone.account.name.clone());
    let mut account_ids: HashSet<String> =
        zones.iter().map(|zone| zone.account.id.clone()).collect();
    if let Some(cf_account_id) = filter_cf_account_id {
        account_ids.insert(cf_account_id.to_string());
    }

    let existing_domains = load_existing_domains(pool).await?;
    let existing_dns = load_existing_dns(pool).await?;

    let mut zone_previews = Vec::with_capacity(zones.len());
    let mut summary = PreviewSummary {
        zone_count: zones.len(),
        registrar_domain_count: 0,
        registrar_only_count: 0,
        domains_to_create: 0,
        domains_existing: 0,
        dns_fetched: 0,
        dns_to_create: 0,
        dns_existing: 0,
        zones_with_dns_errors: 0,
        registrar_fetch_error: None,
    };

    for zone in zones {
        let existing_domain = existing_domains
            .get(&zone.name)
            .or_else(|| existing_domains.get(&zone.id));
        let domain_exists = existing_domain.is_some();
        let will_create_domain = !domain_exists;

        if domain_exists {
            summary.domains_existing += 1;
        } else {
            summary.domains_to_create += 1;
        }

        let dns_result = client.list_zone_dns_records(&zone.id).await;
        let (dns_fetch_error, fetched_records) = match dns_result {
            Ok(records) => (None, records),
            Err(error) => {
                summary.zones_with_dns_errors += 1;
                (Some(error.to_string()), Vec::<CfDnsRecord>::new())
            }
        };

        let fetched_previews: Vec<DnsRecordPreview> = fetched_records
            .iter()
            .map(|record| map_dns_record(record, &zone.name))
            .collect();
        summary.dns_fetched += fetched_previews.len();

        let domain_id = existing_domain.map(|domain| domain.id.clone());
        let domain_dns_key = domain_id.clone().unwrap_or(zone.id.clone());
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

        zone_previews.push(ZonePreview {
            zone_id: zone.id,
            name: zone.name,
            status: zone.status,
            source: "zone".to_string(),
            dns_fetch_error,
            fetched_dns_count: fetched_previews.len(),
            fetched_dns_records: fetched_previews,
            domain_exists,
            existing_domain_id: domain_id,
            will_create_domain,
            dns_to_create,
            dns_existing_count,
            registrar_purchase_date: None,
            registrar_expiry_date: None,
            registrar_auto_renew: None,
        });
    }

    let mut zone_names: HashSet<String> = zone_previews
        .iter()
        .map(|zone| zone.name.trim().to_lowercase())
        .collect();

    if account_ids.is_empty() {
        if let Ok(accounts) = client.list_accounts().await {
            account_ids.extend(accounts.into_iter().map(|account| account.id));
        }
    }

    let (registrar_domains, registrar_fetch_error) =
        load_registrar_domains(&client, &account_ids).await;
    summary.registrar_fetch_error = registrar_fetch_error.clone();
    summary.registrar_domain_count = registrar_domains.len();

    let registrar_by_name = registrar_domains
        .iter()
        .filter_map(|domain| {
            registrar_domain_name(domain).map(|name| (normalize_domain_name(&name), domain.clone()))
        })
        .collect::<HashMap<_, _>>();

    for zone_preview in &mut zone_previews {
        if let Some(registrar) = registrar_by_name.get(&normalize_domain_name(&zone_preview.name)) {
            apply_registrar_metadata(zone_preview, registrar);
        }
    }

    for registrar in registrar_domains {
        let Some(name) = registrar_domain_name(&registrar) else {
            continue;
        };
        let normalized = normalize_domain_name(&name);
        if zone_names.contains(&normalized) {
            continue;
        }

        let existing_domain = existing_domains
            .get(&name)
            .or_else(|| existing_domains.get(&normalized))
            .or_else(|| {
                registrar
                    .id
                    .as_ref()
                    .and_then(|id| existing_domains.get(id))
            });
        let domain_exists = existing_domain.is_some();
        let will_create_domain = !domain_exists;

        if domain_exists {
            summary.domains_existing += 1;
        } else {
            summary.domains_to_create += 1;
            summary.registrar_only_count += 1;
        }

        let mut preview = ZonePreview {
            zone_id: String::new(),
            name: name.clone(),
            status: registrar_status(&registrar),
            source: "registrar".to_string(),
            dns_fetch_error: None,
            fetched_dns_count: 0,
            fetched_dns_records: Vec::new(),
            domain_exists,
            existing_domain_id: existing_domain.map(|domain| domain.id.clone()),
            will_create_domain,
            dns_to_create: Vec::new(),
            dns_existing_count: 0,
            registrar_purchase_date: None,
            registrar_expiry_date: None,
            registrar_auto_renew: None,
        };
        apply_registrar_metadata(&mut preview, &registrar);
        zone_names.insert(normalized);
        zone_previews.push(preview);
    }

    let dns_auth_hint = dns_auth_hint_for(&auth, &summary);
    let registrar_auth_hint = registrar_auth_hint_for(&auth, registrar_fetch_error.as_deref());

    Ok(FetchedCloudflareData {
        zones: zone_previews,
        summary,
        cloudflare_account_id,
        cloudflare_account_label,
        dns_auth_hint,
        registrar_auth_hint,
    })
}

#[derive(Clone, Default)]
pub struct PreviewStore;

impl PreviewStore {
    pub async fn build_preview(
        &self,
        pool: &SqlitePool,
        account_name: String,
        auth: CloudflareAuth,
    ) -> AppResult<WizardPreviewResponse> {
        let account_name = account_name.trim().to_string();

        if account_name.is_empty() {
            return Err(AppError::BadRequest("account name is required".to_string()));
        }

        let fetched = fetch_cloudflare_zones(pool, auth.clone(), &account_name, None).await?;

        let preview_id = Uuid::new_v4().to_string();
        let response = WizardPreviewResponse {
            preview_id: preview_id.clone(),
            account_name: account_name.clone(),
            cloudflare_account_id: fetched.cloudflare_account_id,
            cloudflare_account_label: fetched.cloudflare_account_label,
            dns_auth_hint: fetched.dns_auth_hint,
            registrar_auth_hint: fetched.registrar_auth_hint,
            zones: fetched.zones,
            summary: fetched.summary,
        };

        let auth_json = serialize_auth(&auth)?;
        let response_json = serde_json::to_string(&response).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize preview: {error}"))
        })?;

        sqlx::query(
            "INSERT INTO cloudflare_wizard_previews (id, account_name, auth_json, response_json)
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
             FROM cloudflare_wizard_previews
             WHERE id = ?",
        )
        .bind(preview_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("cloudflare wizard preview", preview_id))?;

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
        let result = sqlx::query("DELETE FROM cloudflare_wizard_previews WHERE id = ?")
            .bind(preview_id)
            .execute(pool)
            .await?;

        if result.rows_affected() == 0 {
            return Err(AppError::not_found("cloudflare wizard preview", preview_id));
        }

        Ok(())
    }

    async fn prune_expired(&self, pool: &SqlitePool) {
        let ttl_minutes = 30_i64;
        let _ = sqlx::query(
            "DELETE FROM cloudflare_wizard_previews
             WHERE datetime(created_at) < datetime('now', ?)",
        )
        .bind(format!("-{ttl_minutes} minutes"))
        .execute(pool)
        .await;
    }
}

fn serialize_auth(auth: &CloudflareAuth) -> AppResult<String> {
    let payload = match auth {
        CloudflareAuth::ApiToken(token) => StoredAuthJson {
            api_token: Some(token.clone()),
            cloudflare_email: None,
            global_api_key: None,
        },
        CloudflareAuth::GlobalApiKey { email, key } => StoredAuthJson {
            api_token: None,
            cloudflare_email: Some(email.clone()),
            global_api_key: Some(key.clone()),
        },
    };

    serde_json::to_string(&payload)
        .map_err(|error| AppError::BadRequest(format!("failed to serialize auth: {error}")))
}

fn deserialize_auth(json: &str) -> AppResult<CloudflareAuth> {
    let payload: StoredAuthJson = serde_json::from_str(json).map_err(|error| {
        AppError::BadRequest(format!("stored preview auth is invalid: {error}"))
    })?;

    if let Some(token) = payload.api_token.filter(|value| !value.trim().is_empty()) {
        return Ok(CloudflareAuth::ApiToken(token));
    }

    let email = payload
        .cloudflare_email
        .filter(|value| !value.trim().is_empty());
    let key = payload
        .global_api_key
        .filter(|value| !value.trim().is_empty());

    match (email, key) {
        (Some(email), Some(key)) => Ok(CloudflareAuth::GlobalApiKey { email, key }),
        _ => Err(AppError::BadRequest(
            "stored preview auth is incomplete".to_string(),
        )),
    }
}

#[derive(Debug, Clone)]
struct ExistingDomain {
    id: String,
    name: String,
    cloudflare_zone_id: Option<String>,
}

async fn load_existing_domains(pool: &SqlitePool) -> AppResult<HashMap<String, ExistingDomain>> {
    let rows = sqlx::query("SELECT id, name, cloudflare_zone_id FROM domains")
        .fetch_all(pool)
        .await?;

    let mut map = HashMap::new();
    for row in rows {
        let domain = ExistingDomain {
            id: row.get("id"),
            name: row.get("name"),
            cloudflare_zone_id: row.get("cloudflare_zone_id"),
        };
        map.insert(domain.name.clone(), domain.clone());
        if let Some(zone_id) = &domain.cloudflare_zone_id {
            map.insert(zone_id.clone(), domain);
        }
    }
    Ok(map)
}

async fn load_existing_dns(pool: &SqlitePool) -> AppResult<HashMap<String, Vec<DnsRecordPreview>>> {
    let rows = sqlx::query(
        "SELECT domain_id, record_type, host, full_hostname, value, ttl, priority, proxied FROM dns_records",
    )
    .fetch_all(pool)
    .await?;

    let mut map: HashMap<String, Vec<DnsRecordPreview>> = HashMap::new();
    for row in rows {
        let domain_id: String = row.get("domain_id");
        let preview = DnsRecordPreview {
            cloudflare_record_id: String::new(),
            record_type: row.get("record_type"),
            host: row.get("host"),
            full_hostname: row
                .get::<Option<String>, _>("full_hostname")
                .unwrap_or_default(),
            value: row.get("value"),
            ttl: row.get("ttl"),
            priority: row.get("priority"),
            proxied: crate::types::int_to_bool(row.get::<i64, _>("proxied")),
        };
        map.entry(domain_id).or_default().push(preview);
    }
    Ok(map)
}

fn map_dns_record(record: &CfDnsRecord, zone_name: &str) -> DnsRecordPreview {
    DnsRecordPreview {
        cloudflare_record_id: record.id.clone(),
        record_type: record.record_type.clone(),
        host: dns_host_from_name(&record.name, zone_name),
        full_hostname: record.name.clone(),
        value: record.content.clone(),
        ttl: record.ttl,
        priority: record.priority,
        proxied: record.proxied.unwrap_or(false),
    }
}

async fn load_registrar_domains(
    client: &CloudflareClient,
    account_ids: &HashSet<String>,
) -> (Vec<CfRegistrarDomain>, Option<String>) {
    if account_ids.is_empty() {
        return (Vec::new(), None);
    }

    let mut domains = Vec::new();
    let mut errors = Vec::new();

    for account_id in account_ids {
        match client.list_all_registrar_domains(account_id).await {
            Ok(mut fetched) => domains.append(&mut fetched),
            Err(error) => errors.push(error.to_string()),
        }
    }

    let mut seen = HashSet::new();
    domains.retain(|domain| {
        let Some(name) = registrar_domain_name(domain) else {
            return false;
        };
        if !is_owned_registrar_domain(domain) {
            return false;
        }
        seen.insert(normalize_domain_name(&name))
    });

    let fetch_error = if errors.is_empty() {
        None
    } else {
        Some(errors.join("; "))
    };

    (domains, fetch_error)
}

fn apply_registrar_metadata(zone_preview: &mut ZonePreview, registrar: &CfRegistrarDomain) {
    zone_preview.registrar_purchase_date = registrar
        .registered_at
        .as_deref()
        .or(registrar.created_at.as_deref())
        .and_then(iso_timestamp_to_date);
    zone_preview.registrar_expiry_date = registrar
        .expires_at
        .as_deref()
        .and_then(iso_timestamp_to_date);
    zone_preview.registrar_auto_renew = registrar.auto_renew;
}

fn registrar_status(registrar: &CfRegistrarDomain) -> String {
    if let Some(registrar_name) = registrar
        .current_registrar
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
    {
        format!("registered · {registrar_name}")
    } else {
        "registered".to_string()
    }
}

fn registrar_auth_hint_for(
    auth: &CloudflareAuth,
    registrar_fetch_error: Option<&str>,
) -> Option<String> {
    let error = registrar_fetch_error?;
    let lower = error.to_lowercase();
    if !(lower.contains("403") || lower.contains("401") || lower.contains("permission")) {
        return None;
    }

    match auth {
        CloudflareAuth::ApiToken(token) => CloudflareAuth::token_prefix_hint(token).map(|hint| {
            format!(
                "{hint} Also add Account → Cloudflare Registrar → Read so domains purchased \
                 from Cloudflare are imported."
            )
        }),
        CloudflareAuth::GlobalApiKey { .. } => Some(
            "Cloudflare rejected registrar domain reads. Confirm the Global API Key can access \
             Account → Cloudflare Registrar → Read."
                .to_string(),
        ),
    }
}

fn dns_auth_hint_for(auth: &CloudflareAuth, summary: &PreviewSummary) -> Option<String> {
    if summary.zones_with_dns_errors == 0 || summary.zone_count == 0 {
        return None;
    }

    if summary.zones_with_dns_errors < summary.zone_count {
        return None;
    }

    match auth {
        CloudflareAuth::ApiToken(token) => {
            CloudflareAuth::token_prefix_hint(token).map(str::to_string)
        }
        CloudflareAuth::GlobalApiKey { .. } => Some(
            "Cloudflare rejected DNS reads for every zone. Confirm the Global API Key is active \
             and belongs to the same Cloudflare login email."
                .to_string(),
        ),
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

#[cfg(test)]
mod preview_store_tests {
    use super::{PreviewStore, WizardPreviewResponse};
    use crate::cloudflare_wizard::client::CloudflareAuth;

    fn sample_response(preview_id: &str) -> WizardPreviewResponse {
        WizardPreviewResponse {
            preview_id: preview_id.to_string(),
            account_name: "Ops CF".to_string(),
            cloudflare_account_id: Some("cf-acc".into()),
            cloudflare_account_label: Some("Ops".into()),
            dns_auth_hint: None,
            registrar_auth_hint: None,
            zones: vec![],
            summary: super::PreviewSummary {
                zone_count: 0,
                registrar_domain_count: 0,
                registrar_only_count: 0,
                domains_to_create: 0,
                domains_existing: 0,
                dns_fetched: 0,
                dns_to_create: 0,
                dns_existing: 0,
                zones_with_dns_errors: 0,
                registrar_fetch_error: None,
            },
        }
    }

    #[tokio::test]
    async fn preview_survives_store_load_and_delete() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let store = PreviewStore;
        let preview_id = "912aa37c-e7c7-4753-baa9-10480c4a3827";

        sqlx::query(
            "INSERT INTO cloudflare_wizard_previews (id, account_name, auth_json, response_json)
             VALUES (?, ?, ?, ?)",
        )
        .bind(preview_id)
        .bind("Ops CF")
        .bind(r#"{"api_token":"cfut_test"}"#)
        .bind(serde_json::to_string(&sample_response(preview_id)).unwrap())
        .execute(&pool)
        .await
        .unwrap();

        let loaded = store
            .load_for_import(&pool, preview_id)
            .await
            .expect("preview should load from sqlite");
        assert_eq!(loaded.account_name, "Ops CF");
        assert!(matches!(loaded.auth, CloudflareAuth::ApiToken(_)));

        store.delete(&pool, preview_id).await.unwrap();
        assert!(store.load_for_import(&pool, preview_id).await.is_err());
    }
}

#[cfg(test)]
mod auth_json_tests {
    use super::{deserialize_auth, serialize_auth};
    use crate::cloudflare_wizard::client::CloudflareAuth;

    #[test]
    fn api_token_roundtrip() {
        let auth = CloudflareAuth::ApiToken("cfut_test".into());
        let json = serialize_auth(&auth).unwrap();
        let restored = deserialize_auth(&json).unwrap();
        assert!(matches!(restored, CloudflareAuth::ApiToken(token) if token == "cfut_test"));
    }

    #[test]
    fn global_api_key_roundtrip() {
        let auth = CloudflareAuth::GlobalApiKey {
            email: "ops@example.com".into(),
            key: "secret".into(),
        };
        let json = serialize_auth(&auth).unwrap();
        let restored = deserialize_auth(&json).unwrap();
        assert!(matches!(
            restored,
            CloudflareAuth::GlobalApiKey { email, key }
                if email == "ops@example.com" && key == "secret"
        ));
    }
}

#[cfg(test)]
mod record_exists_tests {
    use super::{record_exists, DnsRecordPreview};

    fn preview(host: &str, value: &str) -> DnsRecordPreview {
        DnsRecordPreview {
            cloudflare_record_id: "cf1".into(),
            record_type: "A".into(),
            host: host.into(),
            full_hostname: format!("{host}.example.com"),
            value: value.into(),
            ttl: 3600,
            priority: None,
            proxied: false,
        }
    }

    #[test]
    fn detects_matching_dns_record() {
        let existing = vec![preview("www", "1.2.3.4")];
        let candidate = preview("www", "1.2.3.4");
        assert!(record_exists(Some(&existing), &candidate));
    }

    #[test]
    fn rejects_different_value() {
        let existing = vec![preview("www", "1.2.3.4")];
        let candidate = preview("www", "5.6.7.8");
        assert!(!record_exists(Some(&existing), &candidate));
    }

    #[test]
    fn missing_existing_list_is_false() {
        let candidate = preview("@", "1.2.3.4");
        assert!(!record_exists(None, &candidate));
    }
}
