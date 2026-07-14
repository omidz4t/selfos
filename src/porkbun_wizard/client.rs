use serde::de;
use serde::{Deserialize, Deserializer, Serialize};

use crate::error::{AppError, AppResult};

mod pb_deser {
    use super::*;

    #[derive(Deserialize)]
    #[serde(untagged)]
    enum NumericValue {
        Int(i64),
        String(String),
        Bool(bool),
    }

    fn parse_numeric_value(value: NumericValue) -> Result<i64, String> {
        match value {
            NumericValue::Int(value) => Ok(value),
            NumericValue::Bool(value) => Ok(i64::from(value)),
            NumericValue::String(value) => {
                let trimmed = value.trim();
                if trimmed.is_empty() {
                    return Err("empty numeric string".to_string());
                }
                trimmed
                    .parse::<i64>()
                    .map_err(|_| format!("invalid numeric string: {value}"))
            }
        }
    }

    pub fn optional_i64_or_string<'de, D>(deserializer: D) -> Result<Option<i64>, D::Error>
    where
        D: Deserializer<'de>,
    {
        match Option::<NumericValue>::deserialize(deserializer)? {
            None => Ok(None),
            Some(value) => parse_numeric_value(value)
                .map(Some)
                .map_err(de::Error::custom),
        }
    }

    pub fn string_or_int<'de, D>(deserializer: D) -> Result<String, D::Error>
    where
        D: Deserializer<'de>,
    {
        match NumericValue::deserialize(deserializer)? {
            NumericValue::Int(value) => Ok(value.to_string()),
            NumericValue::Bool(value) => Ok(i64::from(value).to_string()),
            NumericValue::String(value) => Ok(value),
        }
    }
}

const PB_API_BASE: &str = "https://api.porkbun.com/api/json/v3";

#[derive(Debug, Clone)]
pub struct PorkbunAuth {
    pub api_key: String,
    pub secret_api_key: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PbDomain {
    pub domain: String,
    pub status: String,
    #[serde(default)]
    pub tld: Option<String>,
    #[serde(default, rename = "createDate")]
    pub create_date: Option<String>,
    #[serde(default, rename = "expireDate")]
    pub expire_date: Option<String>,
    #[serde(
        default,
        rename = "securityLock",
        deserialize_with = "pb_deser::optional_i64_or_string"
    )]
    pub security_lock: Option<i64>,
    #[serde(
        default,
        rename = "autoRenew",
        deserialize_with = "pb_deser::optional_i64_or_string"
    )]
    pub auto_renew: Option<i64>,
    #[serde(
        default,
        rename = "whoisPrivacy",
        deserialize_with = "pb_deser::optional_i64_or_string"
    )]
    pub whois_privacy: Option<i64>,
    #[serde(
        default,
        rename = "apiAccess",
        deserialize_with = "pb_deser::optional_i64_or_string"
    )]
    pub api_access: Option<i64>,
    #[serde(
        default,
        rename = "notLocal",
        deserialize_with = "pb_deser::optional_i64_or_string"
    )]
    pub not_local: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct PbDnsRecord {
    #[serde(deserialize_with = "pb_deser::string_or_int")]
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub record_type: String,
    pub content: String,
    pub ttl: String,
    #[serde(default)]
    pub prio: Option<String>,
}

#[derive(Debug, Deserialize)]
struct PbBasicResponse {
    status: String,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    code: Option<String>,
}

#[derive(Debug, Deserialize)]
struct PbPingResponse {
    status: String,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    code: Option<String>,
    #[serde(default, rename = "credentialsValid")]
    credentials_valid: Option<bool>,
}

#[derive(Debug, Deserialize)]
struct PbDomainListResponse {
    status: String,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    code: Option<String>,
    #[serde(default, deserialize_with = "pb_deser::optional_i64_or_string")]
    #[allow(dead_code)]
    count: Option<i64>,
    #[serde(default)]
    domains: Vec<PbDomain>,
}

