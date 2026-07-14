//! Resolve public IPv4 addresses to coordinates for server map placement.

use std::collections::HashMap;
use std::net::Ipv4Addr;

use serde::Deserialize;
use sqlx::Row;

#[derive(Debug, Clone, PartialEq)]
pub struct IpGeolocation {
    pub latitude: f64,
    pub longitude: f64,
    pub country_code: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct IpGeolocationCache {
    client: reqwest::Client,
    cache: HashMap<String, Option<IpGeolocation>>,
}

impl IpGeolocationCache {
    pub fn new() -> Self {
        Self {
            client: reqwest::Client::new(),
            cache: HashMap::new(),
        }
    }

    pub async fn lookup_ipv4(&mut self, ip: Option<&str>) -> Result<Option<IpGeolocation>, String> {
        let Some(ip) = normalize_public_ipv4(ip) else {
            return Ok(None);
        };

        if let Some(cached) = self.cache.get(&ip) {
            return Ok(cached.clone());
        }

        let resolved = fetch_ipv4_geolocation(&self.client, &ip).await;
        if let Err(error) = &resolved {
            tracing::warn!(ip = %ip, error = %error, "IP geolocation lookup failed");
        }
        let value = resolved.ok().flatten();
        self.cache.insert(ip, value.clone());
        Ok(value)
    }
}

pub async fn fill_geolocation_for_hetzner_account_servers(
    pool: &sqlx::SqlitePool,
    hetzner_account_id: &str,
) -> Result<usize, String> {
    let rows = sqlx::query(
        "SELECT id, ipv4
         FROM servers
         WHERE hetzner_account_id = ?
           AND ipv4 IS NOT NULL
           AND TRIM(ipv4) != ''
           AND (latitude IS NULL OR longitude IS NULL)",
    )
    .bind(hetzner_account_id)
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;

    if rows.is_empty() {
        return Ok(0);
    }

    let mut cache = IpGeolocationCache::new();
    let mut updated = 0usize;

    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: String = row.get("ipv4");
        let geo = cache.lookup_ipv4(Some(&ipv4)).await?;
        if let Some(geo) = geo {
            sqlx::query(
                "UPDATE servers
                 SET latitude = ?, longitude = ?, country_code = COALESCE(country_code, ?), updated_at = datetime('now')
                 WHERE id = ?",
            )
            .bind(geo.latitude)
            .bind(geo.longitude)
            .bind(geo.country_code)
            .bind(&server_id)
            .execute(pool)
            .await
            .map_err(|error| error.to_string())?;
            updated += 1;
        }
    }

    Ok(updated)
}

pub async fn fill_geolocation_for_linode_account_servers(
    pool: &sqlx::SqlitePool,
    linode_account_id: &str,
) -> Result<usize, String> {
    let rows = sqlx::query(
        "SELECT id, ipv4
         FROM servers
         WHERE linode_account_id = ?
           AND ipv4 IS NOT NULL
           AND TRIM(ipv4) != ''
           AND (latitude IS NULL OR longitude IS NULL)",
    )
    .bind(linode_account_id)
    .fetch_all(pool)
    .await
    .map_err(|error| error.to_string())?;

    if rows.is_empty() {
        return Ok(0);
    }

    let mut cache = IpGeolocationCache::new();
    let mut updated = 0usize;

    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: String = row.get("ipv4");
        let Some(geo) = cache.lookup_ipv4(Some(ipv4.as_str())).await? else {
            continue;
        };

        sqlx::query(
            "UPDATE servers
             SET latitude = ?, longitude = ?,
                 country_code = COALESCE(country_code, ?),
                 updated_at = ?
             WHERE id = ?",
        )
        .bind(geo.latitude)
        .bind(geo.longitude)
        .bind(geo.country_code.as_deref())
        .bind(crate::types::now())
        .bind(server_id)
        .execute(pool)
        .await
        .map_err(|error| error.to_string())?;

        updated += 1;
    }

    Ok(updated)
}

pub async fn fill_geolocation_for_ovh_account_servers(
    pool: &sqlx::SqlitePool,
    ovh_account_id: &str,
) -> Result<usize, String> {
    fill_geolocation_for_provider_account_servers(pool, "ovh_account_id", ovh_account_id).await
}

