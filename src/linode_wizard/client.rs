use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

const LINODE_API_BASE: &str = "https://api.linode.com/v4";

#[derive(Debug, Clone)]
pub struct LinodeAuth {
    pub api_token: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeProfile {
    pub uid: i64,
    pub username: String,
    pub email: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInstanceSpecs {
    pub disk: i64,
    pub memory: i64,
    pub vcpus: i64,
    pub transfer: i64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInvoice {
    pub id: i64,
    pub date: String,
    pub label: String,
    pub total: f64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInvoiceItem {
    pub label: Option<String>,
    #[serde(rename = "type")]
    pub item_type: Option<String>,
    pub amount: f64,
    #[serde(default)]
    pub total: Option<f64>,
    pub from: Option<String>,
    pub to: Option<String>,
    pub linode_id: Option<i64>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LinodeRegion {
    pub id: String,
    pub country: String,
    pub label: Option<String>,
    #[serde(default)]
    pub capabilities: Vec<String>,
    pub status: Option<String>,
    #[serde(default)]
    pub site_type: Option<String>,
}

/// Hours/month used when Linode only publishes hourly rates (null monthly).
const LINODE_HOURS_PER_MONTH: f64 = 730.0;

/// Deserialize `f64` fields that Linode sometimes returns as `null` (e.g. GPU
/// and G8 plan monthly prices).
fn deserialize_nullable_f64<'de, D>(deserializer: D) -> Result<f64, D::Error>
where
    D: serde::Deserializer<'de>,
{
    Ok(Option::<f64>::deserialize(deserializer)?.unwrap_or(0.0))
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LinodeTypePrice {
    #[serde(deserialize_with = "deserialize_nullable_f64")]
    pub hourly: f64,
    #[serde(deserialize_with = "deserialize_nullable_f64")]
    pub monthly: f64,
}

impl LinodeTypePrice {
    /// Fill missing monthly from hourly when Linode returns `monthly: null`.
    pub fn normalize(&mut self) {
        if self.monthly <= 0.0 && self.hourly > 0.0 {
            self.monthly = self.hourly * LINODE_HOURS_PER_MONTH;
        }
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LinodeType {
    pub id: String,
    pub label: String,
    #[serde(rename = "class")]
    pub class_name: String,
    pub memory: i64,
    pub vcpus: i64,
    pub disk: i64,
    pub transfer: i64,
    pub price: LinodeTypePrice,
    #[serde(default)]
    pub network_out: Option<i64>,
    #[serde(default)]
    pub deprecated: bool,
}

impl LinodeType {
    pub fn normalize_price(&mut self) {
        self.price.normalize();
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LinodeImage {
    pub id: String,
    pub label: String,
    pub vendor: Option<String>,
    #[serde(default)]
    pub deprecated: bool,
    pub is_public: Option<bool>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LinodeSshKey {
    pub id: i64,
    pub label: String,
    pub ssh_key: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CreateLinodeSshKeyRequest {
    pub label: String,
    pub ssh_key: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
pub struct LinodeTag {
    pub label: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct CreateLinodeInstanceRequest {
    pub region: String,
    #[serde(rename = "type")]
    pub instance_type: String,
    pub label: String,
    pub image: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub root_pass: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub authorized_keys: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tags: Option<Vec<String>>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct LinodeStatsNet {
    #[serde(default)]
    pub r#in: Vec<Vec<f64>>,
    #[serde(default)]
    pub out: Vec<Vec<f64>>,
    #[serde(default)]
    pub private_in: Vec<Vec<f64>>,
    #[serde(default)]
    pub private_out: Vec<Vec<f64>>,
}

#[derive(Debug, Clone, Default, Deserialize)]
pub struct LinodeStatsIo {
    #[serde(default)]
    pub io: Vec<Vec<f64>>,
    #[serde(default)]
    pub swap: Vec<Vec<f64>>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInstanceStatsData {
    #[serde(default)]
    pub cpu: Vec<Vec<f64>>,
    #[serde(default)]
    pub io: LinodeStatsIo,
    #[serde(default)]
    pub netv4: LinodeStatsNet,
    #[serde(default)]
    pub netv6: LinodeStatsNet,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInstanceStatsResponse {
    pub title: Option<String>,
    pub data: LinodeInstanceStatsData,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInstanceTransfer {
    /// Network transfer used this billing cycle, in bytes.
    pub used: f64,
    /// Monthly transfer pool for this Linode, in GB (Linode API field `quota`).
    pub quota: f64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LinodeInstance {
    pub id: i64,
    pub label: String,
    pub status: String,
    pub created: String,
    #[serde(rename = "type")]
    pub instance_type: String,
    pub ipv4: Vec<String>,
    pub ipv6: Option<String>,
    pub image: Option<String>,
    pub region: String,
    pub specs: LinodeInstanceSpecs,
    pub tags: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct LinodeListResponse<T> {
    data: Vec<T>,
    pages: i64,
    #[allow(dead_code)]
    page: i64,
    #[allow(dead_code)]
    results: i64,
}

#[derive(Debug, Deserialize)]
struct LinodeErrorResponse {
    errors: Vec<LinodeApiError>,
}

#[derive(Debug, Deserialize)]
struct LinodeApiError {
    reason: String,
}

#[derive(Clone, Debug)]
pub struct LinodeClient {
    http: reqwest::Client,
    auth: LinodeAuth,
}

impl LinodeClient {
    pub fn new(auth: LinodeAuth) -> Self {
        Self {
            http: reqwest::Client::new(),
            auth,
        }
    }

    pub async fn profile(&self) -> AppResult<LinodeProfile> {
        self.get_json(&format!("{LINODE_API_BASE}/profile")).await
    }

    pub async fn list_all_invoices(&self) -> AppResult<Vec<LinodeInvoice>> {
        self.list_all_pages(&format!("{LINODE_API_BASE}/account/invoices"))
            .await
    }

    pub async fn list_invoice_items(&self, invoice_id: i64) -> AppResult<Vec<LinodeInvoiceItem>> {
        self.list_all_pages(&format!(
            "{LINODE_API_BASE}/account/invoices/{invoice_id}/items"
        ))
        .await
    }

    pub async fn list_all_instances(&self) -> AppResult<Vec<LinodeInstance>> {
        self.list_all_pages(&format!("{LINODE_API_BASE}/linode/instances"))
            .await
    }

    pub async fn list_regions(&self) -> AppResult<Vec<LinodeRegion>> {
        self.list_all_pages(&format!("{LINODE_API_BASE}/regions"))
            .await
    }

    pub async fn list_types(&self, region: Option<&str>) -> AppResult<Vec<LinodeType>> {
        let mut url = format!("{LINODE_API_BASE}/linode/types");
        if let Some(region) = region.map(str::trim).filter(|value| !value.is_empty()) {
            url.push_str(&format!("?region={region}"));
        }
        self.list_all_pages(&url).await
    }

    pub async fn list_images(&self) -> AppResult<Vec<LinodeImage>> {
        self.list_all_pages(&format!("{LINODE_API_BASE}/images"))
            .await
    }

    pub async fn list_ssh_keys(&self) -> AppResult<Vec<LinodeSshKey>> {
        self.list_all_pages(&format!("{LINODE_API_BASE}/profile/sshkeys"))
            .await
    }

    pub async fn create_ssh_key(&self, label: String, ssh_key: String) -> AppResult<LinodeSshKey> {
        self.post_json(
            &format!("{LINODE_API_BASE}/profile/sshkeys"),
            &CreateLinodeSshKeyRequest { label, ssh_key },
        )
        .await
    }

    pub async fn list_tags(&self) -> AppResult<Vec<LinodeTag>> {
        self.list_all_pages(&format!("{LINODE_API_BASE}/tags"))
            .await
    }

    pub async fn get_instance(&self, instance_id: i64) -> AppResult<LinodeInstance> {
        self.get_json(&format!("{LINODE_API_BASE}/linode/instances/{instance_id}"))
            .await
    }

    pub async fn create_instance(
        &self,
        request: CreateLinodeInstanceRequest,
    ) -> AppResult<LinodeInstance> {
        self.post_json(&format!("{LINODE_API_BASE}/linode/instances"), &request)
            .await
    }

    pub async fn delete_instance(&self, instance_id: i64) -> AppResult<()> {
        let request = self.authenticated(
            self.http
                .delete(format!("{LINODE_API_BASE}/linode/instances/{instance_id}")),
        );
        self.send_empty(request).await
    }

    pub async fn shutdown_instance(&self, instance_id: i64) -> AppResult<()> {
        let request = self.authenticated(self.http.post(format!(
            "{LINODE_API_BASE}/linode/instances/{instance_id}/shutdown"
        )));
        self.send_empty(request).await
    }

    pub async fn boot_instance(&self, instance_id: i64) -> AppResult<()> {
        let request = self.authenticated(self.http.post(format!(
            "{LINODE_API_BASE}/linode/instances/{instance_id}/boot"
        )));
        self.send_empty(request).await
    }

    pub async fn get_instance_stats(
        &self,
        instance_id: i64,
    ) -> AppResult<LinodeInstanceStatsResponse> {
        self.get_json(&format!(
            "{LINODE_API_BASE}/linode/instances/{instance_id}/stats"
        ))
        .await
    }

    pub async fn get_instance_transfer(
        &self,
        instance_id: i64,
    ) -> AppResult<LinodeInstanceTransfer> {
        self.get_json(&format!(
            "{LINODE_API_BASE}/linode/instances/{instance_id}/transfer"
        ))
        .await
    }

    pub async fn instance_exists(&self, instance_id: i64) -> AppResult<bool> {
        match self.get_instance(instance_id).await {
            Ok(_) => Ok(true),
            Err(error) if is_linode_not_found(&error) => Ok(false),
            Err(error) => Err(error),
        }
    }

    async fn list_all_pages<T>(&self, base_url: &str) -> AppResult<Vec<T>>
    where
        T: serde::de::DeserializeOwned,
    {
        let mut items = Vec::new();
        let mut page = 1_i64;

        loop {
            let separator = if base_url.contains('?') { '&' } else { '?' };
            let url = format!("{base_url}{separator}page={page}&page_size=100");
            let response: LinodeListResponse<T> = self.get_list(&url).await?;
            items.extend(response.data);

            if page >= response.pages {
                break;
            }
            page += 1;
        }

        Ok(items)
    }

    async fn get_list<T>(&self, url: &str) -> AppResult<LinodeListResponse<T>>
    where
        T: serde::de::DeserializeOwned,
    {
        const MAX_ATTEMPTS: u32 = 3;

        for attempt in 1..=MAX_ATTEMPTS {
            match self.get_list_once::<T>(url).await {
                Ok(response) => return Ok(response),
                Err(error) if is_linode_rate_limit(&error) && attempt < MAX_ATTEMPTS => {
                    let delay_ms = 400_u64 * attempt as u64;
                    tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
                }
                Err(error) => return Err(error),
            }
        }

        unreachable!("get_list retry loop must return or break")
    }

    async fn get_list_once<T>(&self, url: &str) -> AppResult<LinodeListResponse<T>>
    where
        T: serde::de::DeserializeOwned,
    {
        let request = self.authenticated(self.http.get(url));
        let response = request
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("Linode API request failed: {error}")))?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Linode API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_linode_error(
                status.as_u16(),
                &body,
            )));
        }

        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Linode API returned unexpected response (HTTP {status}): {error}. Body: {snippet}"
            ))
        })
    }

    async fn get_json<T>(&self, url: &str) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let request = self.authenticated(self.http.get(url));
        self.send_json(request).await
    }

    async fn post_json<T, B>(&self, url: &str, body: &B) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
        B: Serialize + ?Sized,
    {
        let request = self.authenticated(self.http.post(url).json(body));
        self.send_json(request).await
    }

    async fn send_empty(&self, request: reqwest::RequestBuilder) -> AppResult<()> {
        let response = request
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("Linode API request failed: {error}")))?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Linode API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_linode_error(
                status.as_u16(),
                &body,
            )));
        }

        Ok(())
    }

    async fn send_json<T>(&self, request: reqwest::RequestBuilder) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let response = request
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("Linode API request failed: {error}")))?;

        let status = response.status();
        let body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Linode API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_linode_error(
                status.as_u16(),
                &body,
            )));
        }

        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Linode API returned unexpected response (HTTP {status}): {error}. Body: {snippet}"
            ))
        })
    }

    fn authenticated(&self, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        request.header("Authorization", format!("Bearer {}", self.auth.api_token))
    }
}

