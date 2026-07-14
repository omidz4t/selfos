use std::collections::{HashMap, HashSet};

use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

pub const BASE_URL: &str = "https://napi.arvancloud.ir";
pub const IAAS_BASE: &str = "/ecc/v1";
pub const CDN_BASE: &str = "/cdn/4.0";

pub const DEFAULT_REGIONS: &[&str] = &[
    "ir-thr-ba1",
    "ir-tbz-sh1",
    "ir-thr-fr1",
    "ir-thr-si1",
    "eu-west1-a",
];

/// Older datacenter codes still returned by some accounts (terraform-provider-arvan).
pub const LEGACY_REGIONS: &[&str] = &[
    "ir-thr-c1",
    "ir-thr-c2",
    "ir-tbz-dc1",
    "nl-ams-su1",
    "ir-thr-w1",
    "ir-thr-at1",
    "ir-thr-mn1",
];

const WALLET_PATHS: &[&str] = &[
    "/api/v1/wallet",
    "/api/v1/balance",
    "/api/v1/debit/wallet",
    "/api/v1/finance/wallet",
    "/wallet/v1/balance",
    "/wallet/balance",
    "/billing/v1/wallet",
    "/finance/v1/wallet",
    "/account/v1/wallet",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArvanAuth {
    pub api_key: String,
}

impl ArvanAuth {
    pub fn normalized_api_key(&self) -> String {
        normalize_api_key(&self.api_key)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArvanServer {
    pub arvan_server_id: String,
    pub region: String,
    pub server_id: String,
    pub display_name: String,
    pub status: String,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub server_type: Option<String>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_mb: Option<i64>,
    pub flavor_id: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ArvanWalletBalance {
    pub balance_rials: i64,
    pub display: String,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct ArvanRegionQuota {
    pub instances_used: i64,
    pub cores_used: i64,
    pub ram_used_mb: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArvanSize {
    pub id: String,
    pub name: String,
    pub price_per_month: i64,
    pub cpu_count: Option<i64>,
    pub memory_mb: Option<i64>,
    pub disk_gb: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct ErrorResponse {
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    errors: Option<Vec<Vec<String>>>,
}

#[derive(Debug, Deserialize)]
struct ServerAddress {
    addr: String,
    #[serde(default)]
    is_public: bool,
    #[serde(default)]
    version: Option<String>,
    #[serde(default, rename = "type")]
    r#type: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ServerFlavor {
    #[serde(default)]
    id: Option<String>,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    vcpus: Option<i64>,
    #[serde(default)]
    ram: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct ServerImage {
    #[serde(default)]
    os: Option<String>,
    #[serde(default)]
    os_version: Option<String>,
    #[serde(default)]
    name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct DedicatedServerInfo {
    id: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    memory: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct ServerDetail {
    #[serde(deserialize_with = "deserialize_id")]
    id: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    addresses: Option<HashMap<String, Vec<ServerAddress>>>,
    #[serde(default)]
    flavor: Option<ServerFlavor>,
    #[serde(default)]
    image: Option<ServerImage>,
}

#[derive(Debug, Deserialize)]
struct DedicatedServerCount {
    #[serde(default)]
    datacenter: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SizePlan {
    #[serde(default)]
    id: Option<String>,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    price_per_month: Option<i64>,
    #[serde(default)]
    cpu_count: Option<i64>,
    #[serde(default)]
    memory: Option<f64>,
    #[serde(default)]
    memory_in_bytes: Option<i64>,
    #[serde(default)]
    disk: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct NetworkServerIp {
    #[serde(default)]
    ip: Option<String>,
    #[serde(default)]
    public: Option<bool>,
    #[serde(default)]
    version: Option<String>,
}

#[derive(Debug, Deserialize)]
struct NetworkServerPublicIp {
    #[serde(default)]
    ip_address: Option<String>,
}

#[derive(Debug, Deserialize)]
struct NetworkServerEntry {
    #[serde(deserialize_with = "deserialize_id")]
    id: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    addresses: Option<HashMap<String, Vec<ServerAddress>>>,
    #[serde(default)]
    ips: Vec<NetworkServerIp>,
    #[serde(default, rename = "public_ip")]
    public_ips: Vec<NetworkServerPublicIp>,
}

#[derive(Debug, Deserialize)]
struct NetworkSubnet {
    #[serde(default)]
    servers: Vec<NetworkServerEntry>,
}

#[derive(Debug, Deserialize)]
struct NetworkDetails {
    #[serde(default)]
    subnets: Vec<NetworkSubnet>,
    #[serde(default)]
    servers: Vec<NetworkServerEntry>,
}

#[derive(Debug, Deserialize)]
struct QuotaResponse {
    #[serde(default)]
    total_instances_used: Option<i64>,
    #[serde(default)]
    total_cores_used: Option<i64>,
    #[serde(default)]
    total_ram_used: Option<i64>,
}

#[derive(Clone, Debug)]
pub struct ArvanClient {
    http: reqwest::Client,
    auth: ArvanAuth,
}

impl ArvanClient {
    pub fn new(auth: ArvanAuth) -> AppResult<Self> {
        validate_auth(&auth)?;
        Ok(Self {
            http: reqwest::Client::new(),
            auth,
        })
    }

    pub async fn validate_credentials(&self) -> AppResult<()> {
        self.list_regions().await?;
        Ok(())
    }

    pub async fn list_regions(&self) -> AppResult<Vec<String>> {
        let payload = self
            .get_json(&format!("{IAAS_BASE}/dedicated-servers/counts"))
            .await?;
        let mut regions: HashSet<String> =
            parse_regions_from_counts(&payload).into_iter().collect();
        for region in DEFAULT_REGIONS.iter().chain(LEGACY_REGIONS.iter()) {
            regions.insert((*region).to_string());
        }
        let mut regions: Vec<String> = regions.into_iter().collect();
        if regions.is_empty() {
            regions = DEFAULT_REGIONS.iter().map(ToString::to_string).collect();
        }
        regions.sort();
        regions.dedup();
        Ok(regions)
    }

    pub async fn fetch_regions_with_usage(&self) -> Vec<(String, ArvanRegionQuota)> {
        let mut regions = Vec::new();
        for region in self.list_regions().await.unwrap_or_default() {
            let Ok(quota) = self.fetch_region_quota(&region).await else {
                continue;
            };
            if quota.instances_used > 0 || quota.cores_used > 0 || quota.ram_used_mb > 0 {
                regions.push((region, quota));
            }
        }
        regions
    }

    pub async fn list_all_servers(&self) -> AppResult<Vec<ArvanServer>> {
        let regions = self.list_regions().await?;
        let mut servers = Vec::new();

        for region in &regions {
            let path = format!("{IAAS_BASE}/regions/{region}/servers");
            let payload = match self.get_json(&path).await {
                Ok(value) => value,
                Err(error) => {
                    tracing::debug!(region = %region, error = %error, "skipping Arvan region server list");
                    continue;
                }
            };

            for detail in parse_server_details(&payload) {
                servers.push(map_server_detail(region, detail));
            }

            if let Ok(dedicated) = self.list_dedicated_servers(region).await {
                servers.extend(dedicated);
            }

            if let Ok(network_servers) = self.list_servers_from_networks(region).await {
                servers.extend(network_servers);
            }

            if let Ok(float_ips) = self.list_servers_from_float_ips(region).await {
                servers.extend(float_ips);
            }
        }

        servers.sort_by(|left, right| {
            left.region
                .cmp(&right.region)
                .then_with(|| left.display_name.cmp(&right.display_name))
        });
        servers.dedup_by(|left, right| left.arvan_server_id == right.arvan_server_id);
        Ok(servers)
    }

    async fn list_servers_from_networks(&self, region: &str) -> AppResult<Vec<ArvanServer>> {
        let path = format!("{IAAS_BASE}/regions/{region}/networks");
        let payload = self.get_json(&path).await?;
        let items = extract_data_array(&payload);

        let mut servers = Vec::new();
        for value in items {
            let Ok(network) = serde_json::from_value::<NetworkDetails>(value) else {
                continue;
            };

            for server in network.servers.into_iter().chain(
                network
                    .subnets
                    .into_iter()
                    .flat_map(|subnet| subnet.servers),
            ) {
                servers.push(map_network_server(region, server));
            }
        }

        Ok(servers)
    }

    async fn list_servers_from_float_ips(&self, region: &str) -> AppResult<Vec<ArvanServer>> {
        let path = format!("{IAAS_BASE}/regions/{region}/float-ips");
        let payload = match self.get_json(&path).await {
            Ok(value) => value,
            Err(_) => return Ok(Vec::new()),
        };

        let mut servers = Vec::new();
        for value in extract_data_array(&payload) {
            let Some(server_id) = value
                .get("server")
                .and_then(|server| server.get("id"))
                .and_then(parse_json_id)
            else {
                continue;
            };

            let ipv4 = value
                .get("floating_ip_address")
                .or_else(|| value.get("fixed_ip_address"))
                .and_then(|value| value.as_str())
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string);

            let display_name = value
                .get("server")
                .and_then(|server| server.get("name"))
                .and_then(|value| value.as_str())
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string)
                .unwrap_or_else(|| format!("arvan-{server_id}"));

            servers.push(ArvanServer {
                arvan_server_id: arvan_server_id(region, &server_id),
                region: region.to_string(),
                server_id,
                display_name,
                status: value
                    .get("status")
                    .and_then(|value| value.as_str())
                    .unwrap_or("active")
                    .to_string(),
                ipv4,
                ipv6: None,
                server_type: None,
                os_name: None,
                os_version: None,
                cpu_cores: None,
                ram_mb: None,
                flavor_id: None,
            });
        }

        Ok(servers)
    }

    async fn list_dedicated_servers(&self, region: &str) -> AppResult<Vec<ArvanServer>> {
        let path = format!("{IAAS_BASE}/regions/{region}/dedicated-servers/servers");
        let payload = self.get_json(&path).await?;
        let items = extract_data_array(&payload);

        Ok(items
            .into_iter()
            .filter_map(|value| serde_json::from_value::<DedicatedServerInfo>(value).ok())
            .map(|host| ArvanServer {
                arvan_server_id: arvan_server_id(region, &format!("dedicated-{}", host.id)),
                region: region.to_string(),
                server_id: host.id.clone(),
                display_name: host
                    .name
                    .filter(|value| !value.trim().is_empty())
                    .unwrap_or_else(|| format!("dedicated-{}", host.id)),
                status: host.status.unwrap_or_else(|| "unknown".to_string()),
                ipv4: None,
                ipv6: None,
                server_type: Some("dedicated".to_string()),
                os_name: None,
                os_version: None,
                cpu_cores: None,
                ram_mb: host.memory,
                flavor_id: None,
            })
            .collect())
    }

    pub async fn list_sizes(&self, region: &str) -> AppResult<Vec<ArvanSize>> {
        let path = format!("{IAAS_BASE}/regions/{region}/sizes");
        let payload = self.get_json(&path).await?;
        Ok(parse_sizes(&payload))
    }

    pub async fn fetch_region_quota(&self, region: &str) -> AppResult<ArvanRegionQuota> {
        let path = format!("{IAAS_BASE}/regions/{region}/quota");
        let payload = self.get_json(&path).await?;
        parse_region_quota(&payload)
    }

    pub async fn fetch_account_quota(&self) -> AppResult<ArvanRegionQuota> {
        let regions = self.list_regions().await?;
        let mut total = ArvanRegionQuota::default();

        for region in regions {
            let Ok(quota) = self.fetch_region_quota(&region).await else {
                continue;
            };
            total.instances_used += quota.instances_used;
            total.cores_used += quota.cores_used;
            total.ram_used_mb += quota.ram_used_mb;
        }

        Ok(total)
    }

    pub async fn list_cdn_domains(&self) -> AppResult<usize> {
        Ok(self.list_cdn_domain_entries().await?.len())
    }

    pub async fn try_fetch_wallet(&self) -> Option<ArvanWalletBalance> {
        for path in WALLET_PATHS {
            let Some(payload) = self.get_json_soft(path).await else {
                continue;
            };
            if let Some(balance) = parse_wallet_balance(&payload) {
                return Some(balance);
            }
        }
        None
    }

    pub(crate) async fn get_json(&self, path: &str) -> AppResult<serde_json::Value> {
        let body = self.request("GET", path, None).await?;
        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Arvan API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }

    async fn get_json_soft(&self, path: &str) -> Option<serde_json::Value> {
        self.get_json(path).await.ok()
    }

    pub(crate) async fn post_json(
        &self,
        path: &str,
        body: &serde_json::Value,
    ) -> AppResult<serde_json::Value> {
        let response_body = self.request("POST", path, Some(body.clone())).await?;
        serde_json::from_str(&response_body).map_err(|error| {
            let snippet: String = response_body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Arvan API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }

    pub(crate) async fn put_json(
        &self,
        path: &str,
        body: &serde_json::Value,
    ) -> AppResult<serde_json::Value> {
        let response_body = self.request("PUT", path, Some(body.clone())).await?;
        serde_json::from_str(&response_body).map_err(|error| {
            let snippet: String = response_body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Arvan API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }

    pub(crate) async fn delete_request(&self, path: &str) -> AppResult<()> {
        self.request("DELETE", path, None).await?;
        Ok(())
    }

    async fn request(
        &self,
        method: &str,
        path: &str,
        json_body: Option<serde_json::Value>,
    ) -> AppResult<String> {
        let url = format!("{BASE_URL}{path}");
        let mut request = match method {
            "GET" => self.http.get(&url),
            "POST" => self.http.post(&url),
            "PUT" => self.http.put(&url),
            "DELETE" => self.http.delete(&url),
            other => {
                return Err(AppError::BadRequest(format!(
                    "Unsupported Arvan HTTP method: {other}"
                )));
            }
        };

        request = request
            .header("Authorization", self.auth.normalized_api_key())
            .header("Accept", "application/json");

        if let Some(body) = json_body {
            request = request
                .header("Content-Type", "application/json")
                .json(&body);
        }

        let response = request
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("Arvan API request failed: {error}")))?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Arvan API read failed: {error}")))?;

        if status.as_u16() == 404 {
            return Err(AppError::BadRequest(format!(
                "Arvan API endpoint not found: {path}"
            )));
        }

        if !status.is_success() {
            return Err(AppError::BadRequest(format_arvan_error(
                status.as_u16(),
                &body,
            )));
        }

        Ok(body)
    }
}

pub fn arvan_server_id(region: &str, server_id: &str) -> String {
    format!("{region}:{server_id}")
}

/// Raw key as stored in the database and shown in the admin UI.
pub fn storage_api_key(api_key: &str) -> String {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    if let Some(rest) = trimmed
        .strip_prefix("apikey ")
        .or_else(|| trimmed.strip_prefix("Apikey "))
        .or_else(|| trimmed.strip_prefix("APIKEY "))
    {
        return rest.trim().to_string();
    }
    trimmed.to_string()
}

/// Authorization header value for Arvan HTTP requests.
pub fn normalize_api_key(api_key: &str) -> String {
    let stored = storage_api_key(api_key);
    if stored.is_empty() {
        return String::new();
    }
    format!("apikey {stored}")
}

pub fn validate_auth(auth: &ArvanAuth) -> AppResult<ArvanAuth> {
    let api_key = auth.api_key.trim().to_string();
    if api_key.is_empty() {
        return Err(AppError::BadRequest("api_key is required".to_string()));
    }
    Ok(ArvanAuth { api_key })
}

pub fn ipv6_address(value: Option<&str>) -> Option<String> {
    let trimmed = value?.trim();
    if trimmed.is_empty() {
        return None;
    }
    trimmed.split('/').next().map(str::to_string)
}

fn parse_regions_from_counts(payload: &serde_json::Value) -> Vec<String> {
    let mut regions = HashSet::new();
    let root = payload.get("data").unwrap_or(payload);

    if let Some(map) = root.as_object() {
        for (region, entries) in map {
            regions.insert(region.clone());
            if let Some(items) = entries.as_array() {
                for item in items {
                    if let Ok(entry) = serde_json::from_value::<DedicatedServerCount>(item.clone())
                    {
                        if let Some(datacenter) = entry
                            .datacenter
                            .as_deref()
                            .map(str::trim)
                            .filter(|value| !value.is_empty())
                        {
                            regions.insert(datacenter.to_string());
                        }
                    }
                }
            }
        }
    }

    regions.into_iter().collect()
}

fn parse_server_details(payload: &serde_json::Value) -> Vec<ServerDetail> {
    let items = extract_data_array(payload);
    items
        .into_iter()
        .filter_map(|value| serde_json::from_value::<ServerDetail>(value).ok())
        .collect()
}

pub(crate) fn extract_data_array(payload: &serde_json::Value) -> Vec<serde_json::Value> {
    if let Some(data) = payload.get("data") {
        if let Some(array) = data.as_array() {
            return array.clone();
        }
        if let Some(map) = data.as_object() {
            if map.values().all(serde_json::Value::is_array) {
                return map
                    .values()
                    .flat_map(|value| value.as_array().cloned().unwrap_or_default().into_iter())
                    .collect();
            }
            if let Some(array) = map.get("data").and_then(|value| value.as_array()) {
                return array.clone();
            }
        }
    }

    if let Some(array) = payload.as_array() {
        return array.clone();
    }

    if serde_json::from_value::<ServerDetail>(payload.clone()).is_ok() {
        return vec![payload.clone()];
    }

    Vec::new()
}

fn map_network_server(region: &str, server: NetworkServerEntry) -> ArvanServer {
    let (ipv4, ipv6) = extract_addresses(server.addresses.as_ref());
    let (ipv4, ipv6) = merge_network_ips(ipv4, ipv6, &server.ips, &server.public_ips);

    ArvanServer {
        arvan_server_id: arvan_server_id(region, &server.id),
        region: region.to_string(),
        server_id: server.id,
        display_name: server
            .name
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| "arvan-server".to_string()),
        status: "active".to_string(),
        ipv4,
        ipv6,
        server_type: None,
        os_name: None,
        os_version: None,
        cpu_cores: None,
        ram_mb: None,
        flavor_id: None,
    }
}

fn merge_network_ips(
    ipv4: Option<String>,
    ipv6: Option<String>,
    ips: &[NetworkServerIp],
    public_ips: &[NetworkServerPublicIp],
) -> (Option<String>, Option<String>) {
    let mut ipv4 = ipv4;
    let mut ipv6 = ipv6;

    for entry in ips {
        let Some(ip) = entry
            .ip
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        else {
            continue;
        };
        let version = entry
            .version
            .as_deref()
            .map(str::to_lowercase)
            .unwrap_or_default();
        let is_ipv6 = version == "6" || ip.contains(':');
        if is_ipv6 {
            ipv6.get_or_insert_with(|| ip.to_string());
        } else if entry.public.unwrap_or(true) || ipv4.is_none() {
            ipv4.get_or_insert_with(|| ip.to_string());
        }
    }

    for entry in public_ips {
        let Some(ip) = entry
            .ip_address
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        else {
            continue;
        };
        ipv4.get_or_insert_with(|| ip.to_string());
    }

    (ipv4, ipv6)
}

fn parse_json_id(value: &serde_json::Value) -> Option<String> {
    match value {
        serde_json::Value::String(text) => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        serde_json::Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

fn map_server_detail(region: &str, detail: ServerDetail) -> ArvanServer {
    let (ipv4, ipv6) = extract_addresses(detail.addresses.as_ref());
    let flavor = detail.flavor.as_ref();
    let image = detail.image.as_ref();
    let ram_mb = flavor.and_then(|value| value.ram.map(normalize_ram_mb));

    ArvanServer {
        arvan_server_id: arvan_server_id(region, &detail.id),
        region: region.to_string(),
        server_id: detail.id,
        display_name: detail
            .name
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| "arvan-server".to_string()),
        status: detail.status.unwrap_or_else(|| "unknown".to_string()),
        ipv4,
        ipv6,
        server_type: flavor.and_then(|value| value.name.clone()),
        os_name: image
            .and_then(|value| value.os.clone())
            .or_else(|| image.and_then(|value| value.name.clone())),
        os_version: image.and_then(|value| value.os_version.clone()),
        cpu_cores: flavor.and_then(|value| value.vcpus),
        ram_mb,
        flavor_id: flavor.and_then(|value| value.id.clone()),
    }
}

fn extract_addresses(
    addresses: Option<&HashMap<String, Vec<ServerAddress>>>,
) -> (Option<String>, Option<String>) {
    let mut ipv4 = None;
    let mut ipv6 = None;

    let Some(addresses) = addresses else {
        return (ipv4, ipv6);
    };

    for entries in addresses.values() {
        for entry in entries {
            let addr = entry.addr.trim();
            if addr.is_empty() {
                continue;
            }
            let version = entry
                .version
                .as_deref()
                .map(str::to_lowercase)
                .unwrap_or_default();
            let is_ipv6 = version == "6" || addr.contains(':');
            let addr_type = entry.r#type.as_deref().unwrap_or("").to_ascii_lowercase();
            let is_public =
                entry.is_public || matches!(addr_type.as_str(), "floating" | "public" | "fixed");
            if is_ipv6 {
                ipv6.get_or_insert_with(|| {
                    ipv6_address(Some(addr)).unwrap_or_else(|| addr.to_string())
                });
            } else if is_public || ipv4.is_none() {
                ipv4.get_or_insert_with(|| addr.to_string());
            }
        }
    }

    (ipv4, ipv6)
}

fn parse_sizes(payload: &serde_json::Value) -> Vec<ArvanSize> {
    let mut sizes = Vec::new();
    let items = extract_data_array(payload);

    for value in items {
        let Ok(plan) = serde_json::from_value::<SizePlan>(value) else {
            continue;
        };
        let Some(id) = plan
            .id
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        else {
            continue;
        };
        let memory_mb = plan
            .memory_in_bytes
            .map(|bytes| bytes / 1024 / 1024)
            .or_else(|| plan.memory.map(|value| value.round() as i64));

        sizes.push(ArvanSize {
            id: id.to_string(),
            name: plan
                .name
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| id.to_string()),
            price_per_month: plan.price_per_month.unwrap_or(0),
            cpu_count: plan.cpu_count,
            memory_mb,
            disk_gb: plan.disk,
        });
    }

    sizes
}

fn deserialize_id<'de, D>(deserializer: D) -> Result<String, D::Error>
where
    D: serde::Deserializer<'de>,
{
    let value = serde_json::Value::deserialize(deserializer)?;
    match value {
        serde_json::Value::String(text) => Ok(text),
        serde_json::Value::Number(number) => Ok(number.to_string()),
        other => Err(serde::de::Error::custom(format!(
            "expected string or number id, got {other}"
        ))),
    }
}

fn normalize_ram_mb(ram: f64) -> i64 {
    let rounded = ram.round() as i64;
    if (1..=128).contains(&rounded) {
        rounded * 1024
    } else {
        rounded
    }
}

fn parse_region_quota(payload: &serde_json::Value) -> AppResult<ArvanRegionQuota> {
    let quota_value = payload
        .get("data")
        .cloned()
        .unwrap_or_else(|| payload.clone());
    let quota: QuotaResponse = serde_json::from_value(quota_value).map_err(|error| {
        AppError::BadRequest(format!("Arvan quota response is invalid: {error}"))
    })?;

    Ok(ArvanRegionQuota {
        instances_used: quota.total_instances_used.unwrap_or(0),
        cores_used: quota.total_cores_used.unwrap_or(0),
        ram_used_mb: quota.total_ram_used.unwrap_or(0),
    })
}

fn parse_wallet_balance(payload: &serde_json::Value) -> Option<ArvanWalletBalance> {
    let mut queue = vec![payload];
    if let Some(data) = payload.get("data") {
        queue.push(data);
        if let Some(wallet) = data.get("wallet") {
            queue.push(wallet);
        }
    }

    for candidate in queue {
        if let Some(balance) = parse_wallet_object(candidate) {
            return Some(balance);
        }
    }

    None
}

fn parse_wallet_object(value: &serde_json::Value) -> Option<ArvanWalletBalance> {
    let object = value.as_object()?;
    let keys = [
        "balance",
        "wallet_balance",
        "current_balance",
        "available_balance",
        "credit",
        "amount",
        "remaining",
        "total_balance",
    ];

    for key in keys {
        let Some(raw) = object.get(key) else {
            continue;
        };
        let Some(balance_rials) = parse_wallet_amount(raw) else {
            continue;
        };
        return Some(ArvanWalletBalance {
            balance_rials,
            display: format_rials(balance_rials),
        });
    }

    None
}

fn parse_wallet_amount(raw: &serde_json::Value) -> Option<i64> {
    raw.as_i64()
        .or_else(|| raw.as_f64().map(|amount| amount.round() as i64))
        .or_else(|| raw.as_str().and_then(|text| text.parse::<i64>().ok()))
}

pub fn format_rials(amount: i64) -> String {
    let negative = amount < 0;
    let digits: String = amount.unsigned_abs().to_string();
    let mut grouped = String::new();
    for (index, ch) in digits.chars().rev().enumerate() {
        if index > 0 && index % 3 == 0 {
            grouped.push(',');
        }
        grouped.push(ch);
    }
    let formatted: String = grouped.chars().rev().collect();
    if negative {
        format!("-{formatted} IRR")
    } else {
        format!("{formatted} IRR")
    }
}

fn format_arvan_error(http_status: u16, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<ErrorResponse>(body) {
        if let Some(message) = parsed.message.filter(|value| !value.trim().is_empty()) {
            return format!("HTTP {http_status}: {message}");
        }
        if let Some(errors) = parsed.errors {
            let flat: Vec<String> = errors.into_iter().flatten().collect();
            if !flat.is_empty() {
                return format!("HTTP {http_status}: {}", flat.join("; "));
            }
        }
    }

    let snippet: String = body.chars().take(240).collect();
    format!("Arvan API request failed (HTTP {http_status}): {snippet}")
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{
        arvan_server_id, extract_data_array, format_arvan_error, format_rials, ipv6_address,
        normalize_api_key, parse_region_quota, parse_wallet_balance, storage_api_key,
        validate_auth, ArvanAuth,
    };

    #[test]
    fn storage_api_key_strips_prefix() {
        assert_eq!(
            storage_api_key("c6166a1a-6766-5bd7-8786-73997e7f33a1"),
            "c6166a1a-6766-5bd7-8786-73997e7f33a1"
        );
        assert_eq!(
            storage_api_key("apikey c6166a1a-6766-5bd7-8786-73997e7f33a1"),
            "c6166a1a-6766-5bd7-8786-73997e7f33a1"
        );
    }

    #[test]
    fn normalize_api_key_adds_prefix() {
        assert_eq!(normalize_api_key("secret"), "apikey secret");
        assert_eq!(
            normalize_api_key("c6166a1a-6766-5bd7-8786-73997e7f33a1"),
            "apikey c6166a1a-6766-5bd7-8786-73997e7f33a1"
        );
        assert_eq!(
            normalize_api_key("apikey c6166a1a-6766-5bd7-8786-73997e7f33a1"),
            "apikey c6166a1a-6766-5bd7-8786-73997e7f33a1"
        );
    }

    #[test]
    fn validate_auth_rejects_empty_key() {
        assert!(validate_auth(&ArvanAuth {
            api_key: "   ".to_string(),
        })
        .is_err());
    }

    #[test]
    fn format_rials_groups_digits() {
        assert_eq!(format_rials(1234567), "1,234,567 IRR");
        assert_eq!(format_rials(-500), "-500 IRR");
    }

    #[test]
    fn arvan_server_id_joins_region_and_id() {
        assert_eq!(arvan_server_id("ir-thr-ba1", "srv-42"), "ir-thr-ba1:srv-42");
    }

    #[test]
    fn extract_data_array_reads_nested_shapes() {
        let direct = json!({ "data": [{ "id": "1" }] });
        assert_eq!(extract_data_array(&direct).len(), 1);

        let nested = json!({ "data": { "data": [{ "id": "2" }] } });
        assert_eq!(extract_data_array(&nested).len(), 1);

        let region_map = json!({
            "data": {
                "ir-thr-ba1": [{ "id": "3" }],
                "ir-tbz-sh1": [{ "id": "4" }]
            }
        });
        assert_eq!(extract_data_array(&region_map).len(), 2);
    }

    #[test]
    fn format_arvan_error_prefers_api_message() {
        let body = r#"{"message":"Invalid API key"}"#;
        assert_eq!(format_arvan_error(401, body), "HTTP 401: Invalid API key");
    }

    #[test]
    fn format_arvan_error_falls_back_to_body_snippet() {
        let body = "upstream unavailable";
        assert!(format_arvan_error(503, body).contains("HTTP 503"));
        assert!(format_arvan_error(503, body).contains("upstream unavailable"));
    }

    #[test]
    fn ipv6_address_strips_prefix_length() {
        assert_eq!(
            ipv6_address(Some("2001:db8::1/64")).as_deref(),
            Some("2001:db8::1")
        );
        assert_eq!(ipv6_address(Some("   ")), None);
    }

    #[test]
    fn parse_region_quota_reads_nested_data_object() {
        let payload = json!({
            "data": {
                "total_instances_used": 2,
                "total_cores_used": 4,
                "total_ram_used": 2048
            }
        });

        let quota = parse_region_quota(&payload).expect("quota");
        assert_eq!(quota.instances_used, 2);
        assert_eq!(quota.cores_used, 4);
        assert_eq!(quota.ram_used_mb, 2048);
    }

    #[test]
    fn parse_wallet_balance_reads_nested_wallet_object() {
        let payload = json!({
            "data": {
                "wallet": {
                    "balance": 1500000
                }
            }
        });

        let wallet = parse_wallet_balance(&payload).expect("wallet");
        assert_eq!(wallet.balance_rials, 1_500_000);
        assert_eq!(wallet.display, "1,500,000 IRR");
    }
}
