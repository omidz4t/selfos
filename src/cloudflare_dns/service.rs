use serde::Serialize;
use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::cloudflare_wizard::client::{
    cf_record_name, dns_host_from_name, CfDnsRecord, CfDnsRecordUpsert, CloudflareAuth,
    CloudflareClient,
};
use crate::entities::dns_record::{
    self, CreateDnsRecord, DnsRecord, DnsRecordListParams, UpdateDnsRecord,
};
use crate::entities::{cloudflare_account, server};
use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DnsManagerDomain {
    pub id: String,
    pub name: String,
    pub status: String,
    pub cloudflare_zone_id: String,
    pub cloudflare_account_id: String,
    pub account_email: Option<String>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LiveDnsRecord {
    pub id: String,
    pub record_type: String,
    pub name: String,
    pub host: String,
    pub content: String,
    pub ttl: i64,
    pub proxied: bool,
    pub priority: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_name: Option<String>,
}

#[derive(Debug, Clone)]
pub struct DomainContext {
    pub domain: DnsManagerDomain,
    pub zone_id: String,
    pub zone_name: String,
    pub auth: CloudflareAuth,
    pub client: CloudflareClient,
}

pub async fn list_managed_domains(pool: &SqlitePool) -> AppResult<Vec<DnsManagerDomain>> {
    let rows = sqlx::query(
        "SELECT d.id, d.name, d.status, d.cloudflare_zone_id, d.cloudflare_account_id, ca.account_email
         FROM domains d
         LEFT JOIN cloudflare_accounts ca ON ca.id = d.cloudflare_account_id
         WHERE d.cloudflare_zone_id IS NOT NULL
           AND TRIM(d.cloudflare_zone_id) != ''
           AND d.cloudflare_account_id IS NOT NULL
           AND TRIM(d.cloudflare_account_id) != ''
         ORDER BY d.name COLLATE NOCASE",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .iter()
        .map(|row| DnsManagerDomain {
            id: row.get("id"),
            name: row.get("name"),
            status: row.get("status"),
            cloudflare_zone_id: row.get("cloudflare_zone_id"),
            cloudflare_account_id: row.get("cloudflare_account_id"),
            account_email: row.get("account_email"),
        })
        .collect())
}

pub async fn load_domain_context(pool: &SqlitePool, domain_id: &str) -> AppResult<DomainContext> {
    let row = sqlx::query(
        "SELECT d.id, d.name, d.status, d.cloudflare_zone_id, d.cloudflare_account_id, ca.account_email
         FROM domains d
         LEFT JOIN cloudflare_accounts ca ON ca.id = d.cloudflare_account_id
         WHERE d.id = ?",
    )
    .bind(domain_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::not_found("domain", domain_id))?;

    let zone_id: String = row.get("cloudflare_zone_id");
    let account_id: String = row.get("cloudflare_account_id");
    if zone_id.trim().is_empty() || account_id.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Domain is not linked to a Cloudflare zone and account".to_string(),
        ));
    }

    let account = cloudflare_account::find_by_id(pool, &account_id).await?;
    let auth = auth_from_account(&account)?;
    let client = CloudflareClient::new(auth.clone());

    let domain = DnsManagerDomain {
        id: row.get("id"),
        name: row.get("name"),
        status: row.get("status"),
        cloudflare_zone_id: zone_id.clone(),
        cloudflare_account_id: account_id,
        account_email: row.get("account_email"),
    };

    Ok(DomainContext {
        zone_name: domain.name.clone(),
        domain,
        zone_id,
        auth,
        client,
    })
}

pub async fn list_live_records(ctx: &DomainContext) -> AppResult<Vec<LiveDnsRecord>> {
    let records = ctx
        .client
        .list_zone_dns_records(&ctx.zone_id)
        .await
        .map_err(|error| enrich_cloudflare_dns_error(&ctx.auth, error))?;
    Ok(records
        .into_iter()
        .map(|record| map_live_record(&record, &ctx.zone_name))
        .collect())
}

