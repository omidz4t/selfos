//! Link SelfOS `dns_records` rows to servers by matching A/AAAA record values to server IPs.

use sqlx::{Row, SqlitePool};

use crate::types;

#[derive(Debug, Clone, Default)]
pub struct DnsServerLinkSummary {
    pub records_linked: usize,
}

pub async fn link_dns_records_for_server(
    pool: &SqlitePool,
    server_id: &str,
    ipv4: Option<&str>,
    ipv6: Option<&str>,
) -> Result<usize, String> {
    cleanup_orphan_server_dns_links(pool, server_id).await?;

    let mut linked = 0usize;

    if let Some(ip) = normalize_ip(ipv4) {
        linked += link_records_by_type(pool, server_id, "A", &ip).await?;
    }

    if let Some(ip) = normalize_ip(ipv6) {
        linked += link_records_by_type(pool, server_id, "AAAA", &ip).await?;
    }

    Ok(linked)
}

async fn cleanup_orphan_server_dns_links(pool: &SqlitePool, server_id: &str) -> Result<(), String> {
    let now = types::now();
    sqlx::query(
        "UPDATE dns_records SET server_id = NULL, updated_at = ?
         WHERE server_id = ?
           AND domain_id NOT IN (SELECT id FROM domains)",
    )
    .bind(&now)
    .bind(server_id)
    .execute(pool)
    .await
    .map_err(|error| error.to_string())?;
    Ok(())
}

pub async fn link_dns_for_hetzner_account_servers(
    pool: &SqlitePool,
    hetzner_account_id: &str,
) -> Result<DnsServerLinkSummary, String> {
    let rows = sqlx::query("SELECT id, ipv4, ipv6 FROM servers WHERE hetzner_account_id = ?")
        .bind(hetzner_account_id)
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = DnsServerLinkSummary::default();
    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: Option<String> = row.get("ipv4");
        let ipv6: Option<String> = row.get("ipv6");
        summary.records_linked +=
            link_dns_records_for_server(pool, &server_id, ipv4.as_deref(), ipv6.as_deref()).await?;
    }

    Ok(summary)
}

pub async fn link_dns_for_linode_account_servers(
    pool: &SqlitePool,
    linode_account_id: &str,
) -> Result<DnsServerLinkSummary, String> {
    let rows = sqlx::query("SELECT id, ipv4, ipv6 FROM servers WHERE linode_account_id = ?")
        .bind(linode_account_id)
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = DnsServerLinkSummary::default();
    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: Option<String> = row.get("ipv4");
        let ipv6: Option<String> = row.get("ipv6");
        summary.records_linked +=
            link_dns_records_for_server(pool, &server_id, ipv4.as_deref(), ipv6.as_deref()).await?;
    }

    Ok(summary)
}

pub async fn link_dns_for_ovh_account_servers(
    pool: &SqlitePool,
    ovh_account_id: &str,
) -> Result<DnsServerLinkSummary, String> {
    let rows = sqlx::query("SELECT id, ipv4, ipv6 FROM servers WHERE ovh_account_id = ?")
        .bind(ovh_account_id)
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = DnsServerLinkSummary::default();
    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: Option<String> = row.get("ipv4");
        let ipv6: Option<String> = row.get("ipv6");
        summary.records_linked +=
            link_dns_records_for_server(pool, &server_id, ipv4.as_deref(), ipv6.as_deref()).await?;
    }

    Ok(summary)
}

pub async fn link_dns_for_azure_account_servers(
    pool: &SqlitePool,
    azure_account_id: &str,
) -> Result<DnsServerLinkSummary, String> {
    let rows = sqlx::query("SELECT id, ipv4, ipv6 FROM servers WHERE azure_account_id = ?")
        .bind(azure_account_id)
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = DnsServerLinkSummary::default();
    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: Option<String> = row.get("ipv4");
        let ipv6: Option<String> = row.get("ipv6");
        summary.records_linked +=
            link_dns_records_for_server(pool, &server_id, ipv4.as_deref(), ipv6.as_deref()).await?;
    }

    Ok(summary)
}

pub async fn link_dns_for_arvan_account_servers(
    pool: &SqlitePool,
    arvan_account_id: &str,
) -> Result<DnsServerLinkSummary, String> {
    let rows = sqlx::query("SELECT id, ipv4, ipv6 FROM servers WHERE arvan_account_id = ?")
        .bind(arvan_account_id)
        .fetch_all(pool)
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = DnsServerLinkSummary::default();
    for row in rows {
        let server_id: String = row.get("id");
        let ipv4: Option<String> = row.get("ipv4");
        let ipv6: Option<String> = row.get("ipv6");
        summary.records_linked +=
            link_dns_records_for_server(pool, &server_id, ipv4.as_deref(), ipv6.as_deref()).await?;
    }

    Ok(summary)
}

