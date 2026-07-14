use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use tokio::sync::RwLock;

use crate::error::{AppError, AppResult};

const DEFAULT_ENDPOINT: &str = "ovh-ca";

pub fn endpoint_base(endpoint: &str) -> AppResult<&'static str> {
    match endpoint.trim() {
        "ovh-eu" => Ok("https://eu.api.ovh.com/1.0"),
        "ovh-us" => Ok("https://api.us.ovhcloud.com/1.0"),
        "ovh-ca" | "" => Ok("https://ca.api.ovh.com/1.0"),
        other => Err(AppError::BadRequest(format!(
            "unsupported OVH endpoint `{other}` (expected ovh-eu, ovh-us, or ovh-ca)"
        ))),
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OvhAuth {
    pub application_key: String,
    pub application_secret: String,
    pub consumer_key: String,
    pub endpoint: String,
}

impl OvhAuth {
    pub fn normalized_endpoint(&self) -> String {
        let endpoint = self.endpoint.trim();
        if endpoint.is_empty() {
            DEFAULT_ENDPOINT.to_string()
        } else {
            endpoint.to_string()
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OvhServerKind {
    Vps,
    Dedicated,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OvhMeProfile {
    pub firstname: String,
    pub name: String,
    pub nichandle: String,
    pub email: String,
    pub country: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OvhCurrentCredential {
    #[serde(default)]
    pub expiration: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OvhServer {
    pub service_name: String,
    pub kind: OvhServerKind,
    pub display_name: String,
    pub state: String,
    pub region: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub server_type: Option<String>,
    pub os_name: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
struct OvhVpsDetails {
    name: String,
    state: String,
    #[serde(default)]
    zone: Option<String>,
    #[serde(default)]
    vcore: Option<i64>,
    #[serde(default, rename = "memoryLimit")]
    memory_limit: Option<i64>,
    #[serde(default)]
    model: Option<serde_json::Value>,
}

#[derive(Debug, Clone, Deserialize)]
struct OvhDedicatedDetails {
    reverse: Option<String>,
    ip: Option<String>,
    datacenter: Option<String>,
    #[serde(rename = "commercialRange")]
    commercial_range: Option<String>,
    os: Option<String>,
    state: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OvhErrorResponse {
    message: String,
}

#[derive(Clone, Debug)]
pub struct OvhClient {
    http: reqwest::Client,
    auth: OvhAuth,
    base_url: String,
    time_delta: Arc<RwLock<Option<i64>>>,
}

impl OvhClient {
    pub fn new(auth: OvhAuth) -> AppResult<Self> {
        let base_url = endpoint_base(&auth.normalized_endpoint())?.to_string();
        Ok(Self {
            http: reqwest::Client::new(),
            auth,
            base_url,
            time_delta: Arc::new(RwLock::new(None)),
        })
    }

    pub async fn me(&self) -> AppResult<OvhMeProfile> {
        self.get_json("/me").await
    }

    pub async fn current_credential_expiration(&self) -> AppResult<Option<String>> {
        let credential: OvhCurrentCredential = self.get_json("/auth/currentCredential").await?;
        Ok(normalize_ovh_expiration(credential.expiration.as_deref()))
    }

    pub async fn fetch_consumer_key_expiration(&self) -> Option<String> {
        self.current_credential_expiration()
            .await
            .ok()
            .flatten()
            .and_then(|value| normalize_ovh_expiration(Some(value.as_str())))
    }

    pub async fn list_all_servers(&self) -> AppResult<Vec<OvhServer>> {
        let mut servers = Vec::new();
        servers.extend(self.list_vps_servers().await?);
        servers.extend(self.list_dedicated_servers().await?);
        Ok(servers)
    }

    async fn list_vps_servers(&self) -> AppResult<Vec<OvhServer>> {
        let names: Vec<String> = self.get_json("/vps/").await?;
        let mut servers = Vec::with_capacity(names.len());
        for service_name in names {
            if let Ok(server) = self.fetch_vps_server(&service_name).await {
                servers.push(server);
            }
        }
        Ok(servers)
    }

    async fn list_dedicated_servers(&self) -> AppResult<Vec<OvhServer>> {
        let names: Vec<String> = self.get_json("/dedicated/server/").await?;
        let mut servers = Vec::with_capacity(names.len());
        for service_name in names {
            if let Ok(server) = self.fetch_dedicated_server(&service_name).await {
                servers.push(server);
            }
        }
        Ok(servers)
    }

    async fn fetch_vps_server(&self, service_name: &str) -> AppResult<OvhServer> {
        let details: OvhVpsDetails = self.get_json(&format!("/vps/{service_name}")).await?;
        let ips: Vec<String> = self
            .get_json(&format!("/vps/{service_name}/ips"))
            .await
            .unwrap_or_default();
        let (ipv4, ipv6) = split_ips(&ips);

        Ok(OvhServer {
            service_name: service_name.to_string(),
            kind: OvhServerKind::Vps,
            display_name: details.name,
            state: details.state,
            region: details.zone,
            ipv4,
            ipv6,
            server_type: vps_model_name(details.model.as_ref()),
            os_name: None,
            cpu_cores: details.vcore,
            ram_gb: details.memory_limit.map(|mb| (mb + 1023) / 1024),
        })
    }

    async fn fetch_dedicated_server(&self, service_name: &str) -> AppResult<OvhServer> {
        let details: OvhDedicatedDetails = self
            .get_json(&format!("/dedicated/server/{service_name}"))
            .await?;

        Ok(OvhServer {
            service_name: service_name.to_string(),
            kind: OvhServerKind::Dedicated,
            display_name: details
                .reverse
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| service_name.to_string()),
            state: details.state.unwrap_or_else(|| "unknown".to_string()),
            region: details.datacenter,
            ipv4: details.ip,
            ipv6: None,
            server_type: details.commercial_range,
            os_name: details.os,
            cpu_cores: None,
            ram_gb: None,
        })
    }

    async fn get_json<T>(&self, path: &str) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let body = self.request("GET", path, "").await?;
        serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "OVH API returned unexpected response: {error}. Body: {snippet}"
            ))
        })
    }

    async fn request(&self, method: &str, path: &str, body: &str) -> AppResult<String> {
        let url = format!("{}{}", self.base_url, path);
        let timestamp = self.timestamp().await?;
        let signature = self.sign(method, &url, body, timestamp);

        let mut builder = self.http.request(
            method
                .parse()
                .map_err(|_| AppError::BadRequest(format!("invalid HTTP method: {method}")))?,
            &url,
        );

        builder = builder
            .header("X-Ovh-Application", &self.auth.application_key)
            .header("X-Ovh-Consumer", &self.auth.consumer_key)
            .header("X-Ovh-Timestamp", timestamp.to_string())
            .header("X-Ovh-Signature", signature)
            .header("Content-Type", "application/json");

        if !body.is_empty() {
            builder = builder.body(body.to_string());
        }

        let response = builder
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("OVH API request failed: {error}")))?;

        let status = response.status();
        let response_body = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("OVH API read failed: {error}")))?;

        if !status.is_success() {
            return Err(AppError::BadRequest(format_ovh_error(
                status.as_u16(),
                &response_body,
            )));
        }

        Ok(response_body)
    }

    async fn timestamp(&self) -> AppResult<i64> {
        {
            let guard = self.time_delta.read().await;
            if let Some(delta) = *guard {
                return Ok(current_unix_secs()? + delta);
            }
        }

        let response = self
            .http
            .get(format!("{}/auth/time", self.base_url))
            .timeout(Duration::from_secs(30))
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("OVH time sync failed: {error}")))?;

        let server_time = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("OVH time read failed: {error}")))?
            .trim()
            .parse::<i64>()
            .map_err(|error| AppError::BadRequest(format!("OVH time parse failed: {error}")))?;

        let delta = server_time - current_unix_secs()?;
        *self.time_delta.write().await = Some(delta);
        Ok(server_time)
    }

    fn sign(&self, method: &str, url: &str, body: &str, timestamp: i64) -> String {
        let raw = format!(
            "{}+{}+{}+{}+{}+{}",
            self.auth.application_secret, self.auth.consumer_key, method, url, body, timestamp
        );
        let digest = Sha1::digest(raw.as_bytes());
        format!("$1${digest:x}")
    }
}