pub async fn list_live_records_enriched(
    pool: &SqlitePool,
    ctx: &DomainContext,
) -> AppResult<Vec<LiveDnsRecord>> {
    let mut records = list_live_records(ctx).await?;
    let selfos_records = dns_record::list(
        pool,
        &DnsRecordListParams {
            domain_id: Some(ctx.domain.id.clone()),
            server_id: None,
        },
    )
    .await?;

    for record in &mut records {
        if !is_address_record_type(&record.record_type) {
            continue;
        }

        if let Some((server_id, server_name)) =
            resolve_server_for_live_record(pool, record, &selfos_records).await?
        {
            record.server_id = Some(server_id);
            record.server_name = Some(server_name);
        }
    }

    Ok(records)
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct CreateLiveDnsRecordResult {
    #[serde(flatten)]
    pub record: LiveDnsRecord,
    pub selfos_record_id: Option<String>,
}

#[derive(Debug, Clone)]
pub struct LiveRecordInput {
    pub record_type: String,
    pub host: String,
    pub content: String,
    pub ttl: i64,
    pub proxied: Option<bool>,
    pub priority: Option<i64>,
}

pub async fn create_live_record(
    ctx: &DomainContext,
    input: LiveRecordInput,
) -> AppResult<LiveDnsRecord> {
    let body = build_upsert(
        &ctx.zone_name,
        input.record_type,
        input.host,
        input.content,
        input.ttl,
        input.proxied,
        input.priority,
    )?;
    let created = ctx
        .client
        .create_dns_record(&ctx.zone_id, &body)
        .await
        .map_err(|error| enrich_cloudflare_dns_error(&ctx.auth, error))?;
    Ok(map_live_record(&created, &ctx.zone_name))
}

pub async fn create_live_record_for_server(
    pool: &SqlitePool,
    ctx: &DomainContext,
    server_id: &str,
    input: LiveRecordInput,
) -> AppResult<CreateLiveDnsRecordResult> {
    let server = server::find_by_id(pool, server_id).await?;
    let mut live = create_live_record(ctx, input).await?;
    live.server_id = Some(server_id.to_string());
    live.server_name = Some(server.name);

    let selfos = dns_record::create(
        pool,
        CreateDnsRecord {
            domain_id: ctx.domain.id.clone(),
            server_id: Some(server_id.to_string()),
            record_type: live.record_type.clone(),
            host: Some(live.host.clone()),
            full_hostname: Some(live.name.clone()),
            value: live.content.clone(),
            ttl: Some(live.ttl),
            priority: live.priority,
            proxied: Some(live.proxied),
            notes: Some(format!(
                "Created via Cloudflare DNS manager (record {})",
                live.id
            )),
        },
    )
    .await?;

    Ok(CreateLiveDnsRecordResult {
        record: live,
        selfos_record_id: Some(selfos.id),
    })
}

pub async fn upsert_live_record_for_server(
    pool: &SqlitePool,
    ctx: &DomainContext,
    server_id: &str,
    input: LiveRecordInput,
) -> AppResult<CreateLiveDnsRecordResult> {
    let server = server::find_by_id(pool, server_id).await?;
    let existing_live = list_live_records(ctx).await?.into_iter().find(|record| {
        record.record_type.eq_ignore_ascii_case(&input.record_type)
            && record.host.eq_ignore_ascii_case(&input.host)
    });

    let mut live = if let Some(existing) = existing_live {
        update_live_record(ctx, &existing.id, input.clone()).await?
    } else {
        create_live_record(ctx, input.clone()).await?
    };

    live.server_id = Some(server_id.to_string());
    live.server_name = Some(server.name.clone());

    let selfos_records = dns_record::list(
        pool,
        &DnsRecordListParams {
            domain_id: Some(ctx.domain.id.clone()),
            server_id: None,
        },
    )
    .await?;

    let existing_selfos = selfos_records.into_iter().find(|record| {
        record.host.eq_ignore_ascii_case(&input.host)
            && record.record_type.eq_ignore_ascii_case(&input.record_type)
    });

    let selfos_record_id = if let Some(existing) = existing_selfos {
        dns_record::update(
            pool,
            &existing.id,
            UpdateDnsRecord {
                server_id: Some(server_id.to_string()),
                value: Some(live.content.clone()),
                ttl: Some(live.ttl),
                proxied: Some(live.proxied),
                full_hostname: Some(live.name.clone()),
                ..Default::default()
            },
        )
        .await?;
        Some(existing.id)
    } else {
        let selfos = dns_record::create(
            pool,
            CreateDnsRecord {
                domain_id: ctx.domain.id.clone(),
                server_id: Some(server_id.to_string()),
                record_type: live.record_type.clone(),
                host: Some(live.host.clone()),
                full_hostname: Some(live.name.clone()),
                value: live.content.clone(),
                ttl: Some(live.ttl),
                priority: live.priority,
                proxied: Some(live.proxied),
                notes: Some(format!(
                    "Upserted via Cloudflare DNS manager (record {})",
                    live.id
                )),
            },
        )
        .await?;
        Some(selfos.id)
    };

    Ok(CreateLiveDnsRecordResult {
        record: live,
        selfos_record_id,
    })
}

pub async fn update_live_record(
    ctx: &DomainContext,
    record_id: &str,
    input: LiveRecordInput,
) -> AppResult<LiveDnsRecord> {
    let body = build_upsert(
        &ctx.zone_name,
        input.record_type,
        input.host,
        input.content,
        input.ttl,
        input.proxied,
        input.priority,
    )?;
    let updated = ctx
        .client
        .update_dns_record(&ctx.zone_id, record_id, &body)
        .await
        .map_err(|error| enrich_cloudflare_dns_error(&ctx.auth, error))?;
    Ok(map_live_record(&updated, &ctx.zone_name))
}

pub async fn delete_live_record(ctx: &DomainContext, record_id: &str) -> AppResult<()> {
    ctx.client
        .delete_dns_record(&ctx.zone_id, record_id)
        .await
        .map_err(|error| enrich_cloudflare_dns_error(&ctx.auth, error))
}

fn auth_from_account(account: &cloudflare_account::CloudflareAccount) -> AppResult<CloudflareAuth> {
    if let Some(token) = account
        .api_token
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
    {
        return Ok(CloudflareAuth::ApiToken(token.to_string()));
    }

    let key = account
        .api_key
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty());

    if let Some(api_key) = key {
        return Ok(CloudflareAuth::GlobalApiKey {
            email: account.account_email.clone(),
            key: api_key.to_string(),
        });
    }

    Err(AppError::BadRequest(
        "Cloudflare account has no API token or global API key configured".to_string(),
    ))
}

