use sqlx::{Row, SqlitePool};

use crate::account_project::link_server_to_account_project;
use crate::dns_server_link::link_dns_for_linode_account_servers;
use crate::entities::linode_account;
use crate::entities::server::{self, CreateServer, UpdateServer};
use crate::ip_geolocation::{
    fill_geolocation_for_linode_account_servers, IpGeolocation, IpGeolocationCache,
};

use super::client::LinodeInstance;
use super::preview::{server_region_country, server_tags_csv};

#[derive(Debug, Clone, Default)]
pub struct ServerSyncSummary {
    pub servers_created: usize,
    pub servers_updated: usize,
    pub servers_skipped: usize,
}

pub async fn sync_servers_from_instances(
    pool: &SqlitePool,
    linode_account_id: &str,
    instances: &[LinodeInstance],
    update_existing: bool,
) -> Result<ServerSyncSummary, String> {
    let existing = load_existing_servers(pool).await?;
    let account_project_id = linode_account::find_by_id(pool, linode_account_id)
        .await
        .ok()
        .and_then(|account| account.project_id);
    let mut summary = ServerSyncSummary::default();
    let mut geo_cache = IpGeolocationCache::new();

    for instance in instances {
        let instance_id = instance.id.to_string();
        let preview = map_instance_fields(instance);
        let geo = geo_cache
            .lookup_ipv4(preview.ipv4.as_deref())
            .await
            .map_err(|error| error.to_string())?;

        if let Some(existing_server) = existing.get(&instance_id) {
            if !server_belongs_to_account(existing_server, linode_account_id) {
                summary.servers_skipped += 1;
                continue;
            }

            if update_existing {
                server::update(
                    pool,
                    &existing_server.id,
                    UpdateServer {
                        linode_account_id: Some(linode_account_id.to_string()),
                        name: Some(preview.name),
                        hostname: preview.hostname,
                        ipv4: preview.ipv4.clone(),
                        ipv6: preview.ipv6,
                        region: Some(preview.region),
                        country_code: merge_country_code(preview.country_code.clone(), &geo),
                        latitude: geo.as_ref().map(|value| value.latitude),
                        longitude: geo.as_ref().map(|value| value.longitude),
                        server_type: Some(preview.server_type),
                        cpu_cores: preview.cpu_cores,
                        ram_gb: preview.ram_gb,
                        storage_gb: preview.storage_gb,
                        bandwidth_gb: preview.bandwidth_gb,
                        os_name: preview.os_name,
                        os_version: preview.os_version,
                        status: Some(preview.status),
                        tags: preview.tags,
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
                linode_account_id: Some(linode_account_id.to_string()),
                linode_instance_id: Some(instance_id),
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: preview.name,
                hostname: preview.hostname,
                ipv4: preview.ipv4,
                ipv6: preview.ipv6,
                region: Some(preview.region),
                country_code: merge_country_code(preview.country_code, &geo),
                latitude: geo.as_ref().map(|value| value.latitude),
                longitude: geo.as_ref().map(|value| value.longitude),
                server_type: Some(preview.server_type),
                cpu_cores: preview.cpu_cores,
                ram_gb: preview.ram_gb,
                storage_gb: preview.storage_gb,
                bandwidth_gb: preview.bandwidth_gb,
                os_name: preview.os_name,
                os_version: preview.os_version,
                init_system: None,
                ssh_user: None,
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: None,
                purchase_date: Some(preview.created),
                renewal_date: None,
                billing_period: None,
                monthly_cost: None,
                currency: None,
                status: Some(preview.status),
                tags: preview.tags,
                notes: Some("Imported via Linode wizard".to_string()),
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

    link_dns_for_linode_account_servers(pool, linode_account_id)
        .await
        .map_err(|error| error.to_string())?;

    fill_geolocation_for_linode_account_servers(pool, linode_account_id)
        .await
        .map_err(|error| error.to_string())?;

    Ok(summary)
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    linode_account_id: Option<String>,
}

#[derive(Debug, Clone)]
struct MappedInstanceFields {
    name: String,
    hostname: Option<String>,
    ipv4: Option<String>,
    ipv6: Option<String>,
    region: String,
    country_code: Option<String>,
    server_type: String,
    cpu_cores: Option<i64>,
    ram_gb: Option<i64>,
    storage_gb: Option<i64>,
    bandwidth_gb: Option<i64>,
    os_name: Option<String>,
    os_version: Option<String>,
    created: String,
    status: String,
    tags: Option<String>,
}

async fn load_existing_servers(
    pool: &SqlitePool,
) -> Result<std::collections::HashMap<String, ExistingServer>, String> {
    let rows = sqlx::query("SELECT id, linode_instance_id, linode_account_id FROM servers")
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut map = std::collections::HashMap::new();
    for row in rows {
        let instance_id: Option<String> = row.get("linode_instance_id");
        let Some(instance_id) = instance_id else {
            continue;
        };
        map.insert(
            instance_id,
            ExistingServer {
                id: row.get("id"),
                linode_account_id: row.get("linode_account_id"),
            },
        );
    }
    Ok(map)
}

fn merge_country_code(
    region_country: Option<String>,
    geo: &Option<IpGeolocation>,
) -> Option<String> {
    region_country.or_else(|| geo.as_ref().and_then(|value| value.country_code.clone()))
}

fn server_belongs_to_account(server: &ExistingServer, linode_account_id: &str) -> bool {
    server
        .linode_account_id
        .as_deref()
        .map(|value| value == linode_account_id)
        .unwrap_or(true)
}

fn map_instance_fields(instance: &LinodeInstance) -> MappedInstanceFields {
    let (os_name, os_version) = super::client::parse_image(instance.image.as_deref());
    MappedInstanceFields {
        name: instance.label.clone(),
        hostname: instance.ipv4.first().cloned(),
        ipv4: instance.ipv4.first().cloned(),
        ipv6: super::client::ipv6_address(instance.ipv6.as_deref()),
        region: instance.region.clone(),
        country_code: server_region_country(&instance.region),
        server_type: instance.instance_type.clone(),
        cpu_cores: Some(instance.specs.vcpus),
        ram_gb: Some((instance.specs.memory + 1023) / 1024),
        storage_gb: Some((instance.specs.disk + 1023) / 1024),
        bandwidth_gb: Some(instance.specs.transfer),
        os_name,
        os_version,
        created: instance.created.clone(),
        status: crate::server_status::from_linode(&instance.status),
        tags: server_tags_csv(&instance.tags),
    }
}
