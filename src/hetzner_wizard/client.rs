use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

const HETZNER_API_BASE: &str = "https://api.hetzner.cloud/v1";

#[derive(Debug, Clone)]
pub struct HetznerAuth {
    pub api_token: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerPrice {
    pub net: String,
    pub gross: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerServerTypePrice {
    pub location: String,
    pub price_hourly: HetznerPrice,
    pub price_monthly: HetznerPrice,
    #[serde(default)]
    pub included_traffic: u64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerPricingServerType {
    pub name: String,
    #[serde(default)]
    pub prices: Vec<HetznerServerTypePrice>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerServerType {
    pub name: String,
    #[serde(default)]
    pub cores: i64,
    #[serde(default)]
    pub memory: f64,
    #[serde(default)]
    pub disk: f64,
    #[serde(default)]
    pub prices: Vec<HetznerServerTypePrice>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerPricing {
    pub currency: String,
    pub server_types: Vec<HetznerPricingServerType>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct HetznerLocation {
    pub name: String,
    pub city: String,
    pub country: String,
    pub description: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerImage {
    pub name: Option<String>,
    pub description: Option<String>,
    pub os_flavor: Option<String>,
    pub os_version: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct HetznerSshKey {
    pub id: i64,
    pub name: String,
    pub fingerprint: String,
    pub public_key: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerApiImage {
    pub name: Option<String>,
    pub description: String,
    pub status: String,
    #[serde(rename = "type")]
    pub image_type: String,
    pub os_flavor: String,
    pub os_version: Option<String>,
    pub architecture: String,
    pub deprecated: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerServerTypeLocation {
    pub name: String,
    pub available: bool,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerApiServerType {
    pub name: String,
    pub description: String,
    pub category: String,
    pub cores: i64,
    pub memory: f64,
    pub disk: f64,
    pub architecture: String,
    #[serde(default)]
    pub deprecated: bool,
    #[serde(default)]
    pub prices: Vec<HetznerServerTypePrice>,
    #[serde(default)]
    pub locations: Vec<HetznerServerTypeLocation>,
}

#[derive(Debug, Clone, Serialize)]
pub struct CreateHetznerSshKeyRequest {
    pub name: String,
    pub public_key: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CreateHetznerServerRequest {
    pub name: String,
    pub server_type: String,
    pub image: String,
    pub location: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ssh_keys: Option<Vec<i64>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub labels: Option<std::collections::HashMap<String, String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub start_after_create: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CreateHetznerServerResponse {
    pub server: HetznerServer,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerPublicNetIpv4 {
    pub ip: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerPublicNetIpv6 {
    pub ip: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerPublicNet {
    pub ipv4: Option<HetznerPublicNetIpv4>,
    pub ipv6: Option<HetznerPublicNetIpv6>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct HetznerServer {
    pub id: i64,
    pub name: String,
    pub status: String,
    pub created: String,
    pub server_type: HetznerServerType,
    pub public_net: HetznerPublicNet,
    pub location: HetznerLocation,
    pub image: Option<HetznerImage>,
    #[serde(default)]
    pub labels: std::collections::HashMap<String, String>,
    #[serde(default)]
    pub included_traffic: u64,
}

#[derive(Debug, Deserialize)]
struct HetznerPricingResponse {
    pricing: HetznerPricing,
}

#[derive(Debug, Deserialize)]
struct HetznerErrorResponse {
    error: HetznerErrorBody,
}

#[derive(Debug, Deserialize)]
struct HetznerErrorBody {
    message: String,
}

#[derive(Clone, Debug)]
pub struct HetznerClient {
    http: reqwest::Client,
    auth: HetznerAuth,
}

impl HetznerClient {
    pub fn new(auth: HetznerAuth) -> Self {
        Self {
            http: reqwest::Client::new(),
            auth,
        }
    }

    pub async fn list_all_servers(&self) -> AppResult<Vec<HetznerServer>> {
        self.list_all_pages(&format!("{HETZNER_API_BASE}/servers"), "servers")
            .await
    }

    pub async fn pricing(&self) -> AppResult<HetznerPricing> {
        let response: HetznerPricingResponse = self
            .get_json(&format!("{HETZNER_API_BASE}/pricing"))
            .await?;
        Ok(response.pricing)
    }

    pub async fn list_locations(&self) -> AppResult<Vec<HetznerLocation>> {
        self.list_all_pages(&format!("{HETZNER_API_BASE}/locations"), "locations")
            .await
    }

    pub async fn list_server_types(&self) -> AppResult<Vec<HetznerApiServerType>> {
        self.list_all_pages(&format!("{HETZNER_API_BASE}/server_types"), "server_types")
            .await
    }

    pub async fn list_images(&self) -> AppResult<Vec<HetznerApiImage>> {
        self.list_all_pages(
            &format!("{HETZNER_API_BASE}/images?type=system&include_deprecated=false"),
            "images",
        )
        .await
    }

    pub async fn list_ssh_keys(&self) -> AppResult<Vec<HetznerSshKey>> {
        self.list_all_pages(&format!("{HETZNER_API_BASE}/ssh_keys"), "ssh_keys")
            .await
    }

    pub async fn get_server(&self, server_id: i64) -> AppResult<HetznerServer> {
        #[derive(Deserialize)]
        struct Response {
            server: HetznerServer,
        }
        let response: Response = self
            .get_json(&format!("{HETZNER_API_BASE}/servers/{server_id}"))
            .await?;
        Ok(response.server)
    }

    pub async fn create_ssh_key(
        &self,
        name: String,
        public_key: String,
    ) -> AppResult<HetznerSshKey> {
        #[derive(Deserialize)]
        struct Response {
            ssh_key: HetznerSshKey,
        }
        let response: Response = self
            .post_json(
                &format!("{HETZNER_API_BASE}/ssh_keys"),
                &CreateHetznerSshKeyRequest { name, public_key },
            )
            .await?;
        Ok(response.ssh_key)
    }

    pub async fn create_server(
        &self,
        request: CreateHetznerServerRequest,
    ) -> AppResult<HetznerServer> {
        let response: CreateHetznerServerResponse = self
            .post_json(&format!("{HETZNER_API_BASE}/servers"), &request)
            .await?;
        Ok(response.server)
    }

    async fn list_all_pages<T>(&self, base_url: &str, key: &str) -> AppResult<Vec<T>>
    where
        T: serde::de::DeserializeOwned,
    {
        let mut items = Vec::new();
        let mut page = 1_i64;

        loop {
            let separator = if base_url.contains('?') { '&' } else { '?' };
            let url = format!("{base_url}{separator}page={page}&per_page=50");
            let body = self.get_raw(&url).await?;
            let response: serde_json::Value = serde_json::from_str(&body).map_err(|error| {
                AppError::BadRequest(format!("Hetzner API returned invalid JSON: {error}"))
            })?;

            let page_items: Vec<T> = response
                .get(key)
                .and_then(|value| serde_json::from_value(value.clone()).ok())
                .unwrap_or_default();
            items.extend(page_items);

            let last_page = response
                .pointer("/meta/pagination/last_page")
                .and_then(serde_json::Value::as_i64)
                .unwrap_or(page);

            if page >= last_page {
                break;
            }
            page += 1;
        }

        Ok(items)
    }

    async fn get_json<T>(&self, url: &str) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let body = self.get_raw(url).await?;
        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Hetzner API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }

    async fn post_json<T, B>(&self, url: &str, body: &B) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
        B: Serialize + ?Sized,
    {
        let response = self
            .authenticated(self.http.post(url).json(body))
            .send()
            .await
            .map_err(|error| {
                AppError::BadRequest(format!("Hetzner API request failed: {error}"))
            })?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Hetzner API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_hetzner_error(
                status.as_u16(),
                &body,
            )));
        }

        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Hetzner API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }

    async fn get_raw(&self, url: &str) -> AppResult<String> {
        let response = self
            .authenticated(self.http.get(url))
            .send()
            .await
            .map_err(|error| {
                AppError::BadRequest(format!("Hetzner API request failed: {error}"))
            })?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Hetzner API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_hetzner_error(
                status.as_u16(),
                &body,
            )));
        }

        Ok(body)
    }

    fn authenticated(&self, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        request.header("Authorization", format!("Bearer {}", self.auth.api_token))
    }
}

pub fn parse_price_gross(value: &HetznerPrice) -> Option<f64> {
    value.gross.trim().parse().ok()
}

pub fn monthly_price_for_server(
    pricing: &HetznerPricing,
    server_type: &str,
    location: &str,
) -> Option<(f64, String)> {
    let server_type = server_type.trim();
    let location = location.trim();
    if server_type.is_empty() || location.is_empty() {
        return None;
    }

    let entry = pricing
        .server_types
        .iter()
        .find(|item| item.name == server_type)?;

    let price = entry
        .prices
        .iter()
        .find(|item| item.location == location)
        .or_else(|| entry.prices.first())?;

    let amount = parse_price_gross(&price.price_monthly)?;
    Some((amount, pricing.currency.clone()))
}

pub fn ipv6_address(value: Option<&str>) -> Option<String> {
    let trimmed = value?.trim();
    if trimmed.is_empty() {
        return None;
    }
    trimmed.split('/').next().map(str::to_string)
}

pub fn parse_image(image: Option<&HetznerImage>) -> (Option<String>, Option<String>) {
    let Some(image) = image else {
        return (None, None);
    };

    if let (Some(name), Some(version)) = (&image.os_flavor, &image.os_version) {
        return (Some(name.clone()), Some(version.clone()));
    }

    if let Some(name) = image
        .name
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    {
        if let Some((os_name, os_version)) = name.split_once('-') {
            return (Some(os_name.to_string()), Some(os_version.to_string()));
        }
        return (Some(name.to_string()), None);
    }

    (None, None)
}

pub fn server_labels_csv(labels: &std::collections::HashMap<String, String>) -> Option<String> {
    if labels.is_empty() {
        return None;
    }

    let mut pairs: Vec<_> = labels
        .iter()
        .map(|(key, value)| format!("{key}={value}"))
        .collect();
    pairs.sort();
    Some(pairs.join(", "))
}

pub fn included_traffic_gb(value: u64) -> Option<i64> {
    if value == 0 {
        return None;
    }
    Some((value / 1_073_741_824) as i64)
}

pub fn memory_gb(value: f64) -> i64 {
    ((value / 1024.0).round()) as i64
}

pub fn storage_gb(value: f64) -> i64 {
    value.round() as i64
}

pub fn normalize_server_name(value: &str) -> String {
    let lower = value.trim().to_lowercase();
    let slug: String = lower
        .chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || ch == '-' {
                ch
            } else {
                '-'
            }
        })
        .collect();
    let trimmed = slug.trim_matches('-');
    if trimmed.is_empty() {
        return "selfos-server".to_string();
    }
    let mut name = trimmed.to_string();
    if name.len() > 63 {
        name.truncate(63);
        name = name.trim_matches('-').to_string();
    }
    if name.is_empty() {
        "selfos-server".to_string()
    } else {
        name
    }
}

pub fn labels_from_tags(tags: &[String]) -> std::collections::HashMap<String, String> {
    let mut labels = std::collections::HashMap::new();
    for tag in tags {
        let key = tag.trim();
        if key.is_empty() {
            continue;
        }
        labels.insert(key.to_string(), String::new());
    }
    labels
}

pub fn account_email_from_name(account_name: &str) -> String {
    let slug: String = account_name
        .trim()
        .to_lowercase()
        .chars()
        .map(|ch| if ch.is_ascii_alphanumeric() { ch } else { '-' })
        .collect();
    let slug = slug.trim_matches('-');
    if slug.is_empty() {
        "import@hetzner.cloud".to_string()
    } else {
        format!("{slug}@hetzner.cloud")
    }
}

fn format_hetzner_error(http_status: u16, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<HetznerErrorResponse>(body) {
        if !parsed.error.message.is_empty() {
            return format!("HTTP {http_status}: {}", parsed.error.message);
        }
    }

    let snippet: String = body.chars().take(240).collect();
    format!("Hetzner API request failed (HTTP {http_status}): {snippet}")
}

#[cfg(test)]
mod tests {
    use super::{
        account_email_from_name, included_traffic_gb, ipv6_address, memory_gb, parse_image,
        storage_gb, HetznerImage,
    };

    #[test]
    fn account_email_slugifies_name() {
        assert_eq!(
            account_email_from_name("Production EU"),
            "production-eu@hetzner.cloud"
        );
    }

    #[test]
    fn ipv6_strips_prefix_length() {
        assert_eq!(
            ipv6_address(Some("2a01:4f8:c0c:1234::1/64")).as_deref(),
            Some("2a01:4f8:c0c:1234::1")
        );
    }

    #[test]
    fn parse_image_prefers_os_fields() {
        let image = HetznerImage {
            name: Some("ubuntu-24.04".to_string()),
            description: None,
            os_flavor: Some("ubuntu".to_string()),
            os_version: Some("24.04".to_string()),
        };
        let (os_name, os_version) = parse_image(Some(&image));
        assert_eq!(os_name.as_deref(), Some("ubuntu"));
        assert_eq!(os_version.as_deref(), Some("24.04"));
    }

    #[test]
    fn included_traffic_converts_to_gb() {
        assert_eq!(included_traffic_gb(21_474_836_480), Some(20));
    }

    #[test]
    fn memory_and_disk_round() {
        assert_eq!(memory_gb(8192.0), 8);
        assert_eq!(storage_gb(80.0), 80);
    }
}