pub fn parse_image(image: Option<&str>) -> (Option<String>, Option<String>) {
    let Some(image) = image.map(str::trim).filter(|value| !value.is_empty()) else {
        return (None, None);
    };

    let slug = image
        .strip_prefix("linode/")
        .or_else(|| image.strip_prefix("linode\\"))
        .unwrap_or(image);

    if let Some((name, version)) = slug.split_once('/') {
        return (Some(name.to_string()), Some(version.to_string()));
    }

    for prefix in ["ubuntu", "debian", "almalinux", "rocky", "centos", "fedora"] {
        if let Some(version) = slug.strip_prefix(prefix) {
            let version = version.trim_start_matches('-');
            if !version.is_empty() {
                return (Some(prefix.to_string()), Some(version.to_string()));
            }
        }
    }

    if let Some((name, version)) = slug.split_once('-') {
        return (Some(name.to_string()), Some(version.to_string()));
    }

    (Some(slug.to_string()), None)
}

pub fn parse_instance_id_from_label(label: Option<&str>) -> Option<String> {
    let label = label?.trim();
    if label.is_empty() {
        return None;
    }

    let closing = label.rfind(')')?;
    let opening = label[..closing].rfind('(')?;
    let candidate = label[opening + 1..closing].trim();
    if candidate.is_empty() || !candidate.chars().all(|ch| ch.is_ascii_digit()) {
        return None;
    }

    Some(candidate.to_string())
}

