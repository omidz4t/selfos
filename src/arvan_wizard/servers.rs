use sqlx::{Row, SqlitePool};

use crate::account_project::link_server_to_account_project;
use crate::dns_server_link::link_dns_for_arvan_account_servers;
use crate::entities::arvan_account;
use crate::entities::server::{self, CreateServer, UpdateServer};
use crate::ip_geolocation::{fill_geolocation_for_arvan_account_servers, IpGeolocationCache};
use crate::server_status;

use super::client::{ipv6_address, ArvanServer};

pub(crate) const QUOTA_PLACEHOLDER_MARKER: &str = ":quota:";

#[derive(Debug, Clone, Default)]
pub struct ServerSyncSummary {
    pub servers_created: usize,
    pub servers_updated: usize,
    pub servers_skipped: usize,
}

pub async fn sync_servers_from_list(
    pool: &SqlitePool,
    arvan_account_id: &str,
    servers: &[ArvanServer],
    update_existing: bool,
) -> Result<ServerSyncSummary, String> {
    let existing = load_existing_servers(pool).await?;
    let account_project_id = arvan_account::find_by_id(pool, arvan_account_id)
        .await
        .ok()
        .and_then(|account| account.project_id);
    let mut summary = ServerSyncSummary::default();
    let mut geo_cache = IpGeolocationCache::new();

    for server in servers {
        let remote_id = server.arvan_server_id.clone();
        let preview = map_server_fields(server);
        let geo = geo_cache
            .lookup_ipv4(preview.ipv4.as_deref())
            .await
            .map_err(|error| error.to_string())?;

        if let Some(existing_server) = existing.get(&remote_id) {
            if !server_belongs_to_account(existing_server, arvan_account_id) {
                summary.servers_skipped += 1;
                continue;
            }

            if update_existing {
                server::update(
                    pool,
                    &existing_server.id,
                    UpdateServer {
                        arvan_account_id: Some(arvan_account_id.to_string()),
                        name: Some(preview.name),
                        hostname: preview.hostname,
                        ipv4: preview.ipv4.clone(),
                        ipv6: preview.ipv6,
                        region: Some(preview.region),
                        country_code: geo.as_ref().and_then(|value| value.country_code.clone()),
                        latitude: geo.as_ref().map(|value| value.latitude),
                        longitude: geo.as_ref().map(|value| value.longitude),
                        server_type: preview.server_type.clone(),
                        cpu_cores: preview.cpu_cores,
                        ram_gb: preview.ram_gb,
                        os_name: preview.os_name.clone(),
                        os_version: preview.os_version.clone(),
                        status: Some(preview.status),
                        ..Default::default()
                    },
                )
                .await
                .map_err(|error| error.to_string())?;
                summary.servers_updated += 1;
            } else {
                summary.servers_skipped += 1;
            }
            continue;
        }

        let created = server::create(
            pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: Some(arvan_account_id.to_string()),
                arvan_server_id: Some(remote_id),
                name: preview.name,
                hostname: preview.hostname,
                ipv4: preview.ipv4,
                ipv6: preview.ipv6,
                region: Some(preview.region),
                country_code: geo.as_ref().and_then(|value| value.country_code.clone()),
                latitude: geo.as_ref().map(|value| value.latitude),
                longitude: geo.as_ref().map(|value| value.longitude),
                server_type: preview.server_type,
                cpu_cores: preview.cpu_cores,
                ram_gb: preview.ram_gb,
                storage_gb: None,
                bandwidth_gb: None,
                os_name: preview.os_name,
                os_version: preview.os_version,
                init_system: None,
                ssh_user: None,
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: None,
                purchase_date: None,
                renewal_date: None,
                billing_period: None,
                monthly_cost: None,
                currency: None,
                status: Some(preview.status),
                tags: None,
                notes: Some("Imported via Arvan wizard".to_string()),
                last_backup_at: None,
            },
        )
        .await
        .map_err(|error| error.to_string())?;

        link_server_to_account_project(pool, account_project_id.clone(), &created.id)
            .await
            .map_err(|error| error.to_string())?;

        clear_quota_placeholders_for_region(pool, arvan_account_id, &server.region)
            .await
            .map_err(|error| error.to_string())?;
        summary.servers_created += 1;
    }

    link_dns_for_arvan_account_servers(pool, arvan_account_id)
        .await
        .map_err(|error| error.to_string())?;

    fill_geolocation_for_arvan_account_servers(pool, arvan_account_id)
        .await
        .map_err(|error| error.to_string())?;

    Ok(summary)
}