#[derive(Debug, Deserialize)]
struct PbDnsRecordsResponse {
    status: String,
    #[serde(default)]
    message: Option<String>,
    #[serde(default)]
    code: Option<String>,
    #[serde(default)]
    records: Vec<PbDnsRecord>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PbDnsRecordUpsert {
    #[serde(rename = "type")]
    pub record_type: String,
    pub name: String,
    pub content: String,
    pub ttl: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub prio: Option<i64>,
}

#[derive(Clone, Debug)]
pub struct PorkbunClient {
    http: reqwest::Client,
    auth: PorkbunAuth,
}

impl PorkbunClient {
    pub fn new(auth: PorkbunAuth) -> Self {
        Self {
            http: reqwest::Client::new(),
            auth,
        }
    }

    pub async fn get_account_balance(&self) -> AppResult<(i64, String)> {
        #[derive(Deserialize)]
        struct BalanceResponse {
            status: String,
            #[serde(default)]
            message: Option<String>,
            #[serde(default)]
            code: Option<String>,
            #[serde(default, deserialize_with = "pb_deser::optional_i64_or_string")]
            balance: Option<i64>,
            #[serde(default)]
            display: Option<String>,
        }

        let response: BalanceResponse = self.get_authenticated("/account/balance").await?;
        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }

        let cents = response.balance.unwrap_or(0);
        let display = response
            .display
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| format!("${:.2}", cents as f64 / 100.0));

