use serde::Serialize;
use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::entities::dns_record::{self, CreateDnsRecord, DnsRecordListParams};
use crate::entities::server;
use crate::error::{AppError, AppResult};
use crate::porkbun_wizard::client::{
    dns_host_from_name, pb_priority, pb_ttl, PbDnsRecord, PbDnsRecordUpsert, PorkbunAuth,
    PorkbunClient,
};
use crate::porkbun_wizard::preview::resolve_auth;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DnsManagerDomain {
    pub id: String,
    pub name: String,
    pub status: String,
    pub porkbun_account_id: String,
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
    pub auth: PorkbunAuth,
    pub client: PorkbunClient,
}

pub async fn list_managed_domains(pool: &SqlitePool) -> AppResult<Vec<DnsManagerDomain>> {
    let rows = sqlx::query(
        "SELECT d.id, d.name, d.status, d.porkbun_account_id, pa.account_email
         FROM domains d
         LEFT JOIN porkbun_accounts pa ON pa.id = d.porkbun_account_id
         WHERE d.porkbun_account_id IS NOT NULL
           AND TRIM(d.porkbun_account_id) != ''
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
            porkbun_account_id: row.get("porkbun_account_id"),
            account_email: row.get("account_email"),
        })
        .collect())
}

pub async fn load_domain_context(pool: &SqlitePool, domain_id: &str) -> AppResult<DomainContext> {
    let row = sqlx::query(
        "SELECT d.id, d.name, d.status, d.porkbun_account_id, pa.account_email
         FROM domains d
         LEFT JOIN porkbun_accounts pa ON pa.id = d.porkbun_account_id
         WHERE d.id = ?",
    )
    .bind(domain_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::not_found("domain", domain_id))?;

    let account_id: String = row.get("porkbun_account_id");
    if account_id.trim().is_empty() {
        return Err(AppError::BadRequest(
            "Domain is not linked to a Porkbun account".to_string(),
        ));
    }

    let auth = resolve_auth(pool, Some(&account_id), None, None).await?;
    let client = PorkbunClient::new(auth.clone());

    let domain = DnsManagerDomain {
        id: row.get("id"),
        name: row.get("name"),
        status: row.get("status"),
        porkbun_account_id: account_id,
        account_email: row.get("account_email"),
    };

    Ok(DomainContext {
        domain_name: domain.name.clone(),
        domain,
        auth,
        client,
    })
}

pub async fn list_live_records(ctx: &DomainContext) -> AppResult<Vec<LiveDnsRecord>> {
    let records = ctx.client.retrieve_dns_records(&ctx.domain_name).await?;
    Ok(records
        .into_iter()
        .map(|record| map_live_record(&record, &ctx.domain_name))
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
    pub priority: Option<i64>,
}

pub async fn create_live_record(
    ctx: &DomainContext,
    input: LiveRecordInput,
) -> AppResult<LiveDnsRecord> {
    let body = build_upsert(&ctx.domain_name, input)?;
    let created = ctx
        .client
        .create_dns_record(&ctx.domain_name, &body)
        .await?;
    Ok(map_live_record(&created, &ctx.domain_name))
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
            proxied: Some(false),
            notes: Some(format!(
                "Created via Porkbun DNS manager (record {})",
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
    let body = build_upsert(&ctx.domain_name, input)?;
    ctx.client
        .edit_dns_record(&ctx.domain_name, record_id, &body)
        .await?;

    let records = list_live_records(ctx).await?;
    records
        .into_iter()
        .find(|record| record.id == record_id)
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "Porkbun DNS record {record_id} not found after update"
            ))
        })
}

pub async fn delete_live_record(ctx: &DomainContext, record_id: &str) -> AppResult<()> {
    ctx.client
        .delete_dns_record(&ctx.domain_name, record_id)
        .await
}

fn build_upsert(_domain_name: &str, input: LiveRecordInput) -> AppResult<PbDnsRecordUpsert> {
    let record_type = input.record_type.trim().to_uppercase();
    if record_type.is_empty() {
        return Err(AppError::BadRequest("record_type is required".to_string()));
    }

    let host = input.host.trim().to_string();
    let content = input.content.trim().to_string();
    if content.is_empty() {
        return Err(AppError::BadRequest("content is required".to_string()));
    }

    Ok(PbDnsRecordUpsert {
        record_type,
        name: if host.is_empty() || host == "@" {
            String::new()
        } else {
            host
        },
        content,
        ttl: if input.ttl <= 0 { 600 } else { input.ttl },
        prio: input.priority,
    })
}

fn map_live_record(record: &PbDnsRecord, domain_name: &str) -> LiveDnsRecord {
    LiveDnsRecord {
        id: record.id.clone(),
        record_type: record.record_type.clone(),
        name: record.name.clone(),
        host: dns_host_from_name(&record.name, domain_name),
        content: record.content.clone(),
        ttl: pb_ttl(&record.ttl),
        priority: pb_priority(record.prio.as_deref()),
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
