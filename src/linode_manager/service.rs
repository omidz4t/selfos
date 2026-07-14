use std::collections::HashMap;

use serde::Serialize;
use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::entities::dns_record::{self, DnsRecord, DnsRecordListParams};
use crate::entities::server::{self, UpdateServer};
use crate::error::{AppError, AppResult};
use crate::linode_wizard::client::{
    ipv6_address, is_linode_not_found, parse_image, LinodeAuth, LinodeClient, LinodeInstance,
    LinodeInstanceStatsResponse, LinodeInstanceTransfer,
};
use crate::linode_wizard::{delete_server, ServerDeleteAction, ServerDeleteResponse};
use crate::server_delete_dns::{
    delete_dns_records_from_candidates, delete_domains_from_candidates,
    preview_dns_deletions_for_records, preview_domain_deletions_from_dns_records,
    DeleteServerDnsRecordsRequest, DeleteServerDnsRecordsResponse, DeleteServerDomainsRequest,
    DeleteServerDomainsResponse, ServerDnsDeleteCandidate, ServerDomainDeleteCandidate,
};
use crate::server_status;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LinodeManagerAccount {
    pub id: String,
    pub account_email: String,
    pub account_username: Option<String>,
    pub is_active: bool,
    pub linked_server_count: i64,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LiveLinodeInstance {
    pub id: String,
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
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_name: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AccountContext {
    pub account: LinodeManagerAccount,
    pub client: LinodeClient,
}

pub async fn list_managed_accounts(pool: &SqlitePool) -> AppResult<Vec<LinodeManagerAccount>> {
    let rows = sqlx::query(
        "SELECT la.id, la.account_email, la.account_username, la.is_active,
                (SELECT COUNT(*) FROM servers s WHERE s.linode_account_id = la.id) AS linked_server_count
         FROM linode_accounts la
         WHERE la.api_token IS NOT NULL
           AND TRIM(la.api_token) != ''
         ORDER BY la.account_email COLLATE NOCASE",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .iter()
        .map(|row| LinodeManagerAccount {
            id: row.get("id"),
            account_email: row.get("account_email"),
            account_username: row.get("account_username"),
            is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")),
            linked_server_count: row.get("linked_server_count"),
        })
        .collect())
}

pub async fn load_account_context(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<AccountContext> {
    let row = sqlx::query(
        "SELECT la.id, la.account_email, la.account_username, la.is_active, la.api_token,
                (SELECT COUNT(*) FROM servers s WHERE s.linode_account_id = la.id) AS linked_server_count
         FROM linode_accounts la
         WHERE la.id = ?",
    )
    .bind(account_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::not_found("linode account", account_id))?;

    let api_token: String = row.get("api_token");
    let token = api_token.trim();
    if token.is_empty() {
        return Err(AppError::BadRequest(
            "Linode account has no API token configured".to_string(),
        ));
    }

    let auth = LinodeAuth {
        api_token: token.to_string(),
    };
    let client = LinodeClient::new(auth.clone());

    let account = LinodeManagerAccount {
        id: row.get("id"),
        account_email: row.get("account_email"),
        account_username: row.get("account_username"),
        is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")),
        linked_server_count: row.get("linked_server_count"),
    };

    Ok(AccountContext { account, client })
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LinodeInstanceStatsPoint {
    pub timestamp: i64,
    pub cpu: Option<f64>,
    pub net_in: Option<f64>,
    pub net_out: Option<f64>,
    pub disk_io: Option<f64>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LinodeInstanceStatsSeries {
    pub title: Option<String>,
    pub points: Vec<LinodeInstanceStatsPoint>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LinodeInstanceTransferSummary {
    pub used_bytes: f64,
    pub quota_bytes: f64,
    pub used_gb: f64,
    pub quota_gb: f64,
    pub used_percent: Option<f64>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LinodeInstanceBootResponse {
    pub instance_id: String,
    pub status: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_status: Option<String>,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LinodeInstanceDeleteResponse {
    pub instance_id: String,
    pub removed: bool,
    pub still_deleting: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_action: Option<ServerDeleteAction>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_status: Option<String>,
}

pub async fn preview_instance_dns_deletions(
    pool: &SqlitePool,
    ctx: &AccountContext,
    instance_id: &str,
    ipv4: Option<&str>,
) -> AppResult<Vec<ServerDnsDeleteCandidate>> {
    let records = list_dns_records_for_instance(pool, &ctx.account.id, instance_id, ipv4).await?;
    preview_dns_deletions_for_records(pool, &records).await
}

pub async fn delete_instance_dns_records(
    pool: &SqlitePool,
    ctx: &AccountContext,
    instance_id: &str,
    ipv4: Option<&str>,
    request: DeleteServerDnsRecordsRequest,
) -> AppResult<DeleteServerDnsRecordsResponse> {
    let preview = preview_instance_dns_deletions(pool, ctx, instance_id, ipv4).await?;
    delete_dns_records_from_candidates(pool, preview, request, "this Linode instance").await
}

pub async fn preview_instance_domain_deletions(
    pool: &SqlitePool,
    ctx: &AccountContext,
    instance_id: &str,
    ipv4: Option<&str>,
) -> AppResult<Vec<ServerDomainDeleteCandidate>> {
    let records = list_dns_records_for_instance(pool, &ctx.account.id, instance_id, ipv4).await?;
    preview_domain_deletions_from_dns_records(pool, &records).await
}

pub async fn delete_instance_domains(
    pool: &SqlitePool,
    ctx: &AccountContext,
    instance_id: &str,
    ipv4: Option<&str>,
    request: DeleteServerDomainsRequest,
) -> AppResult<DeleteServerDomainsResponse> {
    let preview = preview_instance_domain_deletions(pool, ctx, instance_id, ipv4).await?;
    delete_domains_from_candidates(pool, preview, request, "this Linode instance").await
}

pub async fn delete_instance(
    pool: &SqlitePool,
    ctx: &AccountContext,
    instance_id: &str,
) -> AppResult<LinodeInstanceDeleteResponse> {
    let parsed_id = parse_instance_id(instance_id)?;

    if let Some(server_id) = find_linked_server_id(pool, &ctx.account.id, instance_id).await? {
        let response = delete_server(pool, &server_id).await?;
        return Ok(map_server_delete_response(instance_id, response));
    }

    if !ctx.client.instance_exists(parsed_id).await? {
        return Err(AppError::not_found("linode instance", instance_id));
    }

    match ctx.client.delete_instance(parsed_id).await {
        Ok(()) => {}
        Err(error) if is_linode_not_found(&error) => {}
        Err(error) => return Err(error),
    }

    let still_deleting = ctx.client.instance_exists(parsed_id).await?;

    Ok(LinodeInstanceDeleteResponse {
        instance_id: instance_id.to_string(),
        removed: !still_deleting,
        still_deleting,
        server_id: None,
        server_action: None,
        server_status: None,
    })
}

fn map_server_delete_response(
    instance_id: &str,
    response: ServerDeleteResponse,
) -> LinodeInstanceDeleteResponse {
    LinodeInstanceDeleteResponse {
        instance_id: instance_id.to_string(),
        removed: !response.still_deleting && matches!(response.action, ServerDeleteAction::Removed),
        still_deleting: response.still_deleting,
        server_id: Some(response.server_id),
        server_action: Some(response.action),
        server_status: Some(response.status),
    }
}

async fn list_dns_records_for_instance(
    pool: &SqlitePool,
    linode_account_id: &str,
    instance_id: &str,
    ipv4: Option<&str>,
) -> AppResult<Vec<DnsRecord>> {
    if let Some(server_id) = find_linked_server_id(pool, linode_account_id, instance_id).await? {
        return dns_record::list(
            pool,
            &DnsRecordListParams {
                domain_id: None,
                server_id: Some(server_id),
            },
        )
        .await;
    }

    let Some(ip) = ipv4.map(str::trim).filter(|value| !value.is_empty()) else {
        return Ok(Vec::new());
    };

    list_dns_records_by_ip(pool, ip).await
}

async fn list_dns_records_by_ip(pool: &SqlitePool, ip: &str) -> AppResult<Vec<DnsRecord>> {
    let rows = sqlx::query(
        "SELECT id, domain_id, server_id, record_type, host, full_hostname, value, ttl, priority, proxied, notes, created_at, updated_at
         FROM dns_records
         WHERE TRIM(value) = TRIM(?)
           AND UPPER(TRIM(record_type)) IN ('A', 'AAAA')",
    )
    .bind(ip)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .iter()
        .map(|row| DnsRecord {
            id: row.get("id"),
            domain_id: row.get("domain_id"),
            server_id: row.get("server_id"),
            record_type: row.get("record_type"),
            host: row.get("host"),
            full_hostname: row.get("full_hostname"),
            value: row.get("value"),
            ttl: row.get("ttl"),
            priority: row.get("priority"),
            proxied: crate::types::int_to_bool(row.get::<i64, _>("proxied")),
            notes: row.get("notes"),
            created_at: row.get("created_at"),
            updated_at: row.get("updated_at"),
        })
        .collect())
}

async fn find_linked_server_id(
    pool: &SqlitePool,
    linode_account_id: &str,
    instance_id: &str,
) -> AppResult<Option<String>> {
    let row = sqlx::query(
        "SELECT id, status
         FROM servers
         WHERE linode_account_id = ?
           AND linode_instance_id = ?
         LIMIT 1",
    )
    .bind(linode_account_id)
    .bind(instance_id)
    .fetch_optional(pool)
    .await?;

    let Some(row) = row else {
        return Ok(None);
    };

    let status: String = row.get("status");
    if status == server_status::DELETED {
        return Ok(None);
    }

    Ok(Some(row.get("id")))
}

pub async fn boot_instance(
    pool: &SqlitePool,
    ctx: &AccountContext,
    instance_id: &str,
) -> AppResult<LinodeInstanceBootResponse> {
    let parsed_id = parse_instance_id(instance_id)?;
    let current = ctx.client.get_instance(parsed_id).await?;
    let current_status = server_status::from_linode(&current.status);
    if current_status == server_status::ACTIVE {
        return Err(AppError::BadRequest(
            "Linode instance is already running".to_string(),
        ));
    }

    ctx.client.boot_instance(parsed_id).await?;

    let status = ctx
        .client
        .get_instance(parsed_id)
        .await
        .map(|instance| server_status::from_linode(&instance.status))
        .unwrap_or_else(|_| server_status::PROVISIONING.to_string());

    let server_status =
        sync_linked_server_status(pool, &ctx.account.id, instance_id, &status).await?;

    Ok(LinodeInstanceBootResponse {
        instance_id: instance_id.to_string(),
        status,
        server_id: server_status
            .as_ref()
            .map(|(server_id, _)| server_id.clone()),
        server_status: server_status.map(|(_, status)| status),
    })
}

async fn sync_linked_server_status(
    pool: &SqlitePool,
    linode_account_id: &str,
    instance_id: &str,
    status: &str,
) -> AppResult<Option<(String, String)>> {
    let row = sqlx::query(
        "SELECT id, status
         FROM servers
         WHERE linode_account_id = ?
           AND linode_instance_id = ?
         LIMIT 1",
    )
    .bind(linode_account_id)
    .bind(instance_id)
    .fetch_optional(pool)
    .await?;

    let Some(row) = row else {
        return Ok(None);
    };

    let server_id: String = row.get("id");
    let current_status: String = row.get("status");
    if current_status == server_status::DELETED {
        return Ok(None);
    }

    let updated = server::update(
        pool,
        &server_id,
        UpdateServer {
            status: Some(status.to_string()),
            ..Default::default()
        },
    )
    .await?;

    Ok(Some((updated.id, updated.status)))
}

pub async fn get_instance_stats(
    ctx: &AccountContext,
    instance_id: &str,
) -> AppResult<LinodeInstanceStatsSeries> {
    let parsed_id = parse_instance_id(instance_id)?;
    let stats = ctx.client.get_instance_stats(parsed_id).await?;
    Ok(normalize_instance_stats(stats))
}

pub async fn get_instance_transfer(
    ctx: &AccountContext,
    instance_id: &str,
) -> AppResult<LinodeInstanceTransferSummary> {
    let parsed_id = parse_instance_id(instance_id)?;
    let transfer = ctx.client.get_instance_transfer(parsed_id).await?;
    Ok(normalize_instance_transfer(transfer))
}

fn parse_instance_id(instance_id: &str) -> AppResult<i64> {
    let trimmed = instance_id.trim().trim_matches('"').trim_matches('\'');
    trimmed
        .parse::<i64>()
        .map_err(|_| AppError::BadRequest(format!("Invalid Linode instance id `{instance_id}`")))
}

fn normalize_instance_stats(stats: LinodeInstanceStatsResponse) -> LinodeInstanceStatsSeries {
    let mut by_timestamp: HashMap<i64, LinodeInstanceStatsPoint> = HashMap::new();

    for pair in &stats.data.cpu {
        if let Some((timestamp, value)) = parse_stats_pair(pair) {
            let entry = by_timestamp
                .entry(timestamp)
                .or_insert(LinodeInstanceStatsPoint {
                    timestamp,
                    cpu: None,
                    net_in: None,
                    net_out: None,
                    disk_io: None,
                });
            entry.cpu = Some(value);
        }
    }

    for pair in &stats.data.io.io {
        if let Some((timestamp, value)) = parse_stats_pair(pair) {
            let entry = by_timestamp
                .entry(timestamp)
                .or_insert(LinodeInstanceStatsPoint {
                    timestamp,
                    cpu: None,
                    net_in: None,
                    net_out: None,
                    disk_io: None,
                });
            entry.disk_io = Some(value);
        }
    }

    for pair in &stats.data.netv4.r#in {
        if let Some((timestamp, value)) = parse_stats_pair(pair) {
            let entry = by_timestamp
                .entry(timestamp)
                .or_insert(LinodeInstanceStatsPoint {
                    timestamp,
                    cpu: None,
                    net_in: None,
                    net_out: None,
                    disk_io: None,
                });
            entry.net_in = Some(value);
        }
    }

    for pair in &stats.data.netv4.out {
        if let Some((timestamp, value)) = parse_stats_pair(pair) {
            let entry = by_timestamp
                .entry(timestamp)
                .or_insert(LinodeInstanceStatsPoint {
                    timestamp,
                    cpu: None,
                    net_in: None,
                    net_out: None,
                    disk_io: None,
                });
            entry.net_out = Some(value);
        }
    }

    let mut points: Vec<LinodeInstanceStatsPoint> = by_timestamp.into_values().collect();
    points.sort_by_key(|point| point.timestamp);

    LinodeInstanceStatsSeries {
        title: stats.title,
        points,
    }
}

fn parse_stats_pair(pair: &[f64]) -> Option<(i64, f64)> {
    if pair.len() < 2 {
        return None;
    }

    let mut timestamp = pair[0].round() as i64;
    // Linode returns millisecond timestamps in stats series.
    if timestamp > 1_000_000_000_000 {
        timestamp /= 1000;
    }

    Some((timestamp, pair[1]))
}

fn normalize_instance_transfer(transfer: LinodeInstanceTransfer) -> LinodeInstanceTransferSummary {
    let used_gb = transfer.used / (1024.0 * 1024.0 * 1024.0);
    let quota_gb = transfer.quota;
    let quota_bytes = quota_gb * 1024.0 * 1024.0 * 1024.0;
    let used_percent = if quota_gb > 0.0 {
        Some((used_gb / quota_gb) * 100.0)
    } else {
        None
    };

    LinodeInstanceTransferSummary {
        used_bytes: transfer.used,
        quota_bytes,
        used_gb,
        quota_gb,
        used_percent,
    }
}

pub async fn list_live_instances(
    pool: &SqlitePool,
    ctx: &AccountContext,
) -> AppResult<Vec<LiveLinodeInstance>> {
    let instances = ctx.client.list_all_instances().await?;
    let linked_servers = load_linked_servers(pool, &ctx.account.id).await?;

    Ok(instances
        .iter()
        .map(|instance| map_live_instance(instance, &linked_servers))
        .collect())
}

async fn load_linked_servers(
    pool: &SqlitePool,
    linode_account_id: &str,
) -> AppResult<HashMap<String, (String, String)>> {
    let rows = sqlx::query(
        "SELECT id, name, linode_instance_id
         FROM servers
         WHERE linode_account_id = ?
           AND linode_instance_id IS NOT NULL
           AND TRIM(linode_instance_id) != ''",
    )
    .bind(linode_account_id)
    .fetch_all(pool)
    .await?;

    let mut map = HashMap::new();
    for row in rows {
        let instance_id: String = row.get("linode_instance_id");
        map.insert(
            instance_id,
            (row.get::<String, _>("id"), row.get::<String, _>("name")),
        );
    }

    Ok(map)
}

fn map_live_instance(
    instance: &LinodeInstance,
    linked_servers: &HashMap<String, (String, String)>,
) -> LiveLinodeInstance {
    let instance_id = instance.id.to_string();
    let (os_name, os_version) = parse_image(instance.image.as_deref());
    let linked = linked_servers.get(&instance_id);

    LiveLinodeInstance {
        id: instance_id,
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
        server_id: linked.map(|(server_id, _)| server_id.clone()),
        server_name: linked.map(|(_, server_name)| server_name.clone()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::linode_wizard::client::{
        LinodeInstanceStatsData, LinodeInstanceStatsResponse, LinodeInstanceTransfer,
        LinodeStatsIo, LinodeStatsNet,
    };

    #[test]
    fn normalize_instance_stats_merges_series_by_timestamp() {
        let stats = LinodeInstanceStatsResponse {
            title: Some("Last 24 hours".to_string()),
            data: LinodeInstanceStatsData {
                cpu: vec![vec![1_700_000_000.0, 42.5], vec![1_700_000_300.0, 55.0]],
                io: LinodeStatsIo {
                    io: vec![vec![1_700_000_000.0, 12.0]],
                    swap: vec![],
                },
                netv4: LinodeStatsNet {
                    r#in: vec![vec![1_700_000_000.0, 1024.0]],
                    out: vec![vec![1_700_000_000.0, 2048.0]],
                    private_in: vec![],
                    private_out: vec![],
                },
                netv6: LinodeStatsNet::default(),
            },
        };

        let normalized = normalize_instance_stats(stats);
        assert_eq!(normalized.points.len(), 2);
        assert_eq!(normalized.points[0].cpu, Some(42.5));
        assert_eq!(normalized.points[0].disk_io, Some(12.0));
        assert_eq!(normalized.points[0].net_in, Some(1024.0));
        assert_eq!(normalized.points[0].net_out, Some(2048.0));
        assert_eq!(normalized.points[1].cpu, Some(55.0));
    }

    #[test]
    fn normalize_instance_transfer_computes_percent() {
        let summary = normalize_instance_transfer(LinodeInstanceTransfer {
            used: 5.0 * 1024.0 * 1024.0 * 1024.0,
            quota: 10.0,
        });

        assert!((summary.used_gb - 5.0).abs() < 0.01);
        assert!((summary.quota_gb - 10.0).abs() < 0.01);
        assert!((summary.used_percent.unwrap() - 50.0).abs() < 0.01);
    }

    #[test]
    fn parse_stats_pair_converts_millisecond_timestamps() {
        let (timestamp, value) = parse_stats_pair(&[1_782_375_300_000.0, 42.5]).expect("pair");
        assert_eq!(timestamp, 1_782_375_300);
        assert!((value - 42.5).abs() < f64::EPSILON);
    }

    #[test]
    fn parse_instance_id_strips_quotes() {
        assert_eq!(parse_instance_id("\"89797867\"").unwrap(), 8_979_786_7);
    }
}