        Ok((cents, display))
    }

    pub async fn check_domain_renewal_price(&self, domain: &str) -> AppResult<Option<f64>> {
        #[derive(Deserialize)]
        struct CheckDomainResponse {
            status: String,
            #[serde(default)]
            message: Option<String>,
            #[serde(default)]
            code: Option<String>,
            #[serde(default)]
            response: Option<serde_json::Value>,
        }

        let path = format!("/domain/checkDomain/{domain}");
        let response: CheckDomainResponse = self.post_json(&path, &serde_json::json!({})).await?;
        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }

        let Some(payload) = response.response else {
            return Ok(None);
        };

        Ok(extract_renewal_price(&payload))
    }

    pub async fn ping(&self) -> AppResult<()> {
        let response: PbPingResponse = self.post_json("/ping", &serde_json::json!({})).await?;
        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }
        if response.credentials_valid == Some(false) {
            return Err(AppError::BadRequest(
                "Porkbun API credentials are invalid".to_string(),
            ));
        }
        Ok(())
    }

    pub async fn list_all_domains(&self) -> AppResult<Vec<PbDomain>> {
        let mut domains = Vec::new();
        let mut start = 0_i64;

        loop {
            let response: PbDomainListResponse = self
                .get_authenticated_with_query("/domain/listAll", &[("start", start.to_string())])
                .await?;

            if response.status != "SUCCESS" {
                return Err(porkbun_error(
                    &response.status,
                    response.message,
                    response.code,
                ));
            }

            let batch = response.domains;
            let batch_len = batch.len();
            domains.extend(batch);

            if batch_len < 1000 {
                break;
            }
            start += batch_len as i64;
        }

        Ok(domains)
    }

    pub async fn retrieve_dns_records(&self, domain: &str) -> AppResult<Vec<PbDnsRecord>> {
        let path = format!("/dns/retrieve/{domain}");
        let response: PbDnsRecordsResponse = self.get_authenticated(&path).await?;

        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }

        Ok(response.records)
    }

    /// Registry nameservers for a domain (`GET /domain/getNs/{domain}`).
    pub async fn get_nameservers(&self, domain: &str) -> AppResult<Vec<String>> {
        #[derive(Deserialize)]
        struct PbNsResponse {
            status: String,
            #[serde(default)]
            message: Option<String>,
            #[serde(default)]
            code: Option<String>,
            #[serde(default)]
            ns: Vec<String>,
        }

        let path = format!("/domain/getNs/{domain}");
        let response: PbNsResponse = self.get_authenticated(&path).await?;

        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }

        Ok(response
            .ns
            .into_iter()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
            .collect())
    }

    /// True when nameservers point at Cloudflare (domain is CF-parked / CF DNS).
    pub fn nameservers_look_like_cloudflare(nameservers: &[String]) -> bool {
        nameservers.iter().any(|ns| {
            let lower = ns.trim().to_ascii_lowercase();
            lower.contains("ns.cloudflare.com")
                || lower.ends_with(".ns.cloudflare.com")
                || lower.contains(".cloudflare.com")
        })
    }

    pub async fn create_dns_record(
        &self,
        domain: &str,
        body: &PbDnsRecordUpsert,
    ) -> AppResult<PbDnsRecord> {
        let path = format!("/dns/create/{domain}");
        #[derive(Deserialize)]
        struct CreateResponse {
            status: String,
            #[serde(default)]
            message: Option<String>,
            #[serde(default)]
            code: Option<String>,
            #[serde(default)]
            id: Option<String>,
        }

        let mut payload = serde_json::to_value(body).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize DNS record: {error}"))
        })?;
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("apikey".into(), self.auth.api_key.clone().into());
            obj.insert(
                "secretapikey".into(),
                self.auth.secret_api_key.clone().into(),
            );
        }

        let response: CreateResponse = self.post_value(&path, payload).await?;
        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }

        let record_id = response.id.ok_or_else(|| {
            AppError::BadRequest("Porkbun DNS create returned no record id".to_string())
        })?;

        Ok(PbDnsRecord {
            id: record_id,
            name: pb_record_name(&body.name, domain),
            record_type: body.record_type.clone(),
            content: body.content.clone(),
            ttl: body.ttl.to_string(),
            prio: body.prio.map(|value| value.to_string()),
        })
    }

    pub async fn edit_dns_record(
        &self,
        domain: &str,
        record_id: &str,
        body: &PbDnsRecordUpsert,
    ) -> AppResult<()> {
        let path = format!("/dns/edit/{domain}/{record_id}");
        let mut payload = serde_json::to_value(body).map_err(|error| {
            AppError::BadRequest(format!("failed to serialize DNS record: {error}"))
        })?;
        if let Some(obj) = payload.as_object_mut() {
            obj.insert("apikey".into(), self.auth.api_key.clone().into());
            obj.insert(
                "secretapikey".into(),
                self.auth.secret_api_key.clone().into(),
            );
        }

        let response: PbBasicResponse = self.post_value(&path, payload).await?;
        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }
        Ok(())
    }

    pub async fn delete_dns_record(&self, domain: &str, record_id: &str) -> AppResult<()> {
        let path = format!("/dns/delete/{domain}/{record_id}");
        let response: PbBasicResponse = self.post_json(&path, &serde_json::json!({})).await?;
        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }
        Ok(())
    }

    pub async fn create_webhook(&self, url: &str, events: &[&str]) -> AppResult<(String, String)> {
        #[derive(Deserialize)]
        struct CreateWebhookResponse {
            status: String,
            #[serde(default)]
            message: Option<String>,
            #[serde(default)]
            code: Option<String>,
            #[serde(default)]
            id: Option<String>,
            #[serde(default)]
            secret: Option<String>,
        }

        let response: CreateWebhookResponse = self
            .post_json(
                "/webhook/create",
                &serde_json::json!({ "url": url, "events": events }),
            )
            .await?;

        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }

        let endpoint_id = response.id.ok_or_else(|| {
            AppError::BadRequest("Porkbun webhook create returned no endpoint id".to_string())
        })?;
        let secret = response.secret.ok_or_else(|| {
            AppError::BadRequest("Porkbun webhook create returned no signing secret".to_string())
        })?;

        Ok((endpoint_id, secret))
    }

    pub async fn test_webhook(&self, endpoint_id: &str) -> AppResult<()> {
        let response: PbBasicResponse = self
            .post_json("/webhook/test", &serde_json::json!({ "id": endpoint_id }))
            .await?;

        if response.status != "SUCCESS" {
            return Err(porkbun_error(
                &response.status,
                response.message,
                response.code,
            ));
        }
        Ok(())
    }

    async fn get_authenticated<T>(&self, path: &str) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        self.get_authenticated_with_query(path, &[]).await
    }

    async fn get_authenticated_with_query<T>(
        &self,
        path: &str,
        query: &[(&str, String)],
    ) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let url = format!("{PB_API_BASE}{path}");
        let mut request = self
            .http
            .get(url)
            .header("X-API-Key", &self.auth.api_key)
            .header("X-Secret-API-Key", &self.auth.secret_api_key);

        if !query.is_empty() {
            request = request.query(query);
        }

        let response = request.send().await.map_err(|error| {
            AppError::BadRequest(format!("Porkbun API request failed: {error}"))
        })?;

        Self::parse_response(response).await
    }

    async fn post_json<T>(&self, path: &str, body: &serde_json::Value) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let mut payload = body.clone();
        if let Some(obj) = payload.as_object_mut() {
            obj.entry("apikey".to_string())
                .or_insert_with(|| self.auth.api_key.clone().into());
            obj.entry("secretapikey".to_string())
                .or_insert_with(|| self.auth.secret_api_key.clone().into());
        }
        self.post_value(path, payload).await
    }

    async fn post_value<T>(&self, path: &str, body: serde_json::Value) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let url = format!("{PB_API_BASE}{path}");
        let response = self
            .http
            .post(url)
            .json(&body)
            .send()
            .await
            .map_err(|error| {
                AppError::BadRequest(format!("Porkbun API request failed: {error}"))
            })?;

        Self::parse_response(response).await
    }

    async fn parse_response<T>(response: reqwest::Response) -> AppResult<T>
    where
        T: serde::de::DeserializeOwned,
    {
        let status = response.status();
        let text = response
            .text()
            .await
            .map_err(|error| AppError::BadRequest(format!("Porkbun API read failed: {error}")))?;

        serde_json::from_str(&text).map_err(|error| {
            let snippet: String = text.chars().take(240).collect();
            AppError::BadRequest(format!(
                "Porkbun API returned unexpected response (HTTP {status}): {error}. Body: {snippet}"
            ))
        })
    }
}

