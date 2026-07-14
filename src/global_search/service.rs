use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::error::{AppError, AppResult};

const RESULT_LIMIT: i64 = 12;

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct GlobalSearchServerHit {
    pub id: String,
    pub name: String,
    pub hostname: Option<String>,
    pub ipv4: Option<String>,
    pub region: Option<String>,
    pub status: String,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
}

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct GlobalSearchDomainHit {
    pub id: String,
    pub name: String,
    pub status: Option<String>,
}

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct GlobalSearchWebsiteHit {
    pub id: String,
    pub name: String,
    pub url: Option<String>,
}

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct GlobalSearchProjectHit {
    pub id: String,
    pub name: String,
    pub status: String,
}

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct GlobalSearchPersonHit {
    pub id: String,
    pub full_name: String,
    pub email: Option<String>,
}

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct GlobalSearchResponse {
    pub query: String,
    pub servers: Vec<GlobalSearchServerHit>,
    pub domains: Vec<GlobalSearchDomainHit>,
    pub websites: Vec<GlobalSearchWebsiteHit>,
    pub projects: Vec<GlobalSearchProjectHit>,
    pub people: Vec<GlobalSearchPersonHit>,
}

fn normalize_query(query: &str) -> AppResult<String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Err(AppError::BadRequest("q is required".to_string()));
    }
    if trimmed.len() > 120 {
        return Err(AppError::BadRequest(
            "q must be at most 120 characters".to_string(),
        ));
    }
    Ok(trimmed.to_string())
}

fn like_pattern(query: &str) -> String {
    format!("%{}%", query.to_lowercase())
}

pub async fn search(pool: &SqlitePool, query: &str) -> AppResult<GlobalSearchResponse> {
    let normalized = normalize_query(query)?;
    let pattern = like_pattern(&normalized);

    let servers = sqlx::query(
        "SELECT id, name, hostname, ipv4, region, status, latitude, longitude
         FROM servers
         WHERE lower(
             coalesce(name, '') || ' ' ||
             coalesce(hostname, '') || ' ' ||
             coalesce(ipv4, '') || ' ' ||
             coalesce(ipv6, '') || ' ' ||
             coalesce(region, '') || ' ' ||
             coalesce(country_code, '') || ' ' ||
             coalesce(status, '') || ' ' ||
             coalesce(tags, '') || ' ' ||
             coalesce(notes, '') || ' ' ||
             coalesce(linode_instance_id, '') || ' ' ||
             coalesce(hetzner_server_id, '') || ' ' ||
             coalesce(ovh_server_id, '') || ' ' ||
             coalesce(azure_vm_id, '') || ' ' ||
             coalesce(id, '')
         ) LIKE ?
         ORDER BY name COLLATE NOCASE
         LIMIT ?",
    )
    .bind(&pattern)
    .bind(RESULT_LIMIT)
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| GlobalSearchServerHit {
        id: row.get("id"),
        name: row.get("name"),
        hostname: row.get("hostname"),
        ipv4: row.get("ipv4"),
        region: row.get("region"),
        status: row.get("status"),
        latitude: row.get("latitude"),
        longitude: row.get("longitude"),
    })
    .collect();

    let domains = sqlx::query(
        "SELECT id, name, status
         FROM domains
         WHERE lower(
             coalesce(name, '') || ' ' ||
             coalesce(registrar, '') || ' ' ||
             coalesce(notes, '') || ' ' ||
             coalesce(id, '')
         ) LIKE ?
         ORDER BY name COLLATE NOCASE
         LIMIT ?",
    )
    .bind(&pattern)
    .bind(RESULT_LIMIT)
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| GlobalSearchDomainHit {
        id: row.get("id"),
        name: row.get("name"),
        status: row.get("status"),
    })
    .collect();

    let websites = sqlx::query(
        "SELECT id, name, url
         FROM websites
         WHERE lower(
             coalesce(name, '') || ' ' ||
             coalesce(url, '') || ' ' ||
             coalesce(site_type, '') || ' ' ||
             coalesce(notes, '') || ' ' ||
             coalesce(id, '')
         ) LIKE ?
         ORDER BY name COLLATE NOCASE
         LIMIT ?",
    )
    .bind(&pattern)
    .bind(RESULT_LIMIT)
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| GlobalSearchWebsiteHit {
        id: row.get("id"),
        name: row.get("name"),
        url: row.get("url"),
    })
    .collect();

    let projects = sqlx::query(
        "SELECT id, name, status
         FROM projects
         WHERE lower(
             coalesce(name, '') || ' ' ||
             coalesce(description, '') || ' ' ||
             coalesce(status, '') || ' ' ||
             coalesce(notes, '') || ' ' ||
             coalesce(id, '')
         ) LIKE ?
         ORDER BY name COLLATE NOCASE
         LIMIT ?",
    )
    .bind(&pattern)
    .bind(RESULT_LIMIT)
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| GlobalSearchProjectHit {
        id: row.get("id"),
        name: row.get("name"),
        status: row.get("status"),
    })
    .collect();

    let people = sqlx::query(
        "SELECT id, full_name, email
         FROM people
         WHERE lower(
             coalesce(full_name, '') || ' ' ||
             coalesce(email, '') || ' ' ||
             coalesce(phone, '') || ' ' ||
             coalesce(role, '') || ' ' ||
             coalesce(notes, '') || ' ' ||
             coalesce(id, '')
         ) LIKE ?
         ORDER BY full_name COLLATE NOCASE
         LIMIT ?",
    )
    .bind(&pattern)
    .bind(RESULT_LIMIT)
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|row| GlobalSearchPersonHit {
        id: row.get("id"),
        full_name: row.get("full_name"),
        email: row.get("email"),
    })
    .collect();

    Ok(GlobalSearchResponse {
        query: normalized,
        servers,
        domains,
        websites,
        projects,
        people,
    })
}