pub fn resolve_invoice_instance_id(item: &LinodeInvoiceItem) -> Option<String> {
    item.linode_id
        .map(|value| value.to_string())
        .or_else(|| parse_instance_id_from_label(item.label.as_deref()))
}

pub fn normalize_invoice_date(value: &str) -> String {
    let trimmed = value.trim();
    if trimmed.len() >= 10 {
        trimmed[..10].to_string()
    } else {
        trimmed.to_string()
    }
}

pub fn ipv6_address(value: Option<&str>) -> Option<String> {
    let trimmed = value?.trim();
    if trimmed.is_empty() {
        return None;
    }
    trimmed.split('/').next().map(str::to_string)
}

pub fn region_country_code(region: &str) -> Option<String> {
    let lower = region.trim().to_lowercase();
    if lower.is_empty() {
        return None;
    }

    let prefix = lower.split('-').next()?;
    match prefix {
        "us" => Some("US".to_string()),
        "eu" | "de" | "fr" | "gb" | "nl" | "se" | "it" | "es" => Some(prefix.to_uppercase()),
        "ap" | "sg" | "jp" | "in" | "au" | "id" => Some(prefix.to_uppercase()),
        "ca" => Some("CA".to_string()),
        "br" => Some("BR".to_string()),
        _ => None,
    }
}

