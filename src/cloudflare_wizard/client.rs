use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

const CF_API_BASE: &str = "https://api.cloudflare.com/client/v4";

#[derive(Debug, Clone)]
pub enum CloudflareAuth {
    ApiToken(String),
    GlobalApiKey { email: String, key: String },
}

impl CloudflareAuth {
    pub fn from_token(token: String) -> Self {
        Self::ApiToken(token)
    }

    pub fn token_prefix_hint(token: &str) -> Option<&'static str> {
        if token.starts_with("cfat_") {
            Some(
                "This is an Account API Token (cfat_). Cloudflare returns HTTP 403 for DNS \
                 on many account tokens even when zone listing works. Create a User API Token \
                 (cfut_) from My Profile → API Tokens (not Manage Account → Account API Tokens) \
                 with Zone → DNS → Read and Zone → Zone → Read on All zones.",
            )
        } else if token.starts_with("cfut_") {
            None
        } else {
            Some(
                "For DNS import, use a User API Token from My Profile → API Tokens with \
                 Zone → DNS → Read and Zone → Zone → Read.",
            )
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
pub struct CfZone {
    pub id: String,
    pub name: String,
    pub status: String,
    pub account: CfAccountRef,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CfAccountRef {
    pub id: String,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CfAccount {
    pub id: String,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CfRegistrarDomain {
    pub name: Option<String>,
    pub id: Option<String>,
    #[serde(default)]
    pub registered_at: Option<String>,
    pub created_at: Option<String>,
    pub expires_at: Option<String>,
    pub current_registrar: Option<String>,
    pub auto_renew: Option<bool>,
    pub privacy: Option<bool>,
    pub available: Option<bool>,
    pub can_register: Option<bool>,
    #[serde(default)]
    pub cloudflare_registration: Option<bool>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CfDnsRecord {
    pub id: String,
    #[serde(rename = "type")]
    pub record_type: String,
    pub name: String,
    pub content: String,
    pub ttl: i64,
    pub proxied: Option<bool>,
    pub priority: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct CfListResponse<T> {
    success: bool,
    result: Option<Vec<T>>,
    result_info: Option<CfResultInfo>,
    #[serde(default)]
    errors: Vec<CfApiError>,
}

#[derive(Debug, Deserialize)]
struct CfResultInfo {
    total_pages: i64,
}

#[derive(Debug, Deserialize)]
struct CfApiError {
    code: Option<i64>,
    message: String,
}

#[derive(Clone, Debug)]
pub struct CloudflareClient {
    http: reqwest::Client,
    auth: CloudflareAuth,
}

impl CloudflareClient {
    pub fn new(auth: CloudflareAuth) -> Self {
        Self {
            http: reqwest::Client::new(),
            auth,
        }
    }

    pub async fn list_accounts(&self) -> AppResult<Vec<CfAccount>> {
        let url = format!("{CF_API_BASE}/accounts?per_page=50");
        let response: CfListResponse<CfAccount> = self.get_list(&url).await?;
        Ok(response.result.unwrap_or_default())
    }

    pub async fn list_all_registrar_domains(
        &self,
        account_id: &str,
    ) -> AppResult<Vec<CfRegistrarDomain>> {
        let mut domains = Vec::new();
        let mut page = 0_i64;

        loop {
            let url = format!(
                "{CF_API_BASE}/accounts/{account_id}/registrar/domains?per_page=50&page={page}"
            );
            let response: CfListResponse<CfRegistrarDomain> = self.get_list(&url).await?;
            domains.extend(response.result.unwrap_or_default());

            let total_pages = response
                .result_info
                .map(|info| info.total_pages)
                .unwrap_or(1);
            if page >= total_pages - 1 {
                break;
            }
            page += 1;
        }

        Ok(domains)
    }

    pub async fn list_all_zones(&self) -> AppResult<Vec<CfZone>> {
        let mut zones = Vec::new();
        let mut page = 1_i64;

        loop {
            let url = format!("{CF_API_BASE}/zones?per_page=50&page={page}");
            let response: CfListResponse<CfZone> = self.get_list(&url).await?;
            zones.extend(response.result.unwrap_or_default());

            let total_pages = response
                .result_info
                .map(|info| info.total_pages)
                .unwrap_or(1);
            if page >= total_pages {
                break;
            }
            page += 1;
        }

        Ok(zones)
    }

    pub async fn create_dns_record(
        &self,
        zone_id: &str,
        body: &CfDnsRecordUpsert,
    ) -> AppResult<CfDnsRecord> {
        let url = format!("{CF_API_BASE}/zones/{zone_id}/dns_records");
        self.send_json(reqwest::Method::POST, &url, Some(body))
            .await
    }

    pub async fn update_dns_record(
        &self,
        zone_id: &str,
        record_id: &str,
        body: &CfDnsRecordUpsert,
    ) -> AppResult<CfDnsRecord> {
        let url = format!("{CF_API_BASE}/zones/{zone_id}/dns_records/{record_id}");
        self.send_json(reqwest::Method::PATCH, &url, Some(body))
            .await
    }

    pub async fn delete_dns_record(&self, zone_id: &str, record_id: &str) -> AppResult<()> {
        let url = format!("{CF_API_BASE}/zones/{zone_id}/dns_records/{record_id}");
        self.send_empty(reqwest::Method::DELETE, &url).await
    }

    pub async fn list_zone_dns_records(&self, zone_id: &str) -> AppResult<Vec<CfDnsRecord>> {
        let mut records = Vec::new();
        let mut page = 1_i64;

        loop {
            let url = format!("{CF_API_BASE}/zones/{zone_id}/dns_records?per_page=100&page={page}");
            let response: CfListResponse<CfDnsRecord> = self.get_list(&url).await?;
            records.extend(response.result.unwrap_or_default());

            let total_pages = response
                .result_info
                .map(|info| info.total_pages)
                .unwrap_or(1);
            if page >= total_pages {
                break;
            }
            page += 1;
        }

        Ok(records)
    }

    async fn get_list<T>(&self, url: &str) -> AppResult<CfListResponse<T>>
    where
        T: serde::de::DeserializeOwned,
    {
        const MAX_ATTEMPTS: u32 = 3;

        for attempt in 1..=MAX_ATTEMPTS {
            match self.get_list_once::<T>(url).await {
                Ok(response) => return Ok(response),
                Err(error) if is_cloudflare_rate_limit(&error) && attempt < MAX_ATTEMPTS => {
                    let delay_ms = 400_u64 * attempt as u64;
                    tokio::time::sleep(std::time::Duration::from_millis(delay_ms)).await;
                }
                Err(error) => return Err(error),
            }
        }

        unreachable!("get_list retry loop must return or break")
    }

    async fn get_list_once<T>(&self, url: &str) -> AppResult<CfListResponse<T>>
    where
        T: serde::de::DeserializeOwned,
    {
        let request = self.authenticated(self.http.get(url));
        let response = request.send().await.map_err(|error| {
            AppError::BadRequest(format!("Cloudflare API request failed: {error}"))
        })?;

        let status = response.status();
        let body = response.text().await.map_err(|error| {
            AppError::BadRequest(format!("Cloudflare API read failed: {error}"))
        })?;

        let parsed: CfListResponse<T> = serde_json::from_str(&body).map_err(|error| {
            let snippet: String = body.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Cloudflare API returned unexpected response (HTTP {status}): {error}. Body: {snippet}"
            ))
        })?;

        if !parsed.success {
            let message = format_cloudflare_errors(status.as_u16(), &parsed.errors);
            return Err(AppError::BadRequest(message));
        }

        Ok(parsed)
    }

    async fn send_json<T, B>(
        &self,
        method: reqwest::Method,
        url: &str,
        body: Option<&B>,
    ) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
        B: Serialize + ?Sized,
    {
        let mut request = self.authenticated(self.http.request(method, url));
        if let Some(payload) = body {
            request = request.json(payload);
        }

        let response = request.send().await.map_err(|error| {
            AppError::BadRequest(format!("Cloudflare API request failed: {error}"))
        })?;

        let status = response.status();
        let text = response.text().await.map_err(|error| {
            AppError::BadRequest(format!("Cloudflare API read failed: {error}"))
        })?;

        let parsed: CfSingleResponse<T> = serde_json::from_str(&text).map_err(|error| {
            let snippet: String = text.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Cloudflare API returned unexpected response (HTTP {status}): {error}. Body: {snippet}"
            ))
        })?;

        if !parsed.success {
            let message = format_cloudflare_errors(status.as_u16(), &parsed.errors);
            return Err(AppError::BadRequest(message));
        }

        parsed.result.ok_or_else(|| {
            AppError::BadRequest(format!(
                "Cloudflare API returned empty result (HTTP {status})"
            ))
        })
    }

    async fn send_empty(&self, method: reqwest::Method, url: &str) -> AppResult<()> {
        let request = self.authenticated(self.http.request(method, url));
        let response = request.send().await.map_err(|error| {
            AppError::BadRequest(format!("Cloudflare API request failed: {error}"))
        })?;

        let status = response.status();
        let text = response.text().await.map_err(|error| {
            AppError::BadRequest(format!("Cloudflare API read failed: {error}"))
        })?;

        if text.trim().is_empty() {
            if status.is_success() {
                return Ok(());
            }
            return Err(AppError::BadRequest(format!(
                "Cloudflare API request failed (HTTP {status})"
            )));
        }

        let parsed: CfSingleResponse<serde_json::Value> =
            serde_json::from_str(&text).map_err(|error| {
                let snippet: String = text.chars().take(240).collect();
                AppError::BadRequest(format!(
                    "Cloudflare API returned unexpected response (HTTP {status}): {error}. Body: {snippet}"
                ))
            })?;

        if !parsed.success {
            let message = format_cloudflare_errors(status.as_u16(), &parsed.errors);
            return Err(AppError::BadRequest(message));
        }

        Ok(())
    }

    fn authenticated(&self, request: reqwest::RequestBuilder) -> reqwest::RequestBuilder {
        match &self.auth {
            CloudflareAuth::ApiToken(token) => {
                request.header("Authorization", format!("Bearer {token}"))
            }
            CloudflareAuth::GlobalApiKey { email, key } => request
                .header("X-Auth-Email", email.as_str())
                .header("X-Auth-Key", key.as_str()),
        }
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct CfDnsRecordUpsert {
    #[serde(rename = "type")]
    pub record_type: String,
    pub name: String,
    pub content: String,
    pub ttl: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proxied: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub priority: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct CfSingleResponse<T> {
    success: bool,
    result: Option<T>,
    #[serde(default)]
    errors: Vec<CfApiError>,
}

pub fn cf_record_name(host: &str, zone_name: &str) -> String {
    let trimmed = host.trim();
    if trimmed.is_empty() || trimmed == "@" {
        zone_name.to_string()
    } else {
        format!("{trimmed}.{zone_name}")
    }
}

fn is_cloudflare_rate_limit(error: &AppError) -> bool {
    match error {
        AppError::BadRequest(message) => {
            let lower = message.to_lowercase();
            lower.contains("429") || lower.contains("rate limit") || lower.contains("10429")
        }
        _ => false,
    }
}

fn format_cloudflare_errors(http_status: u16, errors: &[CfApiError]) -> String {
    if errors.is_empty() {
        return format!("Cloudflare API request failed (HTTP {http_status})");
    }

    errors
        .iter()
        .map(|error| {
            if let Some(code) = error.code {
                format!("HTTP {http_status} / Cloudflare {code}: {}", error.message)
            } else {
                format!("HTTP {http_status}: {}", error.message)
            }
        })
        .collect::<Vec<_>>()
        .join("; ")
}

pub fn iso_timestamp_to_date(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.len() >= 10 {
        Some(trimmed[..10].to_string())
    } else {
        None
    }
}

pub fn registrar_domain_name(domain: &CfRegistrarDomain) -> Option<String> {
    domain
        .name
        .as_ref()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
}

pub fn normalize_domain_name(name: &str) -> String {
    name.trim().to_lowercase()
}

pub fn is_owned_registrar_domain(domain: &CfRegistrarDomain) -> bool {
    if registrar_domain_name(domain).is_none() {
        return false;
    }

    if domain.available == Some(true) || domain.can_register == Some(true) {
        return false;
    }

    true
}

pub fn dns_host_from_name(record_name: &str, zone_name: &str) -> String {
    if record_name == zone_name {
        return "@".to_string();
    }

    let suffix = format!(".{zone_name}");
    if let Some(prefix) = record_name.strip_suffix(&suffix) {
        if prefix.is_empty() {
            "@".to_string()
        } else {
            prefix.to_string()
        }
    } else {
        record_name.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::{
        dns_host_from_name, format_cloudflare_errors, is_owned_registrar_domain,
        iso_timestamp_to_date, normalize_domain_name, registrar_domain_name, CfApiError,
        CfRegistrarDomain,
    };

    #[test]
    fn apex_record_maps_to_at() {
        assert_eq!(dns_host_from_name("example.com", "example.com"), "@");
    }

    #[test]
    fn subdomain_strips_zone_suffix() {
        assert_eq!(dns_host_from_name("www.example.com", "example.com"), "www");
    }

    #[test]
    fn iso_timestamp_to_date_trims_to_day() {
        assert_eq!(
            iso_timestamp_to_date("2018-08-28T17:26:26Z").as_deref(),
            Some("2018-08-28")
        );
    }

    #[test]
    fn registrar_domain_name_normalizes_case() {
        let domain = CfRegistrarDomain {
            name: Some("Example.COM".into()),
            id: None,
            registered_at: None,
            created_at: None,
            expires_at: None,
            current_registrar: None,
            auto_renew: None,
            privacy: None,
            available: None,
            can_register: None,
            cloudflare_registration: None,
        };
        assert_eq!(
            registrar_domain_name(&domain).as_deref(),
            Some("Example.COM")
        );
        assert_eq!(normalize_domain_name("Example.COM"), "example.com");
    }

    #[test]
    fn owned_registrar_domain_rejects_available_names() {
        let domain = CfRegistrarDomain {
            name: Some("example.com".into()),
            id: None,
            registered_at: None,
            created_at: None,
            expires_at: None,
            current_registrar: None,
            auto_renew: None,
            privacy: None,
            available: Some(true),
            can_register: None,
            cloudflare_registration: None,
        };
        assert!(!is_owned_registrar_domain(&domain));
    }

    #[test]
    fn registrar_domain_deserializes_registered_at() {
        let domain: CfRegistrarDomain = serde_json::from_str(
            r#"{"name":"fixmyresume.app","registered_at":"2025-10-08T07:55:00.652Z","expires_at":"2026-10-08T07:55:00.000Z","cloudflare_registration":true}"#,
        )
        .expect("json");
        assert_eq!(
            domain.registered_at.as_deref(),
            Some("2025-10-08T07:55:00.652Z")
        );
        assert_eq!(domain.cloudflare_registration, Some(true));
    }

    #[test]
    fn format_cloudflare_errors_joins_messages() {
        let errors = vec![
            CfApiError {
                code: Some(1001),
                message: "auth failed".into(),
            },
            CfApiError {
                code: None,
                message: "rate limited".into(),
            },
        ];
        let message = format_cloudflare_errors(403, &errors);
        assert!(message.contains("HTTP 403"));
        assert!(message.contains("auth failed"));
        assert!(message.contains("rate limited"));
    }
}
