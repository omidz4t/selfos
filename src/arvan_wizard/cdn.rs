use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::error::{AppError, AppResult};

use super::client::{extract_data_array, ArvanClient, CDN_BASE};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArvanCdnDomain {
    pub id: String,
    pub name: String,
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ArvanDnsRecord {
    pub id: String,
    pub record_type: String,
    pub name: String,
    pub host: String,
    pub content: String,
    pub ttl: i64,
    pub proxied: bool,
    pub priority: Option<i64>,
}

#[derive(Debug, Clone)]
pub struct ArvanDnsRecordUpsert {
    pub record_type: String,
    pub host: String,
    pub content: String,
    pub ttl: i64,
    pub proxied: Option<bool>,
    pub priority: Option<i64>,
}

impl ArvanClient {
    pub async fn list_cdn_domain_entries(&self) -> AppResult<Vec<ArvanCdnDomain>> {
        let mut domains = Vec::new();
        let mut page = 1_i64;

        loop {
            let path = format!("{CDN_BASE}/domains?page={page}&per_page=100");
            let payload = self.get_json(&path).await?;
            let batch = parse_cdn_domain_entries(&payload);
            if batch.is_empty() {
                break;
            }
            domains.extend(batch);

            let last_page = payload
                .get("meta")
                .and_then(|meta| meta.get("last_page"))
                .and_then(serde_json::Value::as_i64)
                .unwrap_or(page);
            if page >= last_page {
                break;
            }
            page += 1;
        }

        domains.sort_by(|left, right| left.name.cmp(&right.name));
        domains.dedup_by(|left, right| left.name == right.name);
        Ok(domains)
    }

    pub async fn list_dns_records(&self, domain_name: &str) -> AppResult<Vec<ArvanDnsRecord>> {
        let path = format!(
            "{CDN_BASE}/domains/{}/dns-records",
            encode_domain(domain_name)
        );
        let payload = self.get_json(&path).await?;
        let items = extract_data_array(&payload);

        Ok(items
            .iter()
            .filter_map(|value| map_dns_record(value, domain_name).ok())
            .collect())
    }

    pub async fn create_dns_record(
        &self,
        domain_name: &str,
        input: &ArvanDnsRecordUpsert,
    ) -> AppResult<ArvanDnsRecord> {
        let path = format!(
            "{CDN_BASE}/domains/{}/dns-records",
            encode_domain(domain_name)
        );
        let body = build_dns_record_body(input)?;
        let payload = self.post_json(&path, &body).await?;
        let record_value = payload.get("data").cloned().unwrap_or(payload);
        map_dns_record(&record_value, domain_name)
    }

    pub async fn update_dns_record(
        &self,
        domain_name: &str,
        record_id: &str,
        input: &ArvanDnsRecordUpsert,
    ) -> AppResult<ArvanDnsRecord> {
        let path = format!(
            "{CDN_BASE}/domains/{}/dns-records/{}",
            encode_domain(domain_name),
            record_id
        );
        let body = build_dns_record_body(input)?;
        let payload = self.put_json(&path, &body).await?;
        let record_value = payload.get("data").cloned().unwrap_or(payload);
        map_dns_record(&record_value, domain_name)
    }

    pub async fn delete_dns_record(&self, domain_name: &str, record_id: &str) -> AppResult<()> {
        let path = format!(
            "{CDN_BASE}/domains/{}/dns-records/{}",
            encode_domain(domain_name),
            record_id
        );
        self.delete_request(&path).await
    }
}

fn parse_cdn_domain_entries(payload: &serde_json::Value) -> Vec<ArvanCdnDomain> {
    let items = extract_data_array(payload);
    let mut domains = Vec::new();

    for value in items {
        let Some(object) = value.as_object() else {
            continue;
        };
        let name = object
            .get("name")
            .or_else(|| object.get("domain"))
            .and_then(serde_json::Value::as_str)
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);
        let Some(name) = name else {
            continue;
        };
        let id = object
            .get("id")
            .and_then(parse_json_scalar_id)
            .unwrap_or_else(|| name.clone());
        let status = object
            .get("status")
            .and_then(|value| value.as_str())
            .unwrap_or("unknown")
            .to_string();

        domains.push(ArvanCdnDomain { id, name, status });
    }

    domains
}