pub fn is_linode_not_found(error: &AppError) -> bool {
    match error {
        AppError::BadRequest(message) => message.to_lowercase().contains("http 404"),
        _ => false,
    }
}

fn is_linode_rate_limit(error: &AppError) -> bool {
    match error {
        AppError::BadRequest(message) => {
            let lower = message.to_lowercase();
            lower.contains("429") || lower.contains("rate limit")
        }
        _ => false,
    }
}

fn format_linode_error(http_status: u16, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<LinodeErrorResponse>(body) {
        if !parsed.errors.is_empty() {
            let messages = parsed
                .errors
                .iter()
                .map(|error| error.reason.as_str())
                .collect::<Vec<_>>()
                .join("; ");
            return format!("HTTP {http_status}: {messages}");
        }
    }

    let snippet: String = body.chars().take(240).collect();
    format!("Linode API request failed (HTTP {http_status}): {snippet}")
}

#[cfg(test)]
mod tests {
    use super::{
        ipv6_address, normalize_invoice_date, parse_image, parse_instance_id_from_label,
        region_country_code, resolve_invoice_instance_id, LinodeInvoiceItem, LinodeType,
        LINODE_HOURS_PER_MONTH,
    };

    #[test]
    fn parse_linode_image_slug() {
        let (os_name, os_version) = parse_image(Some("linode/ubuntu24.04"));
        assert_eq!(os_name.as_deref(), Some("ubuntu"));
        assert_eq!(os_version.as_deref(), Some("24.04"));
    }

