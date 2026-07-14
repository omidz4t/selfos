use serde::Serialize;
use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::arvan_wizard::cdn::{ArvanDnsRecord, ArvanDnsRecordUpsert};
use crate::arvan_wizard::client::ArvanClient;
use crate::arvan_wizard::preview::resolve_auth;
use crate::entities::dns_record::{self, CreateDnsRecord, DnsRecordListParams};
use crate::entities::server;
use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DnsManagerDomain {
    pub id: String,
    pub name: String,
    pub status: String,
    pub arvan_account_id: String,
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
    pub domain_name: String,
    pub client: ArvanClient,
}

pub async fn list_managed_domains(pool: &SqlitePool) -> AppResult<Vec<DnsManagerDomain>> {
    let rows = sqlx::query(
        "SELECT d.id, d.name, d.status, d.arvan_account_id, aa.account_email
         FROM domains d
         LEFT JOIN arvan_accounts aa ON aa.id = d.arvan_account_id
         WHERE d.arvan_account_id IS NOT NULL
           AND TRIM(d.arvan_account_id) != ''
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
            arvan_account_id: row.get("arvan_account_id"),
            account_email: row.get("account_email"),
        })
        .collect())
}

pub async fn load_domain_context(pool: &SqlitePool, domain_id: &str) -> AppResult<DomainContext> {
    let row = sqlx::query(
        "SELECT d.id, d.name, d.status, d.arvan_account_id, aa.account_email
         FROM domains d
         LEFT JOIN arvan_accounts aa ON aa.id = d.arvan_account_id
         WHERE d.id = ?",
    )
    .bind(domain_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::not_found("domain", domain_id))?;

    let account_id: String = row.get("arvan_account_id");
    if account_id.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Domain is not linked to an Arvan account".to_string(),
        ));
    }

    let auth = resolve_auth(pool, Some(&account_id), None).await?;
    let client = ArvanClient::new(auth)?;

    let domain = DnsManagerDomain {
        id: row.get("id"),
        name: row.get("name"),
        status: row.get("status"),
        arvan_account_id: account_id,
        account_email: row.get("account_email"),
    };

    Ok(DomainContext {
        domain_name: domain.name.clone(),
        domain,
        client,
    })
}

pub async fn list_live_records(ctx: &DomainContext) -> AppResult<Vec<LiveDnsRecord>> {
    let records = ctx.client.list_dns_records(&ctx.domain_name).await?;
    Ok(records.into_iter().map(map_live_record).collect())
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
    let body = build_upsert(input)?;
    let created = ctx
        .client
        .create_dns_record(&ctx.domain_name, &body)
        .await?;
    Ok(map_live_record(created))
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
                "Created via Arvan DNS manager (record {})",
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

pub async fn update_live_record(
    ctx: &DomainContext,
    record_id: &str,
    input: LiveRecordInput,
) -> AppResult<LiveDnsRecord> {
    let body = build_upsert(input)?;
    let updated = ctx
        .client
        .update_dns_record(&ctx.domain_name, record_id, &body)
        .await?;
    Ok(map_live_record(updated))
}

pub async fn delete_live_record(ctx: &DomainContext, record_id: &str) -> AppResult<()> {
    ctx.client
        .delete_dns_record(&ctx.domain_name, record_id)
        .await
}

fn build_upsert(input: LiveRecordInput) -> AppResult<ArvanDnsRecordUpsert> {
    Ok(ArvanDnsRecordUpsert {
        record_type: input.record_type,
        host: input.host,
        content: input.content,
        ttl: input.ttl,
        proxied: input.proxied,
        priority: input.priority,
    })
}

fn map_live_record(record: ArvanDnsRecord) -> LiveDnsRecord {
    LiveDnsRecord {
        id: record.id,
        record_type: record.record_type,
        name: record.name,
        host: record.host,
        content: record.content,
        ttl: record.ttl,
        proxied: record.proxied,
        priority: record.priority,
        server_id: None,
        server_name: None,
    }
}

fn is_address_record_type(record_type: &str) -> bool {
    matches!(
        record_type.trim().to_uppercase().as_str(),
        "A" | "AAAA" | "CNAME"
    )
}

#[cfg(test)]
mod tests {
    use super::{is_address_record_type, map_live_record};
    use crate::arvan_wizard::cdn::ArvanDnsRecord;

    #[test]
    fn is_address_record_type_matches_a_aaaa_cname() {
        assert!(is_address_record_type("A"));
        assert!(is_address_record_type(" aaaa "));
        assert!(is_address_record_type("CNAME"));
        assert!(!is_address_record_type("MX"));
        assert!(!is_address_record_type("TXT"));
    }

    #[test]
    fn map_live_record_copies_fields() {
        let mapped = map_live_record(ArvanDnsRecord {
            id: "rec-9".to_string(),
            record_type: "A".to_string(),
            name: "app.example.com".to_string(),
            host: "app".to_string(),
            content: "203.0.113.5".to_string(),
            ttl: 3600,
            proxied: true,
            priority: None,
        });

        assert_eq!(mapped.id, "rec-9");
        assert_eq!(mapped.record_type, "A");
        assert_eq!(mapped.name, "app.example.com");
        assert_eq!(mapped.content, "203.0.113.5");
        assert!(mapped.proxied);
        assert!(mapped.server_id.is_none());
    }
}

async fn resolve_server_for_live_record(
    pool: &SqlitePool,
    live: &LiveDnsRecord,
    selfos_records: &[crate::entities::dns_record::DnsRecord],
) -> AppResult<Option<(String, String)>> {
    for record in selfos_records {
        if record.record_type != live.record_type {
            continue;
        }
        if record.host != live.host && record.full_hostname.as_deref() != Some(&live.name) {
            continue;
        }
        if record.value != live.content {
            continue;
        }
        let Some(server_id) = record
            .server_id
            .as_ref()
            .map(|value| value.trim())
            .filter(|value| !value.is_empty())
        else {
            continue;
        };
        let server = server::find_by_id(pool, server_id).await?;
        return Ok(Some((server_id.to_string(), server.name)));
    }
    Ok(None)
}