fn build_upsert(
    zone_name: &str,
    record_type: String,
    host: String,
    content: String,
    ttl: i64,
    proxied: Option<bool>,
    priority: Option<i64>,
) -> AppResult<CfDnsRecordUpsert> {
    let record_type = record_type.trim().to_uppercase();
    if record_type.is_empty() {
        return Err(AppError::BadRequest("record_type is required".to_string()));
    }

    let content = content.trim().to_string();
    if content.is_empty() {
        return Err(AppError::BadRequest("content is required".to_string()));
    }

    Ok(CfDnsRecordUpsert {
        record_type,
        name: cf_record_name(&host, zone_name),
        content,
        ttl: if ttl <= 0 { 1 } else { ttl },
        proxied,
        priority,
    })
}

fn enrich_cloudflare_dns_error(auth: &CloudflareAuth, error: AppError) -> AppError {
    let AppError::BadRequest(message) = error else {
        return error;
    };

    let lower = message.to_lowercase();
    let mut parts = vec![message];

    if lower.contains("429") || lower.contains("rate limit") {
        parts.push(
            "Cloudflare rate-limited this request. Wait a few seconds and click Refresh."
                .to_string(),
        );
    } else if lower.contains("401")
        || lower.contains("403")
        || lower.contains("authentication")
        || lower.contains("auth")
    {
        let hint = match auth {
            CloudflareAuth::ApiToken(token) => CloudflareAuth::token_prefix_hint(token)
                .map(str::to_string)
                .or_else(|| {
                    Some(
                        "Update the linked Cloudflare account with a valid User API Token \
                         (cfut_) that has Zone → DNS → Read and Zone → Zone → Read."
                            .to_string(),
                    )
                }),
            CloudflareAuth::GlobalApiKey { .. } => Some(
                "Confirm the Global API Key is active and matches the Cloudflare account email."
                    .to_string(),
            ),
        };
        if let Some(hint) = hint {
            parts.push(hint);
        }
    }

    AppError::BadRequest(parts.join(" "))
}

fn is_address_record_type(record_type: &str) -> bool {
    matches!(record_type.trim().to_uppercase().as_str(), "A" | "AAAA")
}

