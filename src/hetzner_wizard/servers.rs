use sqlx::{Row, SqlitePool};

use crate::account_project::link_server_to_account_project;
use crate::dns_server_link::link_dns_for_hetzner_account_servers;
use crate::entities::hetzner_account;
use crate::entities::server::{self, CreateServer, UpdateServer};
use crate::ip_geolocation::{
    fill_geolocation_for_hetzner_account_servers, IpGeolocation, IpGeolocationCache,
};

use super::client::{
    included_traffic_gb, ipv6_address, memory_gb, monthly_price_for_server, parse_image,
    server_labels_csv, storage_gb, HetznerPricing, HetznerServer,
};

#[derive(Debug, Clone, Default)]
pub struct ServerSyncSummary {
    pub servers_created: usize,
    pub servers_updated: usize,
    pub servers_skipped: usize,
}

pub async fn sync_servers_from_list(
    pool: &SqlitePool,
    hetzner_account_id: &str,
    servers: &[HetznerServer],
    pricing: Option<&HetznerPricing>,
    update_existing: bool,
) -> Result<ServerSyncSummary, String> {
    let existing = load_existing_servers(pool).await?;
    let account_project_id = hetzner_account::find_by_id(pool, hetzner_account_id)
        .await
        .ok()
        .and_then(|account| account.project_id);
    let mut summary = ServerSyncSummary::default();
    let mut geo_cache = IpGeolocationCache::new();

    for hetzner_server in servers {
        let server_id = hetzner_server.id.to_string();
        let preview = map_server_fields(hetzner_server, pricing);
        let geo = geo_cache
            .lookup_ipv4(preview.ipv4.as_deref())
            .await
            .map_err(|error| error.to_string())?;

        if let Some(existing_server) = existing.get(&server_id) {
            if !server_belongs_to_account(existing_server, hetzner_account_id) {
                summary.servers_skipped += 1;
                continue;
            }

            if update_existing {
                server::update(
                    pool,
                    &existing_server.id,
                    UpdateServer {
                        hetzner_account_id: Some(hetzner_account_id.to_string()),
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
                        monthly_cost: preview.monthly_cost,
                        currency: preview.currency,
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
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: Some(hetzner_account_id.to_string()),
                hetzner_server_id: Some(server_id),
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
                monthly_cost: preview.monthly_cost,
                currency: preview.currency,
                status: Some(preview.status),
                tags: preview.tags,
                notes: Some("Imported via Hetzner wizard".to_string()),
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

    link_dns_for_hetzner_account_servers(pool, hetzner_account_id)
        .await
        .map_err(|error| error.to_string())?;

    fill_geolocation_for_hetzner_account_servers(pool, hetzner_account_id)
        .await
        .map_err(|error| error.to_string())?;

    Ok(summary)
}

#[derive(Debug, Clone)]
struct ExistingServer {
    id: String,
    hetzner_account_id: Option<String>,
}

#[derive(Debug, Clone)]
struct MappedServerFields {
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
    monthly_cost: Option<f64>,
    currency: Option<String>,
}

async fn load_existing_servers(
    pool: &SqlitePool,
) -> Result<std::collections::HashMap<String, ExistingServer>, String> {
    let rows = sqlx::query("SELECT id, hetzner_server_id, hetzner_account_id FROM servers")
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut map = std::collections::HashMap::new();
    for row in rows {
        let server_id: Option<String> = row.get("hetzner_server_id");
        let Some(server_id) = server_id else {
            continue;
        };
        map.insert(
            server_id,
            ExistingServer {
                id: row.get("id"),
                hetzner_account_id: row.get("hetzner_account_id"),
            },
        );
    }
    Ok(map)
}

fn merge_country_code(
    location_country: Option<String>,
    geo: &Option<IpGeolocation>,
) -> Option<String> {
    location_country.or_else(|| geo.as_ref().and_then(|value| value.country_code.clone()))
}

fn server_belongs_to_account(server: &ExistingServer, hetzner_account_id: &str) -> bool {
    server
        .hetzner_account_id
        .as_deref()
        .map(|value| value == hetzner_account_id)
        .unwrap_or(true)
}

fn map_server_fields(
    server: &HetznerServer,
    pricing: Option<&HetznerPricing>,
) -> MappedServerFields {
    let (os_name, os_version) = parse_image(server.image.as_ref());
    let ipv4 = server
        .public_net
        .ipv4
        .as_ref()
        .map(|value| value.ip.clone());
    let ipv6 = ipv6_address(
        server
            .public_net
            .ipv6
            .as_ref()
            .map(|value| value.ip.as_str()),
    );
    let location = server.location.name.clone();
    let server_type = server.server_type.name.clone();
    let (monthly_cost, currency) = pricing
        .and_then(|value| monthly_price_for_server(value, &server_type, &location))
        .map(|(amount, currency)| (Some(amount), Some(currency)))
        .unwrap_or((None, None));

    MappedServerFields {
        name: server.name.clone(),
        hostname: ipv4.clone(),
        ipv4,
        ipv6,
        region: location,
        country_code: Some(server.location.country.clone()),
        server_type,
        cpu_cores: Some(server.server_type.cores),
        ram_gb: Some(memory_gb(server.server_type.memory)),
        storage_gb: Some(storage_gb(server.server_type.disk)),
        bandwidth_gb: included_traffic_gb(server.included_traffic),
        os_name,
        os_version,
        created: server.created.clone(),
        status: crate::server_status::from_hetzner(&server.status),
        tags: server_labels_csv(&server.labels),
        monthly_cost,
        currency,
    }
}