pub async fn fill_geolocation_for_azure_account_servers(
    pool: &sqlx::SqlitePool,
    azure_account_id: &str,
) -> Result<usize, String> {
    fill_geolocation_for_provider_account_servers(pool, "azure_account_id", azure_account_id).await
}

pub async fn fill_geolocation_for_arvan_account_servers(
    pool: &sqlx::SqlitePool,
    arvan_account_id: &str,
) -> Result<usize, String> {
    fill_geolocation_for_provider_account_servers(pool, "arvan_account_id", arvan_account_id).await
}

async fn fill_geolocation_for_provider_account_servers(
    pool: &sqlx::SqlitePool,
    account_column: &str,
    account_id: &str,
) -> Result<usize, String> {
    let sql = format!(
        "SELECT id, ipv4
         FROM servers
         WHERE {account_column} = ?
           AND ipv4 IS NOT NULL
           AND TRIM(ipv4) != ''
           AND (latitude IS NULL OR longitude IS NULL)"
    );
    let rows = sqlx::query(&sql)
        .bind(account_id)
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    if rows.is_empty() {
        return Ok(0);
    }

    let mut cache = IpGeolocationCache::new();
    let mut updated = 0usize;

    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: String = row.get("ipv4");
        let Some(geo) = cache.lookup_ipv4(Some(ipv4.as_str())).await? else {
            continue;
        };

        sqlx::query(
            "UPDATE servers
             SET latitude = ?, longitude = ?,
                 country_code = COALESCE(country_code, ?),
                 updated_at = ?
             WHERE id = ?",
        )
        .bind(geo.latitude)
        .bind(geo.longitude)
        .bind(geo.country_code.as_deref())
        .bind(crate::types::now())
        .bind(server_id)
        .execute(pool)
        .await
        .map_err(|error| error.to_string())?;

        updated += 1;
    }

    Ok(updated)
}

#[derive(Debug, Deserialize)]
struct IpWhoIsResponse {
    success: bool,
    latitude: Option<f64>,
    longitude: Option<f64>,
    country_code: Option<String>,
    message: Option<String>,
}

async fn fetch_ipv4_geolocation(
    client: &reqwest::Client,
    ip: &str,
) -> Result<Option<IpGeolocation>, String> {
    let url = format!("https://ipwho.is/{ip}");
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|error| error.to_string())?;

    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }

    let body: IpWhoIsResponse = response.json().await.map_err(|error| error.to_string())?;
    if !body.success {
        return Err(body.message.unwrap_or_else(|| "lookup failed".to_string()));
    }

    let Some(latitude) = body.latitude.filter(|value| value.is_finite()) else {
        return Ok(None);
    };
    let Some(longitude) = body.longitude.filter(|value| value.is_finite()) else {
        return Ok(None);
    };

    Ok(Some(IpGeolocation {
        latitude,
        longitude,
        country_code: body
            .country_code
            .map(|value| value.trim().to_uppercase())
            .filter(|value| !value.is_empty()),
    }))
}

fn normalize_public_ipv4(value: Option<&str>) -> Option<String> {
    let trimmed = value?.trim();
    if trimmed.is_empty() {
        return None;
    }

    let ip: Ipv4Addr = trimmed.parse().ok()?;
    if !is_public_ipv4(ip) {
        return None;
    }

    Some(ip.to_string())
}

fn is_public_ipv4(ip: Ipv4Addr) -> bool {
    let octets = ip.octets();

    if ip.is_private() || ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
        return false;
    }

    // Carrier-grade NAT / benchmark blocks we should skip.
    if octets[0] == 100 && octets[1] >= 64 && octets[1] <= 127 {
        return false;
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::Ipv4Addr;

    #[test]
    fn accepts_public_ipv4() {
        assert_eq!(
            normalize_public_ipv4(Some("203.0.113.50")).as_deref(),
            Some("203.0.113.50")
        );
    }

    #[test]
    fn rejects_private_ipv4() {
        assert_eq!(normalize_public_ipv4(Some("10.0.0.5")), None);
        assert_eq!(normalize_public_ipv4(Some("192.168.1.20")), None);
        assert_eq!(normalize_public_ipv4(Some("127.0.0.1")), None);
    }

    #[test]
    fn public_ipv4_helper_matches_private_ranges() {
        assert!(!is_public_ipv4("10.1.2.3".parse::<Ipv4Addr>().unwrap()));
        assert!(is_public_ipv4("8.8.8.8".parse::<Ipv4Addr>().unwrap()));
    }
}