/// Removes stale quota-placeholder rows. Real servers must come from the Arvan API.
pub async fn purge_stale_quota_placeholders(
    pool: &SqlitePool,
    arvan_account_id: &str,
    api_servers: &[ArvanServer],
) -> Result<ServerSyncSummary, String> {
    let mut summary = ServerSyncSummary::default();
    let mut regions_with_api = std::collections::HashSet::new();

    for server in api_servers {
        regions_with_api.insert(server.region.clone());
        clear_quota_placeholders_for_region(pool, arvan_account_id, &server.region)
            .await
            .map_err(|error| error.to_string())?;
    }

    let pattern = format!("%{QUOTA_PLACEHOLDER_MARKER}%");
    let removed = sqlx::query(
        "DELETE FROM servers
         WHERE arvan_account_id = ?
           AND arvan_server_id LIKE ?",
    )
    .bind(arvan_account_id)
    .bind(pattern)
    .execute(pool)
    .await
    .map_err(|error| error.to_string())?
    .rows_affected();

    if removed > 0 {
        summary.servers_skipped += removed as usize;
        link_dns_for_arvan_account_servers(pool, arvan_account_id)
            .await
            .map_err(|error| error.to_string())?;
    }

    let _ = regions_with_api;
    Ok(summary)
}

async fn clear_quota_placeholders_for_region(
    pool: &SqlitePool,
    arvan_account_id: &str,
    region: &str,
) -> Result<(), String> {
    let pattern = format!("{region}{QUOTA_PLACEHOLDER_MARKER}%");
    sqlx::query(
        "DELETE FROM servers
         WHERE arvan_account_id = ?
           AND arvan_server_id LIKE ?",
    )
    .bind(arvan_account_id)
    .bind(pattern)
    .execute(pool)
    .await
    .map_err(|error| error.to_string())?;
    Ok(())
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    arvan_account_id: Option<String>,
}

#[derive(Debug, Clone)]
struct MappedServerFields {
    name: String,
    hostname: Option<String>,
    ipv4: Option<String>,
    ipv6: Option<String>,
    region: String,
    server_type: Option<String>,
    os_name: Option<String>,
    os_version: Option<String>,
    cpu_cores: Option<i64>,
    ram_gb: Option<i64>,
    status: String,
}

async fn load_existing_servers(
    pool: &SqlitePool,
) -> Result<std::collections::HashMap<String, ExistingServer>, String> {
    let rows = sqlx::query("SELECT id, arvan_server_id, arvan_account_id FROM servers")
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut map = std::collections::HashMap::new();
    for row in rows {
        let remote_id: Option<String> = row.get("arvan_server_id");
        let Some(remote_id) = remote_id else {
            continue;
        };
        map.insert(
            remote_id,
            ExistingServer {
                id: row.get("id"),
                arvan_account_id: row.get("arvan_account_id"),
            },
        );
    }
    Ok(map)
}

fn server_belongs_to_account(server: &ExistingServer, arvan_account_id: &str) -> bool {
    server
        .arvan_account_id
        .as_deref()
        .map(|value| value == arvan_account_id)
        .unwrap_or(true)
}

fn map_server_fields(server: &ArvanServer) -> MappedServerFields {
    let ram_gb = server.ram_mb.map(|mb| (mb + 1023) / 1024);

    MappedServerFields {
        name: server.display_name.clone(),
        hostname: server.ipv4.clone(),
        ipv4: server.ipv4.clone(),
        ipv6: ipv6_address(server.ipv6.as_deref()),
        region: server.region.clone(),
        server_type: server.server_type.clone(),
        os_name: server.os_name.clone(),
        os_version: server.os_version.clone(),
        cpu_cores: server.cpu_cores,
        ram_gb,
        status: server_status::from_arvan(&server.status),
    }
}