fn porkbun_error(status: &str, message: Option<String>, code: Option<String>) -> AppError {
    let detail = message.unwrap_or_else(|| status.to_string());
    if let Some(code) = code.filter(|value| !value.trim().is_empty()) {
        AppError::BadRequest(format!("Porkbun API error ({code}): {detail}"))
    } else {
        AppError::BadRequest(format!("Porkbun API error: {detail}"))
    }
}

pub fn pb_date_to_iso(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.len() >= 10 {
        Some(trimmed[..10].to_string())
    } else {
        None
    }
}

pub fn normalize_domain_name(name: &str) -> String {
    name.trim().to_lowercase()
}

pub fn dns_host_from_name(record_name: &str, domain_name: &str) -> String {
    let record = record_name.trim();
    let domain = domain_name.trim();
    if record.is_empty() || record == domain {
        return "@".to_string();
    }
    if record == domain {
        return "@".to_string();
    }
    let suffix = format!(".{domain}");
    if let Some(prefix) = record.strip_suffix(&suffix) {
        if prefix.is_empty() {
            "@".to_string()
        } else {
            prefix.to_string()
        }
    } else {
        record.to_string()
    }
}

pub fn pb_record_name(host: &str, domain_name: &str) -> String {
    let trimmed = host.trim();
    if trimmed.is_empty() || trimmed == "@" {
        domain_name.to_string()
    } else {
        format!("{trimmed}.{domain_name}")
    }
}