fn parse_json_scalar_id(value: &serde_json::Value) -> Option<String> {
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

pub fn dns_host_from_name(name: &str, domain_name: &str) -> String {
    let trimmed = name.trim().trim_end_matches('.');
    if trimmed.is_empty() || trimmed == "@" {
        return "@".to_string();
    }
    let domain = domain_name.trim().trim_end_matches('.');
    if trimmed == domain {
        return "@".to_string();
    }
    if let Some(suffix) = trimmed.strip_suffix(&format!(".{domain}")) {
        if suffix.is_empty() {
            return "@".to_string();
        }
        return suffix.to_string();
    }
    trimmed.to_string()
}

pub fn record_name_from_host(host: &str, domain_name: &str) -> String {
    let formatted = host.trim();
    if formatted.is_empty() || formatted == "@" {
        return domain_name.trim().to_string();
    }
    format!("{formatted}.{domain_name}")
}

fn encode_domain(domain_name: &str) -> String {
    domain_name.trim().to_string()
}

fn map_dns_record(value: &Value, domain_name: &str) -> AppResult<ArvanDnsRecord> {
    let object = value.as_object().ok_or_else(|| {
        AppError::BadRequest("Arvan DNS record payload is not an object".to_string())
    })?;

    let id = object
        .get("id")
        .and_then(|value| value.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| AppError::BadRequest("Arvan DNS record is missing id".to_string()))?
        .to_string();

    let record_type = object
        .get("type")
        .and_then(|value| value.as_str())
        .unwrap_or("unknown")
        .trim()
        .to_ascii_uppercase();

    let name = object
        .get("name")
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .trim()
        .to_string();

    let host = dns_host_from_name(&name, domain_name);
    let content = extract_record_content(&record_type, object.get("value"))?;
    let ttl = object
        .get("ttl")
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(3600);
    let proxied = object
        .get("cloud")
        .and_then(serde_json::Value::as_bool)
        .unwrap_or(false);
    let priority = extract_record_priority(&record_type, object.get("value"));

    Ok(ArvanDnsRecord {
        id,
        record_type,
        name: if name.is_empty() {
            record_name_from_host("@", domain_name)
        } else {
            name
        },
        host,
        content,
        ttl,
        proxied,
        priority,
    })
}

fn extract_record_content(record_type: &str, value: Option<&Value>) -> AppResult<String> {
    let Some(value) = value else {
        return Err(AppError::BadRequest(
            "Arvan DNS record is missing value".to_string(),
        ));
    };

    match record_type {
        "A" | "AAAA" => {
            let ip = value
                .as_array()
                .and_then(|items| items.first())
                .and_then(|item| item.get("ip"))
                .or_else(|| value.get("ip"))
                .and_then(|item| item.as_str())
                .map(str::trim)
                .filter(|item| !item.is_empty())
                .ok_or_else(|| {
                    AppError::BadRequest(format!("Arvan {record_type} record value is missing ip"))
                })?;
            Ok(ip.to_string())
        }
        "CNAME" | "ANAME" => value
            .get("host")
            .or_else(|| value.get("location"))
            .and_then(|item| item.as_str())
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(str::to_string)
            .ok_or_else(|| {
                AppError::BadRequest("Arvan alias record value is missing host".to_string())
            }),
        "TXT" | "SPF" | "DKIM" => value
            .get("text")
            .and_then(|item| item.as_str())
            .map(str::to_string)
            .ok_or_else(|| {
                AppError::BadRequest("Arvan TXT record value is missing text".to_string())
            }),
        "MX" => value
            .get("host")
            .and_then(|item| item.as_str())
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(str::to_string)
            .ok_or_else(|| {
                AppError::BadRequest("Arvan MX record value is missing host".to_string())
            }),
        "NS" | "PTR" => value
            .get("host")
            .and_then(|item| item.as_str())
            .map(str::trim)
            .filter(|item| !item.is_empty())
            .map(str::to_string)
            .ok_or_else(|| {
                AppError::BadRequest("Arvan NS record value is missing host".to_string())
            }),
        "SRV" => {
            let target = value
                .get("target")
                .and_then(|item| item.as_str())
                .map(str::trim)
                .filter(|item| !item.is_empty())
                .ok_or_else(|| {
                    AppError::BadRequest("Arvan SRV record value is missing target".to_string())
                })?;
            let port = value
                .get("port")
                .and_then(serde_json::Value::as_i64)
                .unwrap_or(0);
            Ok(format!("{target}:{port}"))
        }
        "CAA" => Ok(value
            .get("value")
            .or_else(|| value.get("tag"))
            .and_then(|item| item.as_str())
            .map(str::to_string)
            .unwrap_or_else(|| value.to_string())),
        _ => Ok(value.to_string()),
    }
}

fn extract_record_priority(record_type: &str, value: Option<&Value>) -> Option<i64> {
    if !matches!(record_type, "MX" | "SRV") {
        return None;
    }
    value
        .and_then(|value| value.get("priority"))
        .and_then(serde_json::Value::as_i64)
}

fn build_dns_record_body(input: &ArvanDnsRecordUpsert) -> AppResult<Value> {
    let record_type = input.record_type.trim().to_ascii_lowercase();
    if record_type.is_empty() {
        return Err(AppError::BadRequest("record_type is required".to_string()));
    }

    let content = input.content.trim();
    if content.is_empty() {
        return Err(AppError::BadRequest("content is required".to_string()));
    }

    let host = input.host.trim();
    let name = if host.is_empty() || host == "@" {
        String::new()
    } else {
        host.to_string()
    };

    let ttl = normalize_ttl(input.ttl);
    let value = build_record_value(&record_type, content, input.priority)?;
    let mut body = json!({
        "type": record_type,
        "name": name,
        "ttl": ttl,
        "value": value,
    });

    if let Some(proxied) = input.proxied {
        if let Some(object) = body.as_object_mut() {
            object.insert("cloud".to_string(), json!(proxied));
        }
    }

    Ok(body)
}

fn build_record_value(record_type: &str, content: &str, priority: Option<i64>) -> AppResult<Value> {
    match record_type {
        "a" | "aaaa" => Ok(json!([{ "ip": content }])),
        "cname" => Ok(json!({
            "host": content,
            "host_header": "dest",
        })),
        "aname" => Ok(json!({
            "location": content,
            "host_header": "dest",
        })),
        "txt" | "spf" | "dkim" => Ok(json!({ "text": content })),
        "mx" => Ok(json!({
            "host": content,
            "priority": priority.unwrap_or(10),
        })),
        "ns" | "ptr" => Ok(json!({ "host": content })),
        "srv" => {
            let (target, port) = parse_srv_content(content, priority);
            Ok(json!({
                "target": target,
                "port": port,
                "priority": priority.unwrap_or(10),
                "weight": 0,
            }))
        }
        _ => Ok(json!({ "text": content })),
    }
}

fn parse_srv_content(content: &str, priority: Option<i64>) -> (String, i64) {
    if let Some((target, port)) = content.rsplit_once(':') {
        if let Ok(parsed_port) = port.parse::<i64>() {
            return (target.to_string(), parsed_port);
        }
    }
    let _ = priority;
    (content.to_string(), 0)
}

fn normalize_ttl(ttl: i64) -> i64 {
    const ALLOWED: [i64; 13] = [
        120, 180, 300, 600, 900, 1800, 3600, 7200, 18000, 43200, 86400, 172800, 432000,
    ];

    if ttl <= 1 {
        return 3600;
    }

    ALLOWED
        .into_iter()
        .min_by_key(|allowed| (allowed - ttl).unsigned_abs())
        .unwrap_or(3600)
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::{
        build_dns_record_body, dns_host_from_name, extract_record_content, map_dns_record,
        normalize_ttl, parse_cdn_domain_entries, parse_srv_content, record_name_from_host,
        ArvanDnsRecordUpsert,
    };

    #[test]
    fn parse_cdn_domain_entries_reads_name_domain_and_numeric_id() {
        let payload = json!({
            "data": [
                {
                    "id": 42,
                    "domain": "legacy.example.com",
                    "status": "active"
                },
                {
                    "id": "cdn-2",
                    "name": "modern.example.com",
                    "status": "pending"
                }
            ],
            "meta": { "last_page": 1 }
        });

        let domains = parse_cdn_domain_entries(&payload);
        assert_eq!(domains.len(), 2);
        assert_eq!(domains[0].name, "legacy.example.com");
        assert_eq!(domains[0].id, "42");
        assert_eq!(domains[1].name, "modern.example.com");
        assert_eq!(domains[1].status, "pending");
    }

    #[test]
    fn dns_host_from_name_maps_apex() {
        assert_eq!(dns_host_from_name("example.com", "example.com"), "@");
        assert_eq!(dns_host_from_name("www.example.com", "example.com"), "www");
        assert_eq!(dns_host_from_name("@", "example.com"), "@");
    }

    #[test]
    fn record_name_from_host_maps_apex() {
        assert_eq!(record_name_from_host("@", "example.com"), "example.com");
        assert_eq!(
            record_name_from_host("www", "example.com"),
            "www.example.com"
        );
    }

    #[test]
    fn normalize_ttl_snaps_to_allowed_values() {
        assert_eq!(normalize_ttl(1), 3600);
        assert_eq!(normalize_ttl(500), 600);
        assert_eq!(normalize_ttl(3600), 3600);
    }

    #[test]
    fn parse_srv_content_splits_target_and_port() {
        assert_eq!(
            parse_srv_content("_sip._tcp.example.com:5060", None),
            ("_sip._tcp.example.com".to_string(), 5060)
        );
        assert_eq!(
            parse_srv_content("no-port-here", None),
            ("no-port-here".to_string(), 0)
        );
    }

    #[test]
    fn extract_record_content_parses_common_types() {
        assert_eq!(
            extract_record_content("A", Some(&json!([{ "ip": "203.0.113.1" }]))).unwrap(),
            "203.0.113.1"
        );
        assert_eq!(
            extract_record_content("CNAME", Some(&json!({ "host": "target.example.com" })))
                .unwrap(),
            "target.example.com"
        );
        assert_eq!(
            extract_record_content("TXT", Some(&json!({ "text": "v=spf1 -all" }))).unwrap(),
            "v=spf1 -all"
        );
        assert_eq!(
            extract_record_content("MX", Some(&json!({ "host": "mail.example.com" }))).unwrap(),
            "mail.example.com"
        );
        assert_eq!(
            extract_record_content(
                "SRV",
                Some(&json!({ "target": "_sip._tcp.example.com", "port": 5060 }))
            )
            .unwrap(),
            "_sip._tcp.example.com:5060"
        );
    }

    #[test]
    fn map_dns_record_round_trips_a_record() {
        let payload = json!({
            "id": "rec-1",
            "type": "a",
            "name": "www.example.com",
            "ttl": 600,
            "cloud": true,
            "value": [{ "ip": "203.0.113.10" }]
        });

        let mapped = map_dns_record(&payload, "example.com").unwrap();
        assert_eq!(mapped.id, "rec-1");
        assert_eq!(mapped.record_type, "A");
        assert_eq!(mapped.host, "www");
        assert_eq!(mapped.content, "203.0.113.10");
        assert_eq!(mapped.ttl, 600);
        assert!(mapped.proxied);
    }

    #[test]
    fn build_dns_record_body_maps_types_and_proxy_flag() {
        let body = build_dns_record_body(&ArvanDnsRecordUpsert {
            record_type: "MX".to_string(),
            host: "@".to_string(),
            content: "mail.example.com".to_string(),
            ttl: 500,
            proxied: Some(true),
            priority: Some(20),
        })
        .unwrap();

        assert_eq!(body["type"], "mx");
        assert_eq!(body["name"], "");
        assert_eq!(body["ttl"], 600);
        assert_eq!(body["value"]["host"], "mail.example.com");
        assert_eq!(body["value"]["priority"], 20);
        assert_eq!(body["cloud"], true);
    }
}