pub fn ovh_server_id(kind: OvhServerKind, service_name: &str) -> String {
    let prefix = match kind {
        OvhServerKind::Vps => "vps",
        OvhServerKind::Dedicated => "dedicated",
    };
    format!("{prefix}:{service_name}")
}

pub fn ipv6_address(value: Option<&str>) -> Option<String> {
    let trimmed = value?.trim();
    if trimmed.is_empty() {
        return None;
    }
    trimmed.split('/').next().map(str::to_string)
}

fn split_ips(ips: &[String]) -> (Option<String>, Option<String>) {
    let mut ipv4 = None;
    let mut ipv6 = None;
    for ip in ips {
        let trimmed = ip.trim();
        if trimmed.is_empty() {
            continue;
        }
        if trimmed.contains(':') {
            ipv6.get_or_insert_with(|| trimmed.to_string());
        } else {
            ipv4.get_or_insert_with(|| trimmed.to_string());
        }
    }
    (
        ipv4,
        ipv6.map(|value| ipv6_address(Some(&value)).unwrap_or(value)),
    )
}

fn vps_model_name(model: Option<&serde_json::Value>) -> Option<String> {
    let value = model?;
    if let Some(name) = value.as_str() {
        return Some(name.to_string());
    }
    value
        .get("name")
        .and_then(|item| item.as_str())
        .map(str::to_string)
}

