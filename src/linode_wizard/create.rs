use std::collections::HashMap;
use std::sync::LazyLock;
use std::time::{Duration, Instant};

use futures_util::stream::{self, StreamExt};
use sqlx::{Row, SqlitePool};
use tokio::sync::Mutex;

use rand::RngExt;

use crate::account_project::link_server_to_account_project;
use crate::dns_server_link::link_dns_for_linode_account_servers;
use crate::entities::linode_account;
use crate::entities::server::{self, CreateServer, UpdateServer};
use crate::entities::server_access::{self, CreateServerAccess, ServerAccessListParams};
use crate::error::{AppError, AppResult};
use crate::ip_geolocation::{fill_geolocation_for_linode_account_servers, IpGeolocationCache};
use crate::me_person::ensure_me_person;
use crate::server_status;

use super::client::{
    CreateLinodeInstanceRequest, LinodeClient, LinodeImage, LinodeRegion, LinodeSshKey, LinodeTag,
    LinodeType,
};
use super::identity_ssh::{
    default_linode_ssh_key_ids, default_ssh_key_label, ensure_all_ssh_keys_on_account,
    ensure_identity_ssh_key_on_account, ensure_person_keys_on_linode_account,
    find_person_key_for_linode_key, load_me_person_keys, managed_key_statuses,
    resolve_identity_public_key, LinodeManagedKeyStatus,
};
use super::preview::resolve_auth;
use super::servers::sync_servers_from_instances;

#[derive(Debug, serde::Serialize)]
pub struct LinodeSshKeysResponse {
    pub me_person_id: String,
    pub me_person_name: String,
    pub me_has_keys: bool,
    pub default_key_label: String,
    pub default_key_ids: Vec<i64>,
    pub keys: Vec<LinodeSshKey>,
    pub managed_keys: Vec<LinodeManagedKeyStatus>,
}

#[derive(Debug, serde::Serialize)]
pub struct CreateInstanceResponse {
    pub linode_instance_id: String,
    pub server_id: String,
    pub label: String,
    pub status: String,
    pub ipv4: Option<String>,
    pub server_access_granted: usize,
}

#[derive(Debug, serde::Deserialize)]
pub struct CreateInstanceBody {
    pub region: String,
    pub instance_type: String,
    pub label: String,
    pub image: String,
    #[serde(default)]
    pub root_pass: Option<String>,
    #[serde(default)]
    pub authorized_ssh_key_ids: Vec<i64>,
    #[serde(default)]
    pub tags: Vec<String>,
}

fn region_site_supports_linode_create(site_type: Option<&str>) -> bool {
    matches!(
        site_type.map(str::trim).filter(|value| !value.is_empty()),
        None | Some("core")
    )
}

pub fn is_create_region(region: &LinodeRegion) -> bool {
    region
        .status
        .as_deref()
        .is_some_and(|status| status.eq_ignore_ascii_case("ok"))
        && region_site_supports_linode_create(region.site_type.as_deref())
        && region
            .capabilities
            .iter()
            .any(|capability| capability == "Linodes")
}

const REGION_PLAN_CHECK_CONCURRENCY: usize = 10;
const LINODE_CREATE_CATALOG_CACHE_TTL: Duration = Duration::from_secs(24 * 60 * 60);

static CREATABLE_REGIONS_CACHE: LazyLock<Mutex<HashMap<String, CachedCreatableRegions>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

static REGION_TYPES_CACHE: LazyLock<Mutex<HashMap<String, CachedRegionTypes>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

#[derive(Debug, Clone)]
struct CachedCreatableRegions {
    regions: Vec<LinodeRegion>,
    fetched_at: Instant,
}

#[derive(Debug, Clone)]
struct CachedRegionTypes {
    types: Vec<LinodeType>,
    fetched_at: Instant,
}

fn region_types_cache_key(account_id: &str, region: &str) -> String {
    format!("{account_id}:{}", region.trim())
}

