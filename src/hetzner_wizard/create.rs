use sqlx::{Row, SqlitePool};

use crate::account_project::link_server_to_account_project;
use crate::dns_server_link::link_dns_for_hetzner_account_servers;
use crate::entities::hetzner_account;
use crate::entities::server::{self, CreateServer};
use crate::error::{AppError, AppResult};
use crate::ip_geolocation::{fill_geolocation_for_hetzner_account_servers, IpGeolocationCache};
use crate::server_status;

use super::client::{
    labels_from_tags, normalize_server_name, parse_image, parse_price_gross,
    CreateHetznerServerRequest, HetznerApiImage, HetznerApiServerType, HetznerClient,
    HetznerLocation, HetznerSshKey,
};
use super::identity_ssh::{
    default_hetzner_ssh_key_ids, default_ssh_key_label, ensure_identity_ssh_key_on_account,
    resolve_identity_public_key,
};
use super::invoices::sync_invoices_for_account;
use super::preview::resolve_auth;
use super::servers::sync_servers_from_list;

#[derive(Debug, serde::Serialize)]
pub struct HetznerSshKeysResponse {
    pub default_key_label: String,
    pub default_key_ids: Vec<i64>,
    pub keys: Vec<HetznerSshKey>,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateTypePrice {
    pub hourly: f64,
    pub monthly: f64,
    pub currency: String,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateType {
    pub name: String,
    pub description: String,
    pub category: String,
    pub cores: i64,
    pub memory: f64,
    pub disk: f64,
    pub architecture: String,
    pub deprecated: bool,
    pub price: HetznerCreateTypePrice,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateTypeLocationOffer {
    pub location: String,
    pub available: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub price: Option<HetznerCreateTypePrice>,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateTypeCatalogEntry {
    pub name: String,
    pub description: String,
    pub category: String,
    pub cores: i64,
    pub memory: f64,
    pub disk: f64,
    pub architecture: String,
    pub deprecated: bool,
    pub locations: Vec<HetznerCreateTypeLocationOffer>,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateTypeCatalog {
    pub locations: Vec<HetznerLocation>,
    pub plans: Vec<HetznerCreateTypeCatalogEntry>,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateLabel {
    pub label: String,
}

#[derive(Debug, serde::Serialize)]
pub struct HetznerCreateImage {
    pub name: String,
    pub description: String,
    pub os_flavor: String,
    pub os_version: Option<String>,
    pub architecture: String,
}

#[derive(Debug, serde::Serialize)]
pub struct CreateServerResponse {
    pub hetzner_server_id: String,
    pub server_id: String,
    pub label: String,
    pub status: String,
    pub ipv4: Option<String>,
}

#[derive(Debug, serde::Deserialize)]
pub struct CreateServerBody {
    pub location: String,
    pub server_type: String,
    pub name: String,
    pub image: String,
    #[serde(default)]
    pub authorized_ssh_key_ids: Vec<i64>,
    #[serde(default)]
    pub labels: Vec<String>,
}

pub fn is_create_linux_image(image: &HetznerApiImage) -> bool {
    if image.image_type != "system" || image.status != "available" {
        return false;
    }
    if image.deprecated.is_some() {
        return false;
    }
    let name = image.name.as_deref().unwrap_or("").trim();
    !name.is_empty()
}

pub fn is_type_available_in_location(server_type: &HetznerApiServerType, location: &str) -> bool {
    if server_type.deprecated {
        return false;
    }
    server_type
        .locations
        .iter()
        .any(|entry| entry.name == location && entry.available)
}

pub async fn list_locations(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<Vec<HetznerLocation>> {
    let client = client_for_account(pool, account_id).await?;
    let server_types = client.list_server_types().await?;
    let mut locations = client.list_locations().await?;
    locations.retain(|location| {
        server_types
            .iter()
            .any(|server_type| is_type_available_in_location(server_type, &location.name))
    });
    locations.sort_by(|left, right| left.name.cmp(&right.name));
    Ok(locations)
}

pub async fn list_types(
    pool: &SqlitePool,
    account_id: &str,
    location: &str,
) -> AppResult<Vec<HetznerCreateType>> {
    let location = location.trim();
    if location.is_empty() {
        return Err(AppError::BadRequest("location is required".to_string()));
    }

    let client = client_for_account(pool, account_id).await?;
    let pricing = client.pricing().await?;
    let mut types = client.list_server_types().await?;
    types.retain(|server_type| is_type_available_in_location(server_type, location));

    let mut mapped = types
        .into_iter()
        .filter_map(|server_type| map_create_type(&server_type, location, &pricing.currency))
        .collect::<Vec<_>>();

    mapped.sort_by(|left, right| {
        left.price
            .monthly
            .partial_cmp(&right.price.monthly)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    Ok(mapped)
}

pub async fn list_type_catalog(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<HetznerCreateTypeCatalog> {
    let client = client_for_account(pool, account_id).await?;
    let pricing = client.pricing().await?;
    let currency = pricing.currency;
    let locations = list_locations(pool, account_id).await?;
    let server_types = client.list_server_types().await?;

    let mut plans = server_types
        .into_iter()
        .filter(|server_type| !server_type.deprecated)
        .map(|server_type| {
            let location_offers = locations
                .iter()
                .map(|location| {
                    let available = is_type_available_in_location(&server_type, &location.name);
                    let price = if available {
                        map_create_type(&server_type, &location.name, &currency)
                            .map(|entry| entry.price)
                    } else {
                        None
                    };
                    HetznerCreateTypeLocationOffer {
                        location: location.name.clone(),
                        available,
                        price,
                    }
                })
                .collect::<Vec<_>>();

            HetznerCreateTypeCatalogEntry {
                name: server_type.name,
                description: server_type.description,
                category: server_type.category,
                cores: server_type.cores,
                memory: server_type.memory,
                disk: server_type.disk,
                architecture: server_type.architecture,
                deprecated: server_type.deprecated,
                locations: location_offers,
            }
        })
        .collect::<Vec<_>>();

    plans.sort_by(|left, right| {
        catalog_plan_sort_key(left)
            .partial_cmp(&catalog_plan_sort_key(right))
            .unwrap_or(std::cmp::Ordering::Equal)
    });

    Ok(HetznerCreateTypeCatalog { locations, plans })
}

pub async fn list_images(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<Vec<HetznerCreateImage>> {
    let client = client_for_account(pool, account_id).await?;
    let mut images = client.list_images().await?;
    images.retain(is_create_linux_image);

    let mapped = images
        .into_iter()
        .filter_map(map_create_image)
        .collect::<Vec<_>>();
    Ok(dedupe_create_images(mapped))
}

pub async fn list_labels(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<Vec<HetznerCreateLabel>> {
    let client = client_for_account(pool, account_id).await?;
    let servers = client.list_all_servers().await?;
    let mut labels = std::collections::BTreeSet::new();
    for server in servers {
        for key in server.labels.keys() {
            let trimmed = key.as_str().trim();
            if !trimmed.is_empty() {
                labels.insert(trimmed.to_string());
            }
        }
    }
    Ok(labels
        .into_iter()
        .map(|label| HetznerCreateLabel { label })
        .collect())
}

pub async fn list_ssh_keys(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<HetznerSshKeysResponse> {
    let client = client_for_account(pool, account_id).await?;
    let keys = ensure_identity_ssh_key_on_account(pool, &client).await?;
    let identity_pubkey = resolve_identity_public_key(pool).await;
    let default_key_ids = default_hetzner_ssh_key_ids(&keys, identity_pubkey.as_deref());
    Ok(HetznerSshKeysResponse {
        default_key_label: default_ssh_key_label(),
        default_key_ids,
        keys,
    })
}

pub async fn create_server(
    pool: &SqlitePool,
    account_id: &str,
    body: CreateServerBody,
) -> AppResult<CreateServerResponse> {
    let location = body.location.trim().to_string();
    let server_type = body.server_type.trim().to_string();
    let name = normalize_server_name(&body.name);
    let image = body.image.trim().to_string();

    if location.is_empty() {
        return Err(AppError::BadRequest("location is required".to_string()));
    }
    if server_type.is_empty() {
        return Err(AppError::BadRequest("server_type is required".to_string()));
    }
    if name.is_empty() {
        return Err(AppError::BadRequest("name is required".to_string()));
    }
    if image.is_empty() {
        return Err(AppError::BadRequest("image is required".to_string()));
    }

    let client = client_for_account(pool, account_id).await?;
    let ssh_keys = ensure_identity_ssh_key_on_account(pool, &client).await?;
    let identity_pubkey = resolve_identity_public_key(pool).await;
    let default_key_ids = default_hetzner_ssh_key_ids(&ssh_keys, identity_pubkey.as_deref());
    let mut authorized_key_ids = body.authorized_ssh_key_ids.clone();
    for key_id in default_key_ids {
        if !authorized_key_ids.contains(&key_id) {
            authorized_key_ids.push(key_id);
        }
    }

    if authorized_key_ids.is_empty() {
        return Err(AppError::BadRequest(
            "At least one SSH key is required for Hetzner server creation".to_string(),
        ));
    }

    let available_locations = list_locations(pool, account_id).await?;
    if !available_locations
        .iter()
        .any(|candidate| candidate.name == location)
    {
        return Err(AppError::BadRequest(format!(
            "Location \"{location}\" does not support Hetzner creation. Choose another location."
        )));
    }

    let available_types = list_types(pool, account_id, &location).await?;
    if !available_types
        .iter()
        .any(|candidate| candidate.name == server_type)
    {
        return Err(AppError::BadRequest(format!(
            "Server type \"{server_type}\" is not available in {location}"
        )));
    }

    if !authorized_key_ids
        .iter()
        .all(|key_id| ssh_keys.iter().any(|key| key.id == *key_id))
    {
        return Err(AppError::BadRequest(
            "None of the selected SSH keys were found on this Hetzner account".to_string(),
        ));
    }

    let label_tags = body
        .labels
        .into_iter()
        .map(|tag| tag.trim().to_string())
        .filter(|tag| !tag.is_empty())
        .collect::<Vec<_>>();
    let labels = labels_from_tags(&label_tags);
    let labels = if labels.is_empty() {
        None
    } else {
        Some(labels)
    };

    let hetzner_server = client
        .create_server(CreateHetznerServerRequest {
            name: name.clone(),
            server_type,
            image,
            location,
            ssh_keys: Some(authorized_key_ids),
            labels,
            start_after_create: Some(true),
        })
        .await?;

    let pricing = client.pricing().await.ok();
    let summary = sync_servers_from_list(
        pool,
        account_id,
        std::slice::from_ref(&hetzner_server),
        pricing.as_ref(),
        false,
    )
    .await
    .map_err(AppError::BadRequest)?;

    if summary.servers_created == 0 {
        let (os_name, os_version) = parse_image(hetzner_server.image.as_ref());
        let mut geo_cache = IpGeolocationCache::new();
        let geo = geo_cache
            .lookup_ipv4(
                hetzner_server
                    .public_net
                    .ipv4
                    .as_ref()
                    .map(|value| value.ip.as_str()),
            )
            .await
            .ok()
            .flatten();

        let monthly_cost = pricing.as_ref().and_then(|value| {
            super::client::monthly_price_for_server(
                value,
                &hetzner_server.server_type.name,
                &hetzner_server.location.name,
            )
        });

        let created = server::create(
            pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: Some(account_id.to_string()),
                hetzner_server_id: Some(hetzner_server.id.to_string()),
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: hetzner_server.name.clone(),
                hostname: hetzner_server
                    .public_net
                    .ipv4
                    .as_ref()
                    .map(|value| value.ip.clone()),
                ipv4: hetzner_server
                    .public_net
                    .ipv4
                    .as_ref()
                    .map(|value| value.ip.clone()),
                ipv6: super::client::ipv6_address(
                    hetzner_server
                        .public_net
                        .ipv6
                        .as_ref()
                        .map(|value| value.ip.as_str()),
                ),
                region: Some(hetzner_server.location.name.clone()),
                country_code: Some(hetzner_server.location.country.clone()),
                latitude: geo.as_ref().map(|value| value.latitude),
                longitude: geo.as_ref().map(|value| value.longitude),
                server_type: Some(hetzner_server.server_type.name.clone()),
                cpu_cores: Some(hetzner_server.server_type.cores),
                ram_gb: Some(super::client::memory_gb(hetzner_server.server_type.memory)),
                storage_gb: Some(super::client::storage_gb(hetzner_server.server_type.disk)),
                bandwidth_gb: super::client::included_traffic_gb(hetzner_server.included_traffic),
                os_name,
                os_version,
                init_system: None,
                ssh_user: Some("root".to_string()),
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: None,
                purchase_date: Some(hetzner_server.created.clone()),
                renewal_date: None,
                billing_period: None,
                monthly_cost: monthly_cost.as_ref().map(|(amount, _)| *amount),
                currency: monthly_cost.map(|(_, currency)| currency),
                status: Some(server_status::from_hetzner(&hetzner_server.status)),
                tags: super::client::server_labels_csv(&hetzner_server.labels),
                notes: Some("Created via SelfOS Hetzner wizard".to_string()),
                last_backup_at: None,
            },
        )
        .await?;

        link_dns_for_hetzner_account_servers(pool, account_id)
            .await
            .map_err(|error| AppError::BadRequest(error.to_string()))?;
        fill_geolocation_for_hetzner_account_servers(pool, account_id)
            .await
            .map_err(|error| AppError::BadRequest(error.to_string()))?;

        let account = hetzner_account::find_by_id(pool, account_id).await?;
        link_server_to_account_project(pool, account.project_id, &created.id).await?;

        let _ = sync_invoices_for_account(pool, account_id, &client).await;

        return Ok(CreateServerResponse {
            hetzner_server_id: hetzner_server.id.to_string(),
            server_id: created.id,
            label: created.name,
            status: created.status,
            ipv4: created.ipv4,
        });
    }

    let row = sqlx::query(
        "SELECT id, name, status, ipv4 FROM servers WHERE hetzner_server_id = ? LIMIT 1",
    )
    .bind(hetzner_server.id.to_string())
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| {
        AppError::BadRequest(
            "Hetzner server was created but no server record was found".to_string(),
        )
    })?;

    let _ = sync_invoices_for_account(pool, account_id, &client).await;

    Ok(CreateServerResponse {
        hetzner_server_id: hetzner_server.id.to_string(),
        server_id: row.get("id"),
        label: row.get("name"),
        status: row.get("status"),
        ipv4: row.get("ipv4"),
    })
}

fn catalog_plan_sort_key(plan: &HetznerCreateTypeCatalogEntry) -> f64 {
    plan.locations
        .iter()
        .filter_map(|offer| {
            if offer.available {
                offer.price.as_ref().map(|price| price.monthly)
            } else {
                None
            }
        })
        .min_by(|left, right| left.partial_cmp(right).unwrap_or(std::cmp::Ordering::Equal))
        .unwrap_or(f64::MAX)
}

fn map_create_type(
    server_type: &HetznerApiServerType,
    location: &str,
    currency: &str,
) -> Option<HetznerCreateType> {
    let price = server_type
        .prices
        .iter()
        .find(|entry| entry.location == location)
        .or_else(|| server_type.prices.first())?;
    let hourly = parse_price_gross(&price.price_hourly)?;
    let monthly = parse_price_gross(&price.price_monthly)?;

    Some(HetznerCreateType {
        name: server_type.name.clone(),
        description: server_type.description.clone(),
        category: server_type.category.clone(),
        cores: server_type.cores,
        memory: server_type.memory,
        disk: server_type.disk,
        architecture: server_type.architecture.clone(),
        deprecated: server_type.deprecated,
        price: HetznerCreateTypePrice {
            hourly,
            monthly,
            currency: currency.to_string(),
        },
    })
}

fn image_architecture_rank(architecture: &str) -> u8 {
    match architecture.trim().to_lowercase().as_str() {
        "x86" | "x86_64" => 0,
        _ => 1,
    }
}

fn dedupe_create_images(images: Vec<HetznerCreateImage>) -> Vec<HetznerCreateImage> {
    let mut by_name = std::collections::BTreeMap::<String, HetznerCreateImage>::new();
    for image in images {
        match by_name.get(&image.name) {
            None => {
                by_name.insert(image.name.clone(), image);
            }
            Some(existing) => {
                if image_architecture_rank(&image.architecture)
                    < image_architecture_rank(&existing.architecture)
                {
                    by_name.insert(image.name.clone(), image);
                }
            }
        }
    }
    let mut deduped = by_name.into_values().collect::<Vec<_>>();
    deduped.sort_by(|left, right| left.description.cmp(&right.description));
    deduped
}

fn map_create_image(image: HetznerApiImage) -> Option<HetznerCreateImage> {
    let name = image.name?.trim().to_string();
    if name.is_empty() {
        return None;
    }
    Some(HetznerCreateImage {
        name,
        description: image.description,
        os_flavor: image.os_flavor,
        os_version: image.os_version,
        architecture: image.architecture,
    })
}

async fn client_for_account(pool: &SqlitePool, account_id: &str) -> AppResult<HetznerClient> {
    let auth = resolve_auth(pool, Some(account_id), None).await?;
    Ok(HetznerClient::new(auth))
}

#[cfg(test)]
mod tests {
    use super::super::client::HetznerApiImage;
    use super::super::client::HetznerApiServerType;
    use super::super::client::HetznerServerTypeLocation;
    use super::HetznerCreateImage;
    use super::{dedupe_create_images, is_create_linux_image, is_type_available_in_location};

    #[test]
    fn create_linux_image_requires_available_system_image() {
        let image = HetznerApiImage {
            name: Some("ubuntu-24.04".to_string()),
            description: "Ubuntu 24.04".to_string(),
            status: "available".to_string(),
            image_type: "system".to_string(),
            os_flavor: "ubuntu".to_string(),
            os_version: Some("24.04".to_string()),
            architecture: "x86".to_string(),
            deprecated: None,
        };
        assert!(is_create_linux_image(&image));
    }

    #[test]
    fn dedupe_create_images_prefers_x86_for_same_name() {
        let deduped = dedupe_create_images(vec![
            HetznerCreateImage {
                name: "ubuntu-24.04".to_string(),
                description: "Ubuntu 24.04".to_string(),
                os_flavor: "ubuntu".to_string(),
                os_version: Some("24.04".to_string()),
                architecture: "arm".to_string(),
            },
            HetznerCreateImage {
                name: "ubuntu-24.04".to_string(),
                description: "Ubuntu 24.04".to_string(),
                os_flavor: "ubuntu".to_string(),
                os_version: Some("24.04".to_string()),
                architecture: "x86".to_string(),
            },
        ]);
        assert_eq!(deduped.len(), 1);
        assert_eq!(deduped[0].architecture, "x86");
    }

    #[test]
    fn create_type_requires_available_location() {
        let server_type = HetznerApiServerType {
            name: "cx22".to_string(),
            description: "CX22".to_string(),
            category: "shared".to_string(),
            cores: 2,
            memory: 4096.0,
            disk: 40.0,
            architecture: "x86".to_string(),
            deprecated: false,
            prices: vec![],
            locations: vec![HetznerServerTypeLocation {
                name: "fsn1".to_string(),
                available: true,
            }],
        };
        assert!(is_type_available_in_location(&server_type, "fsn1"));
        assert!(!is_type_available_in_location(&server_type, "hel1"));
    }
}
