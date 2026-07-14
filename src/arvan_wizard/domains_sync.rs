use sqlx::{Row, SqlitePool};

use crate::entities::domain::{self, CreateDomain, UpdateDomain};

use super::cdn::ArvanCdnDomain;
use super::client::ArvanClient;

#[derive(Debug, Clone, Default)]
pub struct ArvanDomainSyncSummary {
    pub domains_created: usize,
    pub domains_updated: usize,
    pub domains_skipped: usize,
}

pub async fn sync_cdn_domains(
    pool: &SqlitePool,
    arvan_account_id: &str,
    account_label: &str,
    client: &ArvanClient,
) -> Result<ArvanDomainSyncSummary, String> {
    let remote_domains = client
        .list_cdn_domain_entries()
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = ArvanDomainSyncSummary::default();

    for remote in remote_domains {
        match upsert_domain(pool, arvan_account_id, account_label, &remote).await {
            Ok(UpsertAction::Created) => summary.domains_created += 1,
            Ok(UpsertAction::Updated) => summary.domains_updated += 1,
            Ok(UpsertAction::Skipped) => summary.domains_skipped += 1,
            Err(error) => {
                tracing::warn!(
                    domain = %remote.name,
                    arvan_account_id,
                    error = %error,
                    "failed to sync Arvan CDN domain"
                );
                summary.domains_skipped += 1;
            }
        }
    }

    Ok(summary)
}

enum UpsertAction {
    Created,
    Updated,
    Skipped,
}

async fn upsert_domain(
    pool: &SqlitePool,
    arvan_account_id: &str,
    account_label: &str,
    remote: &ArvanCdnDomain,
) -> Result<UpsertAction, String> {
    if let Some(existing_id) = find_domain_id_by_name(pool, &remote.name).await? {
        let existing = domain::find_by_id(pool, &existing_id)
            .await
            .map_err(|error| error.to_string())?;

        if let Some(linked) = existing.arvan_account_id.as_deref() {
            if linked != arvan_account_id {
                return Ok(UpsertAction::Skipped);
            }
        }

        domain::update(
            pool,
            &existing_id,
            UpdateDomain {
                arvan_account_id: Some(arvan_account_id.to_string()),
                dns_provider: Some("Arvan".to_string()),
                registrar: Some("Arvan Cloud".to_string()),
                registrar_account: Some(account_label.to_string()),
                status: Some(map_status(&remote.status)),
                ..Default::default()
            },
        )
        .await
        .map_err(|error| error.to_string())?;

        return Ok(UpsertAction::Updated);
    }

    domain::create(
        pool,
        CreateDomain {
            name: remote.name.clone(),
            owner_person_id: None,
            purchased_for_person_id: None,
            purchased_from_website_id: None,
            managed_by_website_id: None,
            registrar: Some("Arvan Cloud".to_string()),
            registrar_account: Some(account_label.to_string()),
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
            arvan_account_id: Some(arvan_account_id.to_string()),
            dns_provider: Some("Arvan".to_string()),
            whois_privacy: None,
            status: Some(map_status(&remote.status)),
            notes: Some("Imported via Arvan account sync".to_string()),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(UpsertAction::Created)
}

async fn find_domain_id_by_name(pool: &SqlitePool, name: &str) -> Result<Option<String>, String> {
    let row = sqlx::query("SELECT id FROM domains WHERE LOWER(name) = LOWER(?) LIMIT 1")
        .bind(name.trim())
        .fetch_optional(pool)
        .await
        .map_err(|error| error.to_string())?;

    Ok(row.map(|row| row.get("id")))
}

fn map_status(remote_status: &str) -> String {
    match remote_status.trim().to_ascii_lowercase().as_str() {
        "active" => "active".to_string(),
        "pending" | "initializing" => "pending".to_string(),
        "moved" => "moved".to_string(),
        "" => "unknown".to_string(),
        other => other.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::map_status;

    #[test]
    fn map_status_normalizes_known_values() {
        assert_eq!(map_status("active"), "active");
        assert_eq!(map_status("ACTIVE"), "active");
        assert_eq!(map_status(" pending "), "pending");
        assert_eq!(map_status("initializing"), "pending");
        assert_eq!(map_status("moved"), "moved");
    }

    #[test]
    fn map_status_handles_empty_and_unknown() {
        assert_eq!(map_status(""), "unknown");
        assert_eq!(map_status("   "), "unknown");
        assert_eq!(map_status("suspended"), "suspended");
    }
}
