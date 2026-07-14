use sqlx::{Row, SqlitePool};

use crate::account_project::link_server_to_account_project;
use crate::dns_server_link::link_dns_for_ovh_account_servers;
use crate::entities::ovh_account;
use crate::entities::server::{self, CreateServer, UpdateServer};
use crate::ip_geolocation::{fill_geolocation_for_ovh_account_servers, IpGeolocationCache};
use crate::server_status;

use super::client::{ipv6_address, ovh_server_id, OvhServer};

#[derive(Debug, Clone, Default)]
pub struct ServerSyncSummary {
    pub servers_created: usize,
    pub servers_updated: usize,
    pub servers_skipped: usize,
}

pub async fn sync_servers_from_list(
    pool: &SqlitePool,
    ovh_account_id: &str,
    servers: &[OvhServer],
    update_existing: bool,
) -> Result<ServerSyncSummary, String> {
    let existing = load_existing_servers(pool).await?;
    let account_project_id = ovh_account::find_by_id(pool, ovh_account_id)
        .await
        .ok()
        .and_then(|account| account.project_id);
    let mut summary = ServerSyncSummary::default();
    let mut geo_cache = IpGeolocationCache::new();

    for server in servers {
        let remote_id = ovh_server_id(server.kind, &server.service_name);
        let preview = map_server_fields(server);
        let geo = geo_cache
            .lookup_ipv4(preview.ipv4.as_deref())
            .await
            .map_err(|error| error.to_string())?;

        if let Some(existing_server) = existing.get(&remote_id) {
            if !server_belongs_to_account(existing_server, ovh_account_id) {
                summary.servers_skipped += 1;
                continue;
            }

            if update_existing {
                server::update(
                    pool,
                    &existing_server.id,
                    UpdateServer {
                        ovh_account_id: Some(ovh_account_id.to_string()),
                        name: Some(preview.name),
                        hostname: preview.hostname,
                        ipv4: preview.ipv4.clone(),
                        ipv6: preview.ipv6,
                        region: preview.region.clone(),
                        country_code: geo.as_ref().and_then(|value| value.country_code.clone()),
                        latitude: geo.as_ref().map(|value| value.latitude),
                        longitude: geo.as_ref().map(|value| value.longitude),
                        server_type: preview.server_type.clone(),
                        cpu_cores: preview.cpu_cores,
                        ram_gb: preview.ram_gb,
                        os_name: preview.os_name.clone(),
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
                ovh_account_id: Some(ovh_account_id.to_string()),
                ovh_server_id: Some(remote_id),
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: preview.name,
                hostname: preview.hostname,
                ipv4: preview.ipv4,
                ipv6: preview.ipv6,
                region: preview.region,
                country_code: geo.as_ref().and_then(|value| value.country_code.clone()),
                latitude: geo.as_ref().map(|value| value.latitude),
                longitude: geo.as_ref().map(|value| value.longitude),
                server_type: preview.server_type,
                cpu_cores: preview.cpu_cores,
                ram_gb: preview.ram_gb,
                storage_gb: None,
                bandwidth_gb: None,
                os_name: preview.os_name,
                os_version: None,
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
                notes: Some("Imported via OVH wizard".to_string()),
                last_backup_at: None,
            },
        )
        .await
        .map_err(|error| error.to_string())?;

        link_server_to_account_project(pool, account_project_id.clone(), &created.id)
            .await
            .map_err(|error| error.to_string())?;

        summary.servers_created += 1;
    }

    link_dns_for_ovh_account_servers(pool, ovh_account_id)
        .await
        .map_err(|error| error.to_string())?;

    fill_geolocation_for_ovh_account_servers(pool, ovh_account_id)
        .await
        .map_err(|error| error.to_string())?;

    Ok(summary)
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    ovh_account_id: Option<String>,
}

#[derive(Debug, Clone)]
struct MappedServerFields {
    name: String,
    hostname: Option<String>,
    ipv4: Option<String>,
    ipv6: Option<String>,
    region: Option<String>,
    server_type: Option<String>,
    os_name: Option<String>,
    cpu_cores: Option<i64>,
    ram_gb: Option<i64>,
    status: String,
}

async fn load_existing_servers(
    pool: &SqlitePool,
) -> Result<std::collections::HashMap<String, ExistingServer>, String> {
    let rows = sqlx::query("SELECT id, ovh_server_id, ovh_account_id FROM servers")
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut map = std::collections::HashMap::new();
    for row in rows {
        let remote_id: Option<String> = row.get("ovh_server_id");
        let Some(remote_id) = remote_id else {
            continue;
        };
        map.insert(
            remote_id,
            ExistingServer {
                id: row.get("id"),
                ovh_account_id: row.get("ovh_account_id"),
            },
        );
    }
    Ok(map)
}

fn server_belongs_to_account(server: &ExistingServer, ovh_account_id: &str) -> bool {
    server
        .ovh_account_id
        .as_deref()
        .map(|value| value == ovh_account_id)
        .unwrap_or(true)
}

fn map_server_fields(server: &OvhServer) -> MappedServerFields {
    MappedServerFields {
        name: server.display_name.clone(),
        hostname: server.ipv4.clone(),
        ipv4: server.ipv4.clone(),
        ipv6: ipv6_address(server.ipv6.as_deref()),
        region: server.region.clone(),
        server_type: server.server_type.clone(),
        os_name: server.os_name.clone(),
        cpu_cores: server.cpu_cores,
        ram_gb: server.ram_gb,
        status: server_status::from_ovh(&server.state),
    }
}