fn live_matches_selfos_record(live: &LiveDnsRecord, selfos: &DnsRecord) -> bool {
    if !selfos
        .record_type
        .trim()
        .eq_ignore_ascii_case(live.record_type.trim())
    {
        return false;
    }

    if selfos.value.trim() != live.content.trim() {
        return false;
    }

    if selfos.host.trim().eq_ignore_ascii_case(live.host.trim()) {
        return true;
    }

    selfos
        .full_hostname
        .as_ref()
        .is_some_and(|hostname| hostname.trim().eq_ignore_ascii_case(live.name.trim()))
}

async fn resolve_server_for_live_record(
    pool: &SqlitePool,
    record: &LiveDnsRecord,
    selfos_records: &[DnsRecord],
) -> AppResult<Option<(String, String)>> {
    for selfos in selfos_records {
        if !live_matches_selfos_record(record, selfos) {
            continue;
        }

        if let Some(server_id) = selfos
            .server_id
            .as_ref()
            .map(|value| value.trim())
            .filter(|value| !value.is_empty())
        {
            let server = server::find_by_id(pool, server_id).await?;
            return Ok(Some((server_id.to_string(), server.name)));
        }
    }

    let content = record.content.trim();
    if content.is_empty() {
        return Ok(None);
    }

    let row = match record.record_type.trim().to_uppercase().as_str() {
        "A" => {
            sqlx::query("SELECT id, name FROM servers WHERE TRIM(ipv4) = ? LIMIT 1")
                .bind(content)
                .fetch_optional(pool)
                .await?
        }
        "AAAA" => {
            sqlx::query("SELECT id, name FROM servers WHERE TRIM(ipv6) = ? LIMIT 1")
                .bind(content)
                .fetch_optional(pool)
                .await?
        }
        _ => return Ok(None),
    };

    Ok(row.map(|row| (row.get("id"), row.get("name"))))
}

fn map_live_record(record: &CfDnsRecord, zone_name: &str) -> LiveDnsRecord {
    LiveDnsRecord {
        id: record.id.clone(),
        record_type: record.record_type.clone(),
        name: record.name.clone(),
        host: dns_host_from_name(&record.name, zone_name),
        content: record.content.clone(),
        ttl: record.ttl,
        proxied: record.proxied.unwrap_or(false),
        priority: record.priority,
        server_id: None,
        server_name: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn address_record_types_only() {
        assert!(is_address_record_type("A"));
        assert!(is_address_record_type("aaaa"));
        assert!(!is_address_record_type("CNAME"));
    }

    #[test]
    fn live_record_matches_selfos_by_host_and_value() {
        let live = LiveDnsRecord {
            id: "cf-1".into(),
            record_type: "A".into(),
            name: "app.example.com".into(),
            host: "app".into(),
            content: "203.0.113.10".into(),
            ttl: 3600,
            proxied: false,
            priority: None,
            server_id: None,
            server_name: None,
        };
        let selfos = DnsRecord {
            id: "dns_1".into(),
            domain_id: "dom_1".into(),
            server_id: Some("srv_1".into()),
            record_type: "A".into(),
            host: "app".into(),
            full_hostname: Some("app.example.com".into()),
            value: "203.0.113.10".into(),
            ttl: 3600,
            priority: None,
            proxied: false,
            notes: None,
            created_at: "now".into(),
            updated_at: "now".into(),
        };

        assert!(live_matches_selfos_record(&live, &selfos));
    }

    #[test]
    fn live_record_does_not_match_different_value() {
        let live = LiveDnsRecord {
            id: "cf-1".into(),
            record_type: "A".into(),
            name: "app.example.com".into(),
            host: "app".into(),
            content: "203.0.113.10".into(),
            ttl: 3600,
            proxied: false,
            priority: None,
            server_id: None,
            server_name: None,
        };
        let selfos = DnsRecord {
            id: "dns_1".into(),
            domain_id: "dom_1".into(),
            server_id: Some("srv_1".into()),
            record_type: "A".into(),
            host: "app".into(),
            full_hostname: Some("app.example.com".into()),
            value: "198.51.100.1".into(),
            ttl: 3600,
            priority: None,
            proxied: false,
            notes: None,
            created_at: "now".into(),
            updated_at: "now".into(),
        };

        assert!(!live_matches_selfos_record(&live, &selfos));
    }
}