pub fn parse_usd_price(value: &str) -> Option<f64> {
    let trimmed = value.trim().trim_start_matches('$');
    if trimmed.is_empty() {
        return None;
    }
    trimmed.parse().ok()
}

fn extract_renewal_price(payload: &serde_json::Value) -> Option<f64> {
    payload
        .get("additional")
        .and_then(|value| value.get("renewal"))
        .and_then(|renewal| renewal.get("regularPrice").or_else(|| renewal.get("price")))
        .and_then(|value| value.as_str())
        .and_then(parse_usd_price)
        .or_else(|| {
            payload
                .get("regularPrice")
                .or_else(|| payload.get("price"))
                .and_then(|value| value.as_str())
                .and_then(parse_usd_price)
        })
}

pub fn pb_auto_renew(enabled: Option<i64>) -> Option<bool> {
    enabled.map(|value| value != 0)
}

pub fn pb_whois_privacy(enabled: Option<i64>) -> Option<bool> {
    enabled.map(|value| value != 0)
}

pub fn pb_ttl(value: &str) -> i64 {
    value.trim().parse().unwrap_or(600)
}

pub fn pb_priority(value: Option<&str>) -> Option<i64> {
    value
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .and_then(|value| value.parse().ok())
}

#[cfg(test)]
mod tests {
    use serde::Deserialize;

    use super::{
        dns_host_from_name, normalize_domain_name, parse_usd_price, pb_date_to_iso, pb_record_name,
    };

    #[test]
    fn apex_maps_to_at() {
        assert_eq!(dns_host_from_name("example.com", "example.com"), "@");
    }

    #[test]
    fn subdomain_strips_suffix() {
        assert_eq!(dns_host_from_name("www.example.com", "example.com"), "www");
    }

    #[test]
    fn pb_record_name_apex() {
        assert_eq!(pb_record_name("@", "example.com"), "example.com");
    }

    #[test]
    fn normalize_domain_lowercase() {
        assert_eq!(normalize_domain_name("Example.COM"), "example.com");
    }

    #[test]
    fn parse_usd_price_handles_currency_symbol() {
        assert_eq!(parse_usd_price("$9.73"), Some(9.73));
        assert_eq!(parse_usd_price("12.50"), Some(12.5));
    }

    #[test]
    fn pb_date_trims_to_day() {
        assert_eq!(
            pb_date_to_iso("2027-01-15 10:00:00").as_deref(),
            Some("2027-01-15")
        );
    }

    #[test]
    fn pb_domain_list_parses_string_and_int_flags() {
        let payload = r#"{
            "status":"SUCCESS",
            "count":"19",
            "domains":[{
                "domain":"paar.win",
                "status":"ACTIVE",
                "tld":"win",
                "createDate":"2023-06-20 18:14:32",
                "expireDate":"2026-06-20 18:14:32",
                "securityLock":"1",
                "whoisPrivacy":"1",
                "autoRenew":0,
                "apiAccess":0,
                "notLocal":"0"
            }]
        }"#;

        #[derive(Deserialize)]
        struct DomainListFixture {
            domains: Vec<super::PbDomain>,
        }

        let response: DomainListFixture = serde_json::from_str(payload).expect("parse");
        assert_eq!(response.domains.len(), 1);
        let domain = &response.domains[0];
        assert_eq!(domain.domain, "paar.win");
        assert_eq!(domain.security_lock, Some(1));
        assert_eq!(domain.whois_privacy, Some(1));
        assert_eq!(domain.auto_renew, Some(0));
        assert_eq!(domain.api_access, Some(0));
        assert_eq!(domain.not_local, Some(0));
    }

    #[test]
    fn pb_dns_record_id_accepts_numeric_json() {
        let payload = r#"{
            "id": 4815162342,
            "name": "www.example.com",
            "type": "A",
            "content": "1.2.3.4",
            "ttl": "600"
        }"#;

        let record: super::PbDnsRecord = serde_json::from_str(payload).expect("parse");
        assert_eq!(record.id, "4815162342");
    }
}