async fn link_records_by_type(
    pool: &SqlitePool,
    server_id: &str,
    record_type: &str,
    ip: &str,
) -> Result<usize, String> {
    let now = types::now();
    let result = sqlx::query(
        "UPDATE dns_records
         SET server_id = ?, updated_at = ?
         WHERE server_id IS NULL
           AND domain_id IN (SELECT id FROM domains)
           AND UPPER(record_type) = UPPER(?)
           AND TRIM(value) = ?
           AND NOT EXISTS (
             SELECT 1
             FROM dns_records existing
             WHERE existing.server_id = ?
               AND UPPER(existing.record_type) = UPPER(dns_records.record_type)
               AND LOWER(COALESCE(existing.full_hostname, existing.host)) =
                   LOWER(COALESCE(dns_records.full_hostname, dns_records.host))
           )",
    )
    .bind(server_id)
    .bind(&now)
    .bind(record_type)
    .bind(ip)
    .bind(server_id)
    .execute(pool)
    .await
    .map_err(|error| error.to_string())?;

    Ok(result.rows_affected() as usize)
}

fn normalize_ip(value: Option<&str>) -> Option<String> {
    value
        .map(str::trim)
        .filter(|ip| !ip.is_empty())
        .map(str::to_string)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::entities::{
        dns_record::{self, CreateDnsRecord},
        domain::{self, CreateDomain},
        server::{self, CreateServer},
    };

    async fn seed_domain(pool: &SqlitePool) -> String {
        domain::create(
            pool,
            CreateDomain {
                name: "example.com".into(),
                owner_person_id: None,
                purchased_for_person_id: None,
                purchased_from_website_id: None,
                managed_by_website_id: None,
                registrar: None,
                registrar_account: None,
                registrar_provider_account_id: None,
                purchase_date: None,
                purchase_price: None,
                purchase_currency: None,
                renewal_price: None,
                renewal_currency: None,
                expiry_date: None,
                auto_renew: None,
                registration_years: None,
                nameservers: None,
                cloudflare_account_id: None,
                cloudflare_zone_id: None,
                porkbun_account_id: None,
                arvan_account_id: None,
                dns_provider: None,
                whois_privacy: None,
                status: None,
                notes: None,
            },
        )
        .await
        .unwrap()
        .id
    }

    async fn seed_server(pool: &SqlitePool, ipv4: &str, instance_id: &str) -> String {
        server::create(
            pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: Some(instance_id.into()),
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: "madmail1".into(),
                hostname: Some(ipv4.into()),
                ipv4: Some(ipv4.into()),
                ipv6: None,
                region: Some("eu-central".into()),
                country_code: None,
                latitude: None,
                longitude: None,
                server_type: Some("g6-standard-1".into()),
                cpu_cores: None,
                ram_gb: None,
                storage_gb: None,
                bandwidth_gb: None,
                os_name: None,
                os_version: None,
                init_system: None,
                ssh_user: None,
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: None,
                purchase_date: None,
                renewal_date: None,
                billing_period: None,
                monthly_cost: None,
                currency: None,
                status: Some("active".into()),
                tags: None,
                notes: None,
                last_backup_at: None,
            },
        )
        .await
        .unwrap()
        .id
    }

    #[tokio::test]
    async fn links_unlinked_a_record_by_ipv4() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let domain_id = seed_domain(&pool).await;
        let server_id = seed_server(&pool, "203.0.113.50", "12345").await;

        let record = dns_record::create(
            &pool,
            CreateDnsRecord {
                domain_id,
                server_id: None,
                record_type: "A".into(),
                host: Some("vt2".into()),
                full_hostname: Some("app.example.com".into()),
                value: "203.0.113.50".into(),
                ttl: Some(3600),
                priority: None,
                proxied: Some(false),
                notes: None,
            },
        )
        .await
        .unwrap();

        let linked = link_dns_records_for_server(&pool, &server_id, Some("203.0.113.50"), None)
            .await
            .unwrap();
        assert_eq!(linked, 1);

        let updated = dns_record::find_by_id(&pool, &record.id).await.unwrap();
        assert_eq!(updated.server_id.as_deref(), Some(server_id.as_str()));
    }

    #[tokio::test]
    async fn does_not_overwrite_existing_server_link() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let domain_id = seed_domain(&pool).await;
        let server_a = seed_server(&pool, "203.0.113.50", "12345").await;
        let server_b = seed_server(&pool, "203.0.113.50", "67890").await;

        let record = dns_record::create(
            &pool,
            CreateDnsRecord {
                domain_id,
                server_id: Some(server_a.clone()),
                record_type: "A".into(),
                host: Some("vt2".into()),
                full_hostname: Some("app.example.com".into()),
                value: "203.0.113.50".into(),
                ttl: Some(3600),
                priority: None,
                proxied: Some(false),
                notes: None,
            },
        )
        .await
        .unwrap();

        let linked = link_dns_records_for_server(&pool, &server_b, Some("203.0.113.50"), None)
            .await
            .unwrap();
        assert_eq!(linked, 0);

        let updated = dns_record::find_by_id(&pool, &record.id).await.unwrap();
        assert_eq!(updated.server_id.as_deref(), Some(server_a.as_str()));
    }
}