fn filter_and_sort_types(mut types: Vec<LinodeType>) -> Vec<LinodeType> {
    for plan in &mut types {
        plan.normalize_price();
    }
    types.retain(|plan| !plan.deprecated);
    types.sort_by(|left, right| {
        left.price
            .monthly
            .partial_cmp(&right.price.monthly)
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    types
}

fn is_types_region_unavailable_error(error: &AppError) -> bool {
    match error {
        AppError::BadRequest(message) => {
            let lower = message.to_lowercase();
            if lower.contains("invalid token") || lower.contains("not authorized") {
                return false;
            }
            lower.contains("resource creation in this region is currently restricted")
                || lower.contains("currently restricted")
                || (lower.contains("http 400") && lower.contains("region"))
        }
        _ => false,
    }
}

fn is_region_restricted_error(error: &AppError) -> bool {
    is_types_region_unavailable_error(error)
}

async fn read_cached_region_types(account_id: &str, region: &str) -> Option<Vec<LinodeType>> {
    let key = region_types_cache_key(account_id, region);
    let cache = REGION_TYPES_CACHE.lock().await;
    cache.get(&key).and_then(|entry| {
        if entry.fetched_at.elapsed() < LINODE_CREATE_CATALOG_CACHE_TTL {
            Some(entry.types.clone())
        } else {
            None
        }
    })
}

async fn store_cached_region_types(account_id: &str, region: &str, types: Vec<LinodeType>) {
    let key = region_types_cache_key(account_id, region);
    let mut cache = REGION_TYPES_CACHE.lock().await;
    cache.insert(
        key,
        CachedRegionTypes {
            types,
            fetched_at: Instant::now(),
        },
    );
}

async fn invalidate_cached_region_types_for_account(account_id: &str) {
    let mut cache = REGION_TYPES_CACHE.lock().await;
    let prefix = format!("{account_id}:");
    cache.retain(|key, _| !key.starts_with(&prefix));
}

async fn fetch_types_for_region(
    pool: &SqlitePool,
    account_id: &str,
    region: &str,
) -> AppResult<Vec<LinodeType>> {
    if let Some(cached) = read_cached_region_types(account_id, region).await {
        return Ok(cached);
    }

    let client = client_for_account(pool, account_id).await?;
    let types = match client.list_types(Some(region)).await {
        Ok(types) => filter_and_sort_types(types),
        Err(err) if is_types_region_unavailable_error(&err) => Vec::new(),
        Err(err) => return Err(err),
    };
    store_cached_region_types(account_id, region, types.clone()).await;
    Ok(types)
}

async fn region_has_creatable_plans(pool: &SqlitePool, account_id: &str, region_id: &str) -> bool {
    match fetch_types_for_region(pool, account_id, region_id).await {
        Ok(types) => !types.is_empty(),
        Err(_) => false,
    }
}

async fn regions_with_creatable_plans(
    pool: &SqlitePool,
    account_id: &str,
    candidates: Vec<LinodeRegion>,
) -> Vec<LinodeRegion> {
    let mut checked = stream::iter(candidates)
        .map(|region| {
            let pool = pool.clone();
            let account_id = account_id.to_string();
            let region_id = region.id.clone();
            async move {
                let available = region_has_creatable_plans(&pool, &account_id, &region_id).await;
                (region, available)
            }
        })
        .buffer_unordered(REGION_PLAN_CHECK_CONCURRENCY)
        .collect::<Vec<_>>()
        .await;

    checked.retain(|(_, available)| *available);
    let mut creatable = checked
        .into_iter()
        .map(|(region, _)| region)
        .collect::<Vec<_>>();
    creatable.sort_by(|left, right| left.id.cmp(&right.id));
    creatable
}

async fn read_cached_creatable_regions(account_id: &str) -> Option<Vec<LinodeRegion>> {
    let cache = CREATABLE_REGIONS_CACHE.lock().await;
    cache.get(account_id).and_then(|entry| {
        if entry.fetched_at.elapsed() < LINODE_CREATE_CATALOG_CACHE_TTL {
            Some(entry.regions.clone())
        } else {
            None
        }
    })
}

async fn store_cached_creatable_regions(account_id: &str, regions: Vec<LinodeRegion>) {
    let mut cache = CREATABLE_REGIONS_CACHE.lock().await;
    cache.insert(
        account_id.to_string(),
        CachedCreatableRegions {
            regions,
            fetched_at: Instant::now(),
        },
    );
}

async fn invalidate_cached_creatable_regions(account_id: &str) {
    let mut cache = CREATABLE_REGIONS_CACHE.lock().await;
    cache.remove(account_id);
    invalidate_cached_region_types_for_account(account_id).await;
}

pub fn is_create_linux_image(image: &LinodeImage) -> bool {
    if image.deprecated || !image.id.starts_with("linode/") {
        return false;
    }

    // Cloud Manager's "Linux Distribution" step — exclude Windows stacks.
    if image.id.starts_with("linode/windows") {
        return false;
    }

    // Official Linode images are public; only drop when explicitly private.
    !matches!(image.is_public, Some(false))
}

pub async fn list_regions(pool: &SqlitePool, account_id: &str) -> AppResult<Vec<LinodeRegion>> {
    if let Some(cached) = read_cached_creatable_regions(account_id).await {
        return Ok(cached);
    }

    let client = client_for_account(pool, account_id).await?;
    let regions = client.list_regions().await?;
    let candidates: Vec<_> = regions.into_iter().filter(is_create_region).collect();
    let creatable = regions_with_creatable_plans(pool, account_id, candidates).await;
    // Only cache non-empty catalogs so a transient API parse/rate-limit failure
    // cannot pin an empty region list for the full TTL.
    if !creatable.is_empty() {
        store_cached_creatable_regions(account_id, creatable.clone()).await;
    }
    Ok(creatable)
}

pub async fn list_types(
    pool: &SqlitePool,
    account_id: &str,
    region: &str,
) -> AppResult<Vec<LinodeType>> {
    fetch_types_for_region(pool, account_id, region).await
}

pub async fn list_images(pool: &SqlitePool, account_id: &str) -> AppResult<Vec<LinodeImage>> {
    let client = client_for_account(pool, account_id).await?;
    let mut images = client.list_images().await?;
    images.retain(is_create_linux_image);
    images.sort_by(|left, right| left.label.cmp(&right.label));
    Ok(images)
}

fn generate_root_password() -> String {
    const UPPER: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ";
    const LOWER: &[u8] = b"abcdefghijkmnopqrstuvwxyz";
    const DIGITS: &[u8] = b"23456789";
    const SYMBOLS: &[u8] = b"!@#$%^&*-_+=";
    const ALL: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_+=";

    let mut rng = rand::rng();
    let mut password = vec![
        UPPER[rng.random_range(0..UPPER.len())] as char,
        LOWER[rng.random_range(0..LOWER.len())] as char,
        DIGITS[rng.random_range(0..DIGITS.len())] as char,
        SYMBOLS[rng.random_range(0..SYMBOLS.len())] as char,
    ];
    password.extend((0..16).map(|_| ALL[rng.random_range(0..ALL.len())] as char));
    password.into_iter().collect()
}

async fn build_ssh_keys_response(
    pool: &SqlitePool,
    keys: Vec<LinodeSshKey>,
) -> AppResult<LinodeSshKeysResponse> {
    let me = ensure_me_person(pool).await?;
    let person_keys = load_me_person_keys(pool).await?;
    let managed_keys = managed_key_statuses(&person_keys, &keys);
    let me_has_keys = !managed_keys.is_empty()
        || person_keys.iter().any(|row| {
            super::identity_ssh::person_key_has_uploadable_material(row)
                || row
                    .key_name
                    .as_deref()
                    .is_some_and(|value| !value.trim().is_empty())
        });
    let identity_pubkey = resolve_identity_public_key(pool).await;
    let default_key_ids =
        default_linode_ssh_key_ids(&keys, identity_pubkey.as_deref(), &person_keys);
    Ok(LinodeSshKeysResponse {
        me_person_id: me.id,
        me_person_name: me.full_name,
        me_has_keys,
        default_key_label: default_ssh_key_label(),
        default_key_ids,
        keys,
        managed_keys,
    })
}

pub async fn list_ssh_keys(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<LinodeSshKeysResponse> {
    let client = client_for_account(pool, account_id).await?;
    let keys = ensure_identity_ssh_key_on_account(pool, &client).await?;
    build_ssh_keys_response(pool, keys).await
}

pub async fn sync_managed_ssh_keys(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<LinodeSshKeysResponse> {
    let client = client_for_account(pool, account_id).await?;
    let mut keys = ensure_identity_ssh_key_on_account(pool, &client).await?;
    ensure_person_keys_on_linode_account(pool, &client, &mut keys).await?;
    build_ssh_keys_response(pool, keys).await
}

async fn grant_me_root_password_access(
    pool: &SqlitePool,
    server_id: &str,
    me_person_id: &str,
    root_pass: &str,
) -> AppResult<()> {
    let existing = server_access::list(
        pool,
        &ServerAccessListParams {
            server_id: Some(server_id.to_string()),
            person_id: Some(me_person_id.to_string()),
        },
    )
    .await?;

    if let Some(row) = existing
        .into_iter()
        .find(|row| row.access_method == "password")
    {
        server_access::update(
            pool,
            &row.id,
            crate::entities::server_access::UpdateServerAccess {
                username: Some("root".to_string()),
                password_hash: Some(root_pass.to_string()),
                notes: Some("Root password from Linode create wizard".to_string()),
                ..Default::default()
            },
        )
        .await?;
        return Ok(());
    }

    server_access::create(
        pool,
        CreateServerAccess {
            server_id: server_id.to_string(),
            person_id: me_person_id.to_string(),
            key_id: None,
            username: Some("root".to_string()),
            password_hash: Some(root_pass.to_string()),
            access_method: Some("password".to_string()),
            access_type: None,
            granted_at: None,
            expires_at: None,
            notes: Some("Root password from Linode create wizard".to_string()),
        },
    )
    .await?;
    Ok(())
}

async fn grant_server_access_for_authorized_keys(
    pool: &SqlitePool,
    server_id: &str,
    me_person_id: &str,
    ssh_keys: &[LinodeSshKey],
    authorized_key_ids: &[i64],
) -> AppResult<usize> {
    if authorized_key_ids.is_empty() {
        return Ok(0);
    }

    let person_keys = load_me_person_keys(pool).await?;
    let mut granted = 0usize;

    for key_id in authorized_key_ids {
        let Some(linode_key) = ssh_keys.iter().find(|key| key.id == *key_id) else {
            continue;
        };
        let Some(person_key) = find_person_key_for_linode_key(&person_keys, linode_key) else {
            continue;
        };
        if person_key.person_id != me_person_id {
            continue;
        }

        let existing = server_access::list(
            pool,
            &ServerAccessListParams {
                server_id: Some(server_id.to_string()),
                person_id: Some(me_person_id.to_string()),
            },
        )
        .await?;

        if let Some(row) = existing
            .into_iter()
            .find(|row| row.access_method == "ssh_key")
        {
            server_access::update(
                pool,
                &row.id,
                crate::entities::server_access::UpdateServerAccess {
                    key_id: Some(person_key.id.clone()),
                    username: Some("root".to_string()),
                    notes: Some("SSH key from Linode create wizard".to_string()),
                    ..Default::default()
                },
            )
            .await?;
        } else {
            server_access::create(
                pool,
                CreateServerAccess {
                    server_id: server_id.to_string(),
                    person_id: me_person_id.to_string(),
                    key_id: Some(person_key.id.clone()),
                    username: Some("root".to_string()),
                    password_hash: None,
                    access_method: Some("ssh_key".to_string()),
                    access_type: None,
                    granted_at: None,
                    expires_at: None,
                    notes: Some("SSH key from Linode create wizard".to_string()),
                },
            )
            .await?;
        }
        granted += 1;
        break;
    }

    Ok(granted)
}

async fn persist_root_password_on_server(
    pool: &SqlitePool,
    server_id: &str,
    root_pass: &str,
) -> AppResult<()> {
    server::update(
        pool,
        server_id,
        UpdateServer {
            ssh_password_hash: Some(root_pass.to_string()),
            ..Default::default()
        },
    )
    .await?;
    Ok(())
}

async fn finalize_created_server_access(
    pool: &SqlitePool,
    server_id: &str,
    ssh_keys: &[LinodeSshKey],
    authorized_key_ids: &[i64],
    root_pass: &str,
) -> AppResult<usize> {
    let me = ensure_me_person(pool).await?;
    persist_root_password_on_server(pool, server_id, root_pass).await?;
    grant_me_root_password_access(pool, server_id, &me.id, root_pass).await?;
    let key_access_granted = grant_server_access_for_authorized_keys(
        pool,
        server_id,
        &me.id,
        ssh_keys,
        authorized_key_ids,
    )
    .await?;
    Ok(1 + key_access_granted)
}

pub async fn list_tags(pool: &SqlitePool, account_id: &str) -> AppResult<Vec<LinodeTag>> {
    let client = client_for_account(pool, account_id).await?;
    let mut tags = client.list_tags().await?;
    tags.sort_by(|left, right| left.label.cmp(&right.label));
    Ok(tags)
}

pub async fn create_instance(
    pool: &SqlitePool,
    account_id: &str,
    body: CreateInstanceBody,
) -> AppResult<CreateInstanceResponse> {
    let region = body.region.trim().to_string();
    let instance_type = body.instance_type.trim().to_string();
    let label = body.label.trim().to_string();
    let image = body.image.trim().to_string();

    if region.is_empty() {
        return Err(AppError::BadRequest("region is required".to_string()));
    }
    if instance_type.is_empty() {
        return Err(AppError::BadRequest(
            "instance_type is required".to_string(),
        ));
    }
    if label.is_empty() {
        return Err(AppError::BadRequest("label is required".to_string()));
    }
    if image.is_empty() {
        return Err(AppError::BadRequest("image is required".to_string()));
    }

    let root_pass = body
        .root_pass
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .unwrap_or_else(generate_root_password);

    let client = client_for_account(pool, account_id).await?;
    let ssh_keys = ensure_all_ssh_keys_on_account(pool, &client).await?;
    let me_person_keys = load_me_person_keys(pool).await?;
    let identity_pubkey = resolve_identity_public_key(pool).await;
    let default_key_ids =
        default_linode_ssh_key_ids(&ssh_keys, identity_pubkey.as_deref(), &me_person_keys);
    let mut authorized_key_ids = body.authorized_ssh_key_ids.clone();
    for key_id in default_key_ids {
        if !authorized_key_ids.contains(&key_id) {
            authorized_key_ids.push(key_id);
        }
    }

    if authorized_key_ids.is_empty() {
        return Err(AppError::BadRequest(
            "Me has no SSH keys on this Linode account yet. Create a managed key for Me, add it to Linode, then retry.".to_string(),
        ));
    }

    let available_regions = list_regions(pool, account_id).await?;
    if !available_regions
        .iter()
        .any(|candidate| candidate.id == region)
    {
        return Err(AppError::BadRequest(format!(
            "Region \"{region}\" does not support Linode creation. Choose another region."
        )));
    }

    let authorized_keys = authorized_key_ids
        .iter()
        .filter_map(|key_id| {
            ssh_keys
                .iter()
                .find(|key| key.id == *key_id)
                .map(|key| key.ssh_key.clone())
        })
        .collect::<Vec<_>>();

    if !authorized_key_ids.is_empty() && authorized_keys.is_empty() {
        return Err(AppError::BadRequest(
            "None of the selected SSH keys were found on this Linode account".to_string(),
        ));
    }

    let tags = body
        .tags
        .into_iter()
        .map(|tag| tag.trim().to_string())
        .filter(|tag| !tag.is_empty())
        .collect::<Vec<_>>();

    let instance = match client
        .create_instance(CreateLinodeInstanceRequest {
            region: region.clone(),
            instance_type,
            label: label.clone(),
            image,
            root_pass: Some(root_pass.clone()),
            authorized_keys: if authorized_keys.is_empty() {
                None
            } else {
                Some(authorized_keys)
            },
            tags: if tags.is_empty() { None } else { Some(tags) },
        })
        .await
    {
        Ok(instance) => instance,
        Err(err) if is_region_restricted_error(&err) => {
            invalidate_cached_creatable_regions(account_id).await;
            return Err(err);
        }
        Err(err) => return Err(err),
    };

    let summary =
        sync_servers_from_instances(pool, account_id, std::slice::from_ref(&instance), false)
            .await
            .map_err(AppError::BadRequest)?;

    if summary.servers_created == 0 {
        let (os_name, os_version) = super::client::parse_image(instance.image.as_deref());
        let mut geo_cache = IpGeolocationCache::new();
        let geo = geo_cache
            .lookup_ipv4(instance.ipv4.first().map(String::as_str))
            .await
            .ok()
            .flatten();

        let created = server::create(
            pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: Some(account_id.to_string()),
                linode_instance_id: Some(instance.id.to_string()),
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: instance.label.clone(),
                hostname: instance.ipv4.first().cloned(),
                ipv4: instance.ipv4.first().cloned(),
                ipv6: super::client::ipv6_address(instance.ipv6.as_deref()),
                region: Some(instance.region.clone()),
                country_code: super::client::region_country_code(&instance.region)
                    .or_else(|| geo.as_ref().and_then(|value| value.country_code.clone())),
                latitude: geo.as_ref().map(|value| value.latitude),
                longitude: geo.as_ref().map(|value| value.longitude),
                server_type: Some(instance.instance_type.clone()),
                cpu_cores: Some(instance.specs.vcpus),
                ram_gb: Some((instance.specs.memory + 1023) / 1024),
                storage_gb: Some((instance.specs.disk + 1023) / 1024),
                bandwidth_gb: Some(instance.specs.transfer),
                os_name,
                os_version,
                init_system: None,
                ssh_user: Some("root".to_string()),
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: Some(root_pass.clone()),
                purchase_date: Some(instance.created.clone()),
                renewal_date: None,
                billing_period: None,
                monthly_cost: None,
                currency: None,
                status: Some(server_status::from_linode(&instance.status)),
                tags: if instance.tags.is_empty() {
                    None
                } else {
                    Some(instance.tags.join(","))
                },
                notes: Some("Created via SelfOS Linode wizard".to_string()),
                last_backup_at: None,
            },
        )
        .await?;

        link_dns_for_linode_account_servers(pool, account_id)
            .await
            .map_err(|error| AppError::BadRequest(error.to_string()))?;
        fill_geolocation_for_linode_account_servers(pool, account_id)
            .await
            .map_err(|error| AppError::BadRequest(error.to_string()))?;

        let account = linode_account::find_by_id(pool, account_id).await?;
        link_server_to_account_project(pool, account.project_id, &created.id).await?;

        let server_access_granted = finalize_created_server_access(
            pool,
            &created.id,
            &ssh_keys,
            &authorized_key_ids,
            &root_pass,
        )
        .await?;

        return Ok(CreateInstanceResponse {
            linode_instance_id: instance.id.to_string(),
            server_id: created.id,
            label: created.name,
            status: created.status,
            ipv4: created.ipv4,
            server_access_granted,
        });
    }

    let rows = sqlx::query(
        "SELECT id, name, status, ipv4 FROM servers WHERE linode_instance_id = ? LIMIT 1",
    )
    .bind(instance.id.to_string())
    .fetch_optional(pool)
    .await?;

    let row = rows.ok_or_else(|| {
        AppError::BadRequest(
            "Linode instance was created but no server record was found".to_string(),
        )
    })?;

    let server_id: String = row.get("id");
    let server_access_granted = finalize_created_server_access(
        pool,
        &server_id,
        &ssh_keys,
        &authorized_key_ids,
        &root_pass,
    )
    .await?;

    Ok(CreateInstanceResponse {
        linode_instance_id: instance.id.to_string(),
        server_id,
        label: row.get("name"),
        status: row.get("status"),
        ipv4: row.get("ipv4"),
        server_access_granted,
    })
}

async fn client_for_account(pool: &SqlitePool, account_id: &str) -> AppResult<LinodeClient> {
    let auth = resolve_auth(pool, Some(account_id), None).await?;
    Ok(LinodeClient::new(auth))
}

#[cfg(test)]
mod tests {
    use super::super::client::{LinodeImage, LinodeRegion};
    use super::{is_create_linux_image, is_create_region, is_types_region_unavailable_error};
    use crate::error::AppError;

    #[test]
    fn create_region_includes_core_ok_linode_capability() {
        let region = LinodeRegion {
            id: "us-east".to_string(),
            country: "US".to_string(),
            label: Some("Newark, NJ".to_string()),
            capabilities: vec!["Linodes".to_string(), "Block Storage".to_string()],
            status: Some("ok".to_string()),
            site_type: Some("core".to_string()),
        };
        assert!(is_create_region(&region));
    }

    #[test]
    fn create_region_excludes_unavailable() {
        let region = LinodeRegion {
            id: "us-east".to_string(),
            country: "US".to_string(),
            label: None,
            capabilities: vec!["Linodes".to_string()],
            status: Some("unavailable".to_string()),
            site_type: Some("core".to_string()),
        };
        assert!(!is_create_region(&region));
    }

    #[test]
    fn create_region_excludes_distributed_sites() {
        let region = LinodeRegion {
            id: "au-mel".to_string(),
            country: "AU".to_string(),
            label: Some("Melbourne, AU".to_string()),
            capabilities: vec!["Linodes".to_string()],
            status: Some("ok".to_string()),
            site_type: Some("distributed".to_string()),
        };
        assert!(!is_create_region(&region));
    }

    #[test]
    fn create_region_excludes_missing_ok_status() {
        let region = LinodeRegion {
            id: "us-east".to_string(),
            country: "US".to_string(),
            label: None,
            capabilities: vec!["Linodes".to_string()],
            status: None,
            site_type: Some("core".to_string()),
        };
        assert!(!is_create_region(&region));
    }

    #[test]
    fn create_linux_image_includes_official_distro_without_is_public() {
        let image = LinodeImage {
            id: "linode/ubuntu24.04".to_string(),
            label: "Ubuntu 24.04 LTS".to_string(),
            vendor: Some("Ubuntu".to_string()),
            deprecated: false,
            is_public: None,
        };
        assert!(is_create_linux_image(&image));
    }

    #[test]
    fn types_region_unavailable_matches_restricted_region_errors() {
        assert!(is_types_region_unavailable_error(&AppError::BadRequest(
            "HTTP 400: Resource creation in this region is currently restricted".to_string()
        )));
        assert!(is_types_region_unavailable_error(&AppError::BadRequest(
            "HTTP 400: Region eu-central is currently restricted for this account".to_string()
        )));
        assert!(!is_types_region_unavailable_error(&AppError::BadRequest(
            "HTTP 401: Invalid token".to_string()
        )));
    }

    #[test]
    fn create_linux_image_excludes_windows_and_custom_images() {
        let windows = LinodeImage {
            id: "linode/windows2019".to_string(),
            label: "Windows Server 2019".to_string(),
            vendor: Some("Windows".to_string()),
            deprecated: false,
            is_public: Some(true),
        };
        let custom = LinodeImage {
            id: "private/12345".to_string(),
            label: "My snapshot".to_string(),
            vendor: None,
            deprecated: false,
            is_public: Some(false),
        };
        assert!(!is_create_linux_image(&windows));
        assert!(!is_create_linux_image(&custom));
    }
}
