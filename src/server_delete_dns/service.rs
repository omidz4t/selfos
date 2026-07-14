use std::collections::HashMap;

use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use utoipa::ToSchema;

use crate::cloudflare_dns::{
    delete_live_record, list_live_records, load_domain_context, DomainContext, LiveDnsRecord,
};
use crate::cloudflare_wizard::client::dns_host_from_name;
use crate::entities::dns_record::{self, DnsRecord, DnsRecordListParams};
use crate::entities::domain;
use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ServerDnsDeleteCandidate {
    pub dns_record_id: String,
    pub domain_id: String,
    pub domain_name: String,
    pub host: String,
    pub record_type: String,
    pub value: String,
    pub full_hostname: Option<String>,
    pub cloudflare_managed: bool,
    pub cloudflare_record_id: Option<String>,
    pub can_delete_from_cloudflare: bool,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ServerDnsDeleteFailure {
    pub dns_record_id: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DeleteServerDnsRecordsResponse {
    pub deleted_count: usize,
    pub cloudflare_deleted_count: usize,
    pub failures: Vec<ServerDnsDeleteFailure>,
}

#[derive(Debug, Deserialize, ToSchema)]
pub struct DeleteServerDnsRecordsRequest {
    pub dns_record_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ServerDomainDeleteCandidate {
    pub domain_id: String,
    pub domain_name: String,
    pub cloudflare_managed: bool,
    pub cloudflare_zone_id: Option<String>,
    pub server_linked_record_count: usize,
    pub total_dns_record_count: usize,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ServerDomainDeleteFailure {
    pub domain_id: String,
    pub message: String,
}

#[derive(Debug, Clone, Deserialize, Serialize, ToSchema)]
pub struct DeleteServerDomainsRequest {
    pub domain_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct DeleteServerDomainsResponse {
    pub deleted_count: usize,
    pub cloudflare_dns_deleted_count: usize,
    pub failures: Vec<ServerDomainDeleteFailure>,
}

pub async fn preview_server_dns_deletions(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<Vec<ServerDnsDeleteCandidate>> {
    let records = dns_record::list(
        pool,
        &DnsRecordListParams {
            domain_id: None,
            server_id: Some(server_id.to_string()),
        },
    )
    .await?;

    let mut live_cache: HashMap<String, Vec<LiveDnsRecord>> = HashMap::new();
    let mut zone_names: HashMap<String, String> = HashMap::new();
    let mut candidates = Vec::with_capacity(records.len());

    for record in records {
        candidates.push(
            build_candidate(pool, server_id, &record, &mut live_cache, &mut zone_names).await?,
        );
    }

    Ok(candidates)
}

pub async fn preview_dns_deletions_for_records(
    pool: &SqlitePool,
    records: &[DnsRecord],
) -> AppResult<Vec<ServerDnsDeleteCandidate>> {
    let mut live_cache: HashMap<String, Vec<LiveDnsRecord>> = HashMap::new();
    let mut zone_names: HashMap<String, String> = HashMap::new();
    let mut candidates = Vec::with_capacity(records.len());

    for record in records {
        candidates
            .push(build_candidate_unchecked(pool, record, &mut live_cache, &mut zone_names).await?);
    }

    Ok(candidates)
}

pub async fn delete_server_dns_records(
    pool: &SqlitePool,
    server_id: &str,
    request: DeleteServerDnsRecordsRequest,
) -> AppResult<DeleteServerDnsRecordsResponse> {
    let preview = preview_server_dns_deletions(pool, server_id).await?;
    delete_dns_records_from_candidates(pool, preview, request, "this server").await
}

pub async fn preview_server_domain_deletions(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<Vec<ServerDomainDeleteCandidate>> {
    let records = dns_record::list(
        pool,
        &DnsRecordListParams {
            domain_id: None,
            server_id: Some(server_id.to_string()),
        },
    )
    .await?;

    preview_domain_deletions_from_server_records(pool, server_id, &records).await
}

pub async fn preview_domain_deletions_from_dns_records(
    pool: &SqlitePool,
    records: &[DnsRecord],
) -> AppResult<Vec<ServerDomainDeleteCandidate>> {
    preview_domain_deletions_from_server_records(pool, "", records).await
}

pub async fn delete_server_domains(
    pool: &SqlitePool,
    server_id: &str,
    request: DeleteServerDomainsRequest,
) -> AppResult<DeleteServerDomainsResponse> {
    let preview = preview_server_domain_deletions(pool, server_id).await?;
    delete_domains_from_candidates(pool, preview, request, "this server").await
}

pub async fn delete_domains_from_candidates(
    pool: &SqlitePool,
    preview: Vec<ServerDomainDeleteCandidate>,
    request: DeleteServerDomainsRequest,
    scope_label: &str,
) -> AppResult<DeleteServerDomainsResponse> {
    let ids: Vec<String> = request
        .domain_ids
        .into_iter()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .collect();

    if ids.is_empty() {
        return Ok(DeleteServerDomainsResponse {
            deleted_count: 0,
            cloudflare_dns_deleted_count: 0,
            failures: Vec::new(),
        });
    }

    let allowed: HashMap<String, ServerDomainDeleteCandidate> = preview
        .into_iter()
        .map(|candidate| (candidate.domain_id.clone(), candidate))
        .collect();

    let mut deleted_count = 0_usize;
    let mut cloudflare_dns_deleted_count = 0_usize;
    let mut failures = Vec::new();

    for domain_id in ids {
        let Some(candidate) = allowed.get(&domain_id) else {
            failures.push(ServerDomainDeleteFailure {
                domain_id,
                message: format!("Domain is not linked to {scope_label}"),
            });
            continue;
        };

        match delete_domain_with_dns_cleanup(pool, &candidate.domain_id).await {
            Ok(cloudflare_deleted) => {
                deleted_count += 1;
                cloudflare_dns_deleted_count += cloudflare_deleted;
            }
            Err(error) => failures.push(ServerDomainDeleteFailure {
                domain_id: candidate.domain_id.clone(),
                message: error.to_string(),
            }),
        }
    }

    Ok(DeleteServerDomainsResponse {
        deleted_count,
        cloudflare_dns_deleted_count,
        failures,
    })
}

async fn preview_domain_deletions_from_server_records(
    pool: &SqlitePool,
    server_id: &str,
    records: &[DnsRecord],
) -> AppResult<Vec<ServerDomainDeleteCandidate>> {
    let mut linked_counts: HashMap<String, usize> = HashMap::new();

    for record in records {
        if !server_id.is_empty() && record.server_id.as_deref() != Some(server_id) {
            continue;
        }

        *linked_counts.entry(record.domain_id.clone()).or_insert(0) += 1;
    }

    let mut candidates = Vec::with_capacity(linked_counts.len());

    for (domain_id, server_linked_record_count) in linked_counts {
        let domain = domain::find_by_id(pool, &domain_id).await?;
        let total_dns_record_count = dns_record::list(
            pool,
            &DnsRecordListParams {
                domain_id: Some(domain_id.clone()),
                server_id: None,
            },
        )
        .await?
        .len();

        let cloudflare_managed = domain
            .cloudflare_account_id
            .as_deref()
            .is_some_and(|value| !value.trim().is_empty())
            && domain
                .cloudflare_zone_id
                .as_deref()
                .is_some_and(|value| !value.trim().is_empty());

        candidates.push(ServerDomainDeleteCandidate {
            domain_id,
            domain_name: domain.name,
            cloudflare_managed,
            cloudflare_zone_id: domain.cloudflare_zone_id.clone(),
            server_linked_record_count,
            total_dns_record_count,
        });
    }

    candidates.sort_by(|left, right| left.domain_name.cmp(&right.domain_name));

    Ok(candidates)
}

async fn delete_domain_with_dns_cleanup(pool: &SqlitePool, domain_id: &str) -> AppResult<usize> {
    let records = dns_record::list(
        pool,
        &DnsRecordListParams {
            domain_id: Some(domain_id.to_string()),
            server_id: None,
        },
    )
    .await?;

    let mut cloudflare_deleted = 0_usize;

    if !records.is_empty() {
        let preview = preview_dns_deletions_for_records(pool, &records).await?;
        let response = delete_dns_records_from_candidates(
            pool,
            preview,
            DeleteServerDnsRecordsRequest {
                dns_record_ids: records.iter().map(|record| record.id.clone()).collect(),
            },
            "this domain",
        )
        .await?;
        cloudflare_deleted = response.cloudflare_deleted_count;

        if !response.failures.is_empty() {
            let first = &response.failures[0];
            return Err(AppError::BadRequest(format!(
                "Failed to delete DNS record {}: {}",
                first.dns_record_id, first.message
            )));
        }
    }

    domain::delete(pool, domain_id).await?;

    Ok(cloudflare_deleted)
}

pub async fn delete_dns_records_from_candidates(
    pool: &SqlitePool,
    preview: Vec<ServerDnsDeleteCandidate>,
    request: DeleteServerDnsRecordsRequest,
    scope_label: &str,
) -> AppResult<DeleteServerDnsRecordsResponse> {
    let ids: Vec<String> = request
        .dns_record_ids
        .into_iter()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .collect();

    if ids.is_empty() {
        return Ok(DeleteServerDnsRecordsResponse {
            deleted_count: 0,
            cloudflare_deleted_count: 0,
            failures: Vec::new(),
        });
    }

    let allowed: HashMap<String, ServerDnsDeleteCandidate> = preview
        .into_iter()
        .map(|candidate| (candidate.dns_record_id.clone(), candidate))
        .collect();

    let mut deleted_count = 0_usize;
    let mut cloudflare_deleted_count = 0_usize;
    let mut failures = Vec::new();

    for dns_record_id in ids {
        let Some(candidate) = allowed.get(&dns_record_id) else {
            failures.push(ServerDnsDeleteFailure {
                dns_record_id,
                message: format!("DNS record is not linked to {scope_label}"),
            });
            continue;
        };

        if candidate.cloudflare_managed {
            if let Some(cloudflare_record_id) = candidate.cloudflare_record_id.as_deref() {
                match load_domain_context(pool, &candidate.domain_id).await {
                    Ok(ctx) => {
                        if let Err(error) = delete_live_record(&ctx, cloudflare_record_id).await {
                            failures.push(ServerDnsDeleteFailure {
                                dns_record_id: candidate.dns_record_id.clone(),
                                message: error.to_string(),
                            });
                            continue;
                        }
                        cloudflare_deleted_count += 1;
                    }
                    Err(error) => {
                        failures.push(ServerDnsDeleteFailure {
                            dns_record_id: candidate.dns_record_id.clone(),
                            message: error.to_string(),
                        });
                        continue;
                    }
                }
            }
        }

        match dns_record::delete(pool, &candidate.dns_record_id).await {
            Ok(()) => deleted_count += 1,
            Err(error) => failures.push(ServerDnsDeleteFailure {
                dns_record_id: candidate.dns_record_id.clone(),
                message: error.to_string(),
            }),
        }
    }

    Ok(DeleteServerDnsRecordsResponse {
        deleted_count,
        cloudflare_deleted_count,
        failures,
    })
}

async fn build_candidate(
    pool: &SqlitePool,
    server_id: &str,
    record: &DnsRecord,
    live_cache: &mut HashMap<String, Vec<LiveDnsRecord>>,
    zone_names: &mut HashMap<String, String>,
) -> AppResult<ServerDnsDeleteCandidate> {
    if record.server_id.as_deref() != Some(server_id) {
        return Err(AppError::BadRequest(
            "DNS record is not linked to this server".to_string(),
        ));
    }

    build_candidate_unchecked(pool, record, live_cache, zone_names).await
}

async fn build_candidate_unchecked(
    pool: &SqlitePool,
    record: &DnsRecord,
    live_cache: &mut HashMap<String, Vec<LiveDnsRecord>>,
    zone_names: &mut HashMap<String, String>,
) -> AppResult<ServerDnsDeleteCandidate> {
    let ctx: Result<DomainContext, AppError> = load_domain_context(pool, &record.domain_id).await;
    let cloudflare_managed = ctx.is_ok();

    let (cloudflare_record_id, can_delete_from_cloudflare, domain_name) = match ctx {
        Ok(ctx) => {
            zone_names.insert(record.domain_id.clone(), ctx.zone_name.clone());
            let live_records = if let Some(cached) = live_cache.get(&record.domain_id) {
                cached.clone()
            } else {
                let live = list_live_records(&ctx).await?;
                live_cache.insert(record.domain_id.clone(), live.clone());
                live
            };

            let matched = live_records
                .iter()
                .find(|live| record_matches_live(record, live, &ctx.zone_name))
                .map(|live| live.id.clone());

            (matched.clone(), matched.is_some(), ctx.domain.name)
        }
        Err(_) => (
            None,
            false,
            domain_name_fallback(pool, &record.domain_id).await?,
        ),
    };

    Ok(ServerDnsDeleteCandidate {
        dns_record_id: record.id.clone(),
        domain_id: record.domain_id.clone(),
        domain_name,
        host: record.host.clone(),
        record_type: record.record_type.clone(),
        value: record.value.clone(),
        full_hostname: record.full_hostname.clone(),
        cloudflare_managed,
        cloudflare_record_id,
        can_delete_from_cloudflare,
    })
}

async fn domain_name_fallback(pool: &SqlitePool, domain_id: &str) -> AppResult<String> {
    let row = sqlx::query_scalar::<_, String>("SELECT name FROM domains WHERE id = ?")
        .bind(domain_id)
        .fetch_optional(pool)
        .await?;

    Ok(row.unwrap_or_else(|| domain_id.to_string()))
}

fn record_matches_live(record: &DnsRecord, live: &LiveDnsRecord, zone_name: &str) -> bool {
    if !record
        .record_type
        .trim()
        .eq_ignore_ascii_case(live.record_type.trim())
    {
        return false;
    }

    if !record_value_matches(&record.value, &live.content) {
        return false;
    }

    let record_host = normalize_host(&record.host);
    let live_host = normalize_host(&live.host);
    if record_host == live_host {
        return true;
    }

    let record_name = record
        .full_hostname
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_ascii_lowercase)
        .unwrap_or_else(|| {
            if record_host == "@" {
                zone_name.trim().to_ascii_lowercase()
            } else {
                format!("{}.{}", record_host, zone_name.trim().to_ascii_lowercase())
            }
        });

    let live_name = live.name.trim().to_ascii_lowercase();
    record_name == live_name
        || dns_host_from_name(&live.name, zone_name).to_ascii_lowercase() == record_host
}

fn record_value_matches(left: &str, right: &str) -> bool {
    left.trim().eq_ignore_ascii_case(right.trim())
}

fn normalize_host(value: &str) -> String {
    let trimmed = value.trim().to_ascii_lowercase();
    if trimmed.is_empty() {
        "@".to_string()
    } else {
        trimmed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_record() -> DnsRecord {
        DnsRecord {
            id: "dns_1".to_string(),
            domain_id: "dom_1".to_string(),
            server_id: Some("srv_1".to_string()),
            record_type: "A".to_string(),
            host: "www".to_string(),
            full_hostname: Some("www.example.com".to_string()),
            value: "203.0.113.10".to_string(),
            ttl: 3600,
            priority: None,
            proxied: false,
            notes: None,
            created_at: "2026-01-01".to_string(),
            updated_at: "2026-01-01".to_string(),
        }
    }

    #[test]
    fn matches_live_record_by_host_type_and_value() {
        let record = sample_record();
        let live = LiveDnsRecord {
            id: "cf_1".to_string(),
            record_type: "A".to_string(),
            name: "www.example.com".to_string(),
            host: "www".to_string(),
            content: "203.0.113.10".to_string(),
            ttl: 3600,
            proxied: false,
            priority: None,
            server_id: None,
            server_name: None,
        };

        assert!(record_matches_live(&record, &live, "example.com"));
    }

    #[test]
    fn rejects_mismatched_value() {
        let record = sample_record();
        let live = LiveDnsRecord {
            id: "cf_1".to_string(),
            record_type: "A".to_string(),
            name: "www.example.com".to_string(),
            host: "www".to_string(),
            content: "198.51.100.20".to_string(),
            ttl: 3600,
            proxied: false,
            priority: None,
            server_id: None,
            server_name: None,
        };

        assert!(!record_matches_live(&record, &live, "example.com"));
    }
}