fn current_unix_secs() -> AppResult<i64> {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .map_err(|error| AppError::BadRequest(format!("system clock error: {error}")))
}

pub fn normalize_ovh_expiration(value: Option<&str>) -> Option<String> {
    let trimmed = value?.trim();
    if trimmed.is_empty() {
        return None;
    }
    Some(trimmed.to_string())
}

fn format_ovh_error(http_status: u16, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<OvhErrorResponse>(body) {
        if !parsed.message.is_empty() {
            return format!("HTTP {http_status}: {}", parsed.message);
        }
    }

    let snippet: String = body.chars().take(240).collect();
    format!("OVH API request failed (HTTP {http_status}): {snippet}")
}

#[cfg(test)]
mod tests {
    use super::{normalize_ovh_expiration, ovh_server_id, split_ips, OvhServerKind};

    #[test]
    fn normalize_ovh_expiration_trims_and_drops_empty() {
        assert_eq!(
            normalize_ovh_expiration(Some(" 2017-07-12T08:08:44+02:00 ")),
            Some("2017-07-12T08:08:44+02:00".to_string())
        );
        assert_eq!(normalize_ovh_expiration(Some("")), None);
        assert_eq!(normalize_ovh_expiration(None), None);
    }

    #[test]
    fn ovh_server_id_prefixes_kind() {
        assert_eq!(ovh_server_id(OvhServerKind::Vps, "vps123"), "vps:vps123");
        assert_eq!(
            ovh_server_id(OvhServerKind::Dedicated, "ns1.example.net"),
            "dedicated:ns1.example.net"
        );
    }

    #[test]
    fn split_ips_detects_families() {
        let (ipv4, ipv6) = split_ips(&["203.0.113.10".to_string(), "2001:db8::1/64".to_string()]);
        assert_eq!(ipv4.as_deref(), Some("203.0.113.10"));
        assert_eq!(ipv6.as_deref(), Some("2001:db8::1"));
    }
}