    #[test]
    fn linode_type_accepts_null_monthly_price() {
        // Linode currently returns monthly: null for some GPU and G8 plans.
        let json = r#"{
            "id": "g1-gpu-rtx6000-1",
            "label": "Dedicated 32GB + RTX6000 GPU x1",
            "class": "gpu",
            "memory": 32768,
            "vcpus": 8,
            "disk": 655360,
            "transfer": 16000,
            "price": { "hourly": 1.5, "monthly": null },
            "network_out": 10000,
            "deprecated": false
        }"#;
        let mut plan: LinodeType = serde_json::from_str(json).expect("deserialize type");
        assert_eq!(plan.price.hourly, 1.5);
        assert_eq!(plan.price.monthly, 0.0);
        plan.normalize_price();
        assert!((plan.price.monthly - 1.5 * LINODE_HOURS_PER_MONTH).abs() < f64::EPSILON);
    }

    #[test]
    fn linode_type_keeps_explicit_monthly_price() {
        let json = r#"{
            "id": "g6-nanode-1",
            "label": "Nanode 1GB",
            "class": "nanode",
            "memory": 1024,
            "vcpus": 1,
            "disk": 25600,
            "transfer": 1000,
            "price": { "hourly": 0.0075, "monthly": 5.0 },
            "deprecated": false
        }"#;
        let mut plan: LinodeType = serde_json::from_str(json).expect("deserialize type");
        plan.normalize_price();
        assert_eq!(plan.price.monthly, 5.0);
    }

    #[test]
    fn ipv6_strips_prefix_length() {
        assert_eq!(
            ipv6_address(Some("2600:3c17::2000:f0ff:fe11:ab58/128")).as_deref(),
            Some("2600:3c17::2000:f0ff:fe11:ab58")
        );
    }

    #[test]
    fn region_maps_country_prefix() {
        assert_eq!(region_country_code("eu-central").as_deref(), Some("EU"));
        assert_eq!(region_country_code("de-fra-2").as_deref(), Some("DE"));
    }

    #[test]
    fn parse_instance_id_from_invoice_label() {
        assert_eq!(
            parse_instance_id_from_label(Some("Nanode 1GB - chat4 (79814257)")).as_deref(),
            Some("79814257")
        );
        assert_eq!(
            parse_instance_id_from_label(Some("Promotion Credits")).as_deref(),
            None
        );
    }

    #[test]
    fn resolve_invoice_instance_id_prefers_field() {
        let item = LinodeInvoiceItem {
            label: Some("Nanode 1GB - chat4 (79814257)".to_string()),
            item_type: Some("hourly".to_string()),
            amount: 5.0,
            total: Some(5.0),
            from: None,
            to: None,
            linode_id: Some(123),
        };
        assert_eq!(resolve_invoice_instance_id(&item).as_deref(), Some("123"));
    }

    #[test]
    fn normalize_invoice_date_truncates_iso_datetime() {
        assert_eq!(normalize_invoice_date("2025-11-01T05:05:01"), "2025-11-01");
    }
}
