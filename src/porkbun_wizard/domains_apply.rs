use std::collections::HashMap;

use sqlx::{Row, SqlitePool};

use crate::entities::{
    dns_record::{self, CreateDnsRecord},
    domain::{self, CreateDomain, Domain, UpdateDomain},
};

use super::client::{normalize_domain_name, PorkbunClient};
use super::jobs::PorkbunWizardJobSummary;
use super::preview::DomainPreview;

#[derive(Debug, Clone, Copy)]
pub(crate) struct DomainApplyOptions {
    pub link_existing_domains: bool,
}

#[derive(Default)]
struct DomainApplyCounters {
    created: usize,
    updated: usize,
    skipped: usize,
    cloudflare_ns: usize,
    cloudflare_linked: usize,
}

/// Map of normalized domain name → (cloudflare_account_id, cloudflare_zone_id).
#[derive(Default)]
struct CloudflareZoneIndex {
    by_name: HashMap<String, (String, String)>,
}

impl CloudflareZoneIndex {
    fn get(&self, domain_name: &str) -> Option<&(String, String)> {
        self.by_name
            .get(&normalize_domain_name(domain_name))
            .or_else(|| self.by_name.get(domain_name.trim()))
    }

    fn insert(&mut self, domain_name: &str, account_id: String, zone_id: String) {
        let normalized = normalize_domain_name(domain_name);
        if account_id.trim().is_empty() {
            return;
        }
        self.by_name
            .insert(normalized, (account_id, zone_id.trim().to_string()));
    }
}

/// Build a zone index from local domains + live Cloudflare account zone lists.
async fn build_cloudflare_zone_index(pool: &SqlitePool) -> CloudflareZoneIndex {
    let mut index = CloudflareZoneIndex::default();

    // 1) Already-linked domains in SelfOS
    if let Ok(rows) = sqlx::query(
        "SELECT name, cloudflare_account_id, cloudflare_zone_id
         FROM domains
         WHERE cloudflare_account_id IS NOT NULL
           AND trim(cloudflare_account_id) != ''",
    )
    .fetch_all(pool)
    .await
    {
        for row in rows {
            let name: String = row.get("name");
            let account_id: String = row.get("cloudflare_account_id");
            let zone_id: Option<String> = row.get("cloudflare_zone_id");
            index.insert(
                &name,
                account_id,
                zone_id.unwrap_or_default(),
            );
        }
    }

    // 2) Live zones from every stored Cloudflare account (covers CF-parked
    //    Porkbun domains not yet dual-linked).
    if let Ok(accounts) = crate::entities::cloudflare_account::list(pool).await {
        for account in accounts {
            let auth = match crate::cloudflare_wizard::preview::resolve_auth(
                pool,
                Some(&account.id),
                None,
                None,
                None,
            )
            .await
            {
                Ok(auth) => auth,
                Err(error) => {
                    tracing::debug!(
                        account_id = %account.id,
                        error = %error,
                        "skip cloudflare account while building porkbun CF zone index"
                    );
                    continue;
                }
            };

            let client = crate::cloudflare_wizard::client::CloudflareClient::new(auth);
            match client.list_all_zones().await {
                Ok(zones) => {
                    for zone in zones {
                        index.insert(&zone.name, account.id.clone(), zone.id);
                    }
                }
                Err(error) => {
                    tracing::warn!(
                        account_id = %account.id,
                        error = %error,
                        "failed to list Cloudflare zones for porkbun dual-link"
                    );
                }
            }
        }
    }

    index
}

pub(crate) async fn apply_domain_previews(
    pool: &SqlitePool,
    porkbun_account_id: &str,
    account_label: &str,
    domains: &[DomainPreview],
    options: DomainApplyOptions,
) -> Result<PorkbunWizardJobSummary, String> {
    let mut counters = DomainApplyCounters::default();
    let mut dns_created = 0_usize;
    let mut dns_skipped = 0_usize;
    let mut domains_with_dns_errors = 0_usize;

    let cf_index = build_cloudflare_zone_index(pool).await;

    for preview in domains {
        if preview.dns_fetch_error.is_some() {
            domains_with_dns_errors += 1;
        }
        if preview.uses_cloudflare_dns {
            counters.cloudflare_ns += 1;
        }

        let domain_id = match resolve_domain_id(
            pool,
            porkbun_account_id,
            account_label,
            preview,
            options,
            &cf_index,
            &mut counters,
        )
        .await?
        {
            Some(domain_id) => domain_id,
            None => continue,
        };

        // Domains already DNS-managed elsewhere (e.g. Cloudflare) keep that
        // provider; only import Porkbun DNS when this domain is (or becomes)
        // a Porkbun DNS domain.
        let domain = domain::find_by_id(pool, &domain_id)
            .await
            .map_err(|error| error.to_string())?;
        let import_dns = should_import_porkbun_dns(&domain);

        if import_dns {
            for record in &preview.dns_to_create {
                dns_record::create(
                    pool,
                    CreateDnsRecord {
                        domain_id: domain_id.clone(),
                        server_id: None,
                        record_type: record.record_type.clone(),
                        host: Some(record.host.clone()),
                        full_hostname: Some(record.full_hostname.clone()),
                        value: record.value.clone(),
                        ttl: Some(record.ttl),
                        priority: record.priority,
                        proxied: Some(false),
                        notes: Some(format!(
                            "Imported from Porkbun record {}",
                            record.porkbun_record_id
                        )),
                    },
                )
                .await
                .map_err(|error| error.to_string())?;
                dns_created += 1;
            }
            dns_skipped += preview.dns_existing_count;
        } else {
            dns_skipped += preview.dns_to_create.len() + preview.dns_existing_count;
        }
    }

    Ok(PorkbunWizardJobSummary {
        porkbun_account_id: porkbun_account_id.to_string(),
        domains_created: counters.created,
        domains_updated: counters.updated,
        domains_skipped: counters.skipped,
        dns_created,
        dns_skipped,
        domains_with_dns_errors,
        domains_cloudflare_ns: counters.cloudflare_ns,
        cloudflare_accounts_linked: counters.cloudflare_linked,
        invoices_created: 0,
        invoices_updated: 0,
        renewal_prices_fetched: 0,
        renewal_price_errors: 0,
        balance_display: None,
    })
}

pub(crate) fn format_apply_message(summary: &PorkbunWizardJobSummary) -> String {
    let mut parts = vec![
        format!(
            "{} domain(s) created, {} updated, {} skipped",
            summary.domains_created, summary.domains_updated, summary.domains_skipped
        ),
        format!(
            "{} DNS record(s) created, {} skipped",
            summary.dns_created, summary.dns_skipped
        ),
    ];

    if summary.domains_cloudflare_ns > 0 || summary.cloudflare_accounts_linked > 0 {
        parts.push(format!(
            "{} Cloudflare-NS domain(s), {} Cloudflare account link(s)",
            summary.domains_cloudflare_ns, summary.cloudflare_accounts_linked
        ));
    }

    if summary.invoices_created > 0 || summary.invoices_updated > 0 {
        parts.push(format!(
            "{} renewal invoice(s) created, {} updated",
            summary.invoices_created, summary.invoices_updated
        ));
    }

    if summary.renewal_prices_fetched > 0 {
        parts.push(format!(
            "{} renewal price(s) fetched",
            summary.renewal_prices_fetched
        ));
    }

    if let Some(balance) = summary
        .balance_display
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        parts.push(format!("balance {balance}"));
    }

    format!("Synced Porkbun account: {}", parts.join("; "))
}

async fn resolve_domain_id(
    pool: &SqlitePool,
    porkbun_account_id: &str,
    account_label: &str,
    preview: &DomainPreview,
    options: DomainApplyOptions,
    cf_index: &CloudflareZoneIndex,
    counters: &mut DomainApplyCounters,
) -> Result<Option<String>, String> {
    if let Some(existing_id) = &preview.existing_domain_id {
        if options.link_existing_domains {
            if domain_belongs_to_account(pool, existing_id, porkbun_account_id).await? {
                let existing = domain::find_by_id(pool, existing_id)
                    .await
                    .map_err(|error| error.to_string())?;
                let update = domain_update_from_preview(
                    preview,
                    porkbun_account_id,
                    account_label,
                    &existing,
                    cf_index,
                    counters,
                );
                domain::update(pool, existing_id, update)
                    .await
                    .map_err(|error| error.to_string())?;
                counters.updated += 1;
                return Ok(Some(existing_id.clone()));
            }

            counters.skipped += 1;
            return Ok(None);
        }

        counters.skipped += 1;
        return Ok(Some(existing_id.clone()));
    }

    if !preview.will_create_domain {
        counters.skipped += 1;
        return Ok(None);
    }

    let (cf_account, cf_zone, dns_provider) = resolve_cloudflare_fields(preview, None, cf_index);
    if cf_account.is_some() {
        counters.cloudflare_linked += 1;
    }

    let nameservers = nameservers_field(preview);

    let created = domain::create(
        pool,
        CreateDomain {
            name: preview.name.clone(),
            owner_person_id: None,
            purchased_for_person_id: None,
            purchased_from_website_id: None,
            managed_by_website_id: None,
            registrar: Some("Porkbun".to_string()),
            registrar_account: Some(account_label.to_string()),
            registrar_provider_account_id: None,
            purchase_date: preview.purchase_date.clone(),
            purchase_price: None,
            purchase_currency: None,
            renewal_price: None,
            renewal_currency: None,
            expiry_date: preview.expiry_date.clone(),
            auto_renew: preview.auto_renew,
            registration_years: None,
            nameservers,
            cloudflare_account_id: cf_account,
            cloudflare_zone_id: cf_zone,
            porkbun_account_id: Some(porkbun_account_id.to_string()),
            arvan_account_id: None,
            dns_provider: Some(dns_provider),
            whois_privacy: preview.whois_privacy,
            status: Some(map_status(&preview.status)),
            notes: Some("Imported via Porkbun wizard".to_string()),
        },
    )
    .await
    .map_err(|error| error.to_string())?;
    counters.created += 1;
    Ok(Some(created.id))
}

/// Whether an existing domain may be claimed/updated by this Porkbun account.
///
/// Matches Cloudflare wizard semantics:
/// - unlinked (`porkbun_account_id` null/empty) → claimable
/// - already linked to this account → update
/// - linked to a different Porkbun account → skip
async fn domain_belongs_to_account(
    pool: &SqlitePool,
    domain_id: &str,
    porkbun_account_id: &str,
) -> Result<bool, String> {
    let domain = domain::find_by_id(pool, domain_id)
        .await
        .map_err(|error| error.to_string())?;

    match domain
        .porkbun_account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        None => Ok(true),
        Some(linked) if linked == porkbun_account_id => Ok(true),
        Some(_) => Ok(false),
    }
}

fn nameservers_field(preview: &DomainPreview) -> Option<String> {
    if preview.nameservers.is_empty() {
        None
    } else {
        Some(preview.nameservers.join(", "))
    }
}

/// Resolve Cloudflare account/zone + dns_provider for a Porkbun domain.
///
/// Priority:
/// 1. Existing domain's CF link
/// 2. Preview's existing CF fields
/// 3. Zone index (local domains + live CF zones)
/// 4. If NS look like Cloudflare → dns_provider Cloudflare without account
fn resolve_cloudflare_fields(
    preview: &DomainPreview,
    existing: Option<&Domain>,
    cf_index: &CloudflareZoneIndex,
) -> (Option<String>, Option<String>, String) {
    let existing_account = existing
        .and_then(|domain| domain.cloudflare_account_id.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| {
            preview
                .existing_cloudflare_account_id
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string)
        });

    let existing_zone = existing
        .and_then(|domain| domain.cloudflare_zone_id.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .or_else(|| {
            preview
                .existing_cloudflare_zone_id
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
                .map(str::to_string)
        });

    let indexed = cf_index.get(&preview.name).cloned();

    let (account, zone) = match (existing_account, existing_zone, indexed) {
        (Some(account), zone, indexed) => {
            let zone = zone
                .or_else(|| indexed.map(|(_, z)| z).filter(|z| !z.is_empty()));
            (Some(account), zone)
        }
        (None, _, Some((account, zone))) => {
            let zone = if zone.is_empty() { None } else { Some(zone) };
            (Some(account), zone)
        }
        (None, zone, None) => (None, zone),
    };

    let uses_cf = preview.uses_cloudflare_dns
        || account.is_some()
        || PorkbunClient::nameservers_look_like_cloudflare(&preview.nameservers);

    let dns_provider = if uses_cf {
        "Cloudflare".to_string()
    } else if let Some(existing) = existing {
        let provider = existing.dns_provider.trim();
        if provider.is_empty() || provider.eq_ignore_ascii_case("Porkbun") {
            "Porkbun".to_string()
        } else {
            provider.to_string()
        }
    } else {
        "Porkbun".to_string()
    };

    (account, zone, dns_provider)
}

fn domain_update_from_preview(
    preview: &DomainPreview,
    porkbun_account_id: &str,
    account_label: &str,
    existing: &Domain,
    cf_index: &CloudflareZoneIndex,
    counters: &mut DomainApplyCounters,
) -> UpdateDomain {
    let had_cf = existing
        .cloudflare_account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .is_some();

    let (cf_account, cf_zone, dns_provider) =
        resolve_cloudflare_fields(preview, Some(existing), cf_index);

    if cf_account.is_some() && !had_cf {
        counters.cloudflare_linked += 1;
    } else if cf_account.is_some() && had_cf {
        // Confirmed existing dual-link — count as linked for summary visibility.
        counters.cloudflare_linked += 1;
    }

    // Only overwrite dns_provider when we resolved Cloudflare, or existing is empty/Porkbun.
    let dns_provider = {
        let existing_provider = existing.dns_provider.trim();
        if dns_provider.eq_ignore_ascii_case("Cloudflare") {
            Some("Cloudflare".to_string())
        } else if existing_provider.is_empty() || existing_provider.eq_ignore_ascii_case("Porkbun")
        {
            Some(dns_provider)
        } else {
            None
        }
    };

    let nameservers = nameservers_field(preview).or_else(|| existing.nameservers.clone());

    UpdateDomain {
        registrar: Some("Porkbun".to_string()),
        registrar_account: Some(account_label.to_string()),
        purchase_date: preview
            .purchase_date
            .clone()
            .or(existing.purchase_date.clone()),
        expiry_date: preview.expiry_date.clone().or(existing.expiry_date.clone()),
        auto_renew: preview.auto_renew.or(Some(existing.auto_renew)),
        porkbun_account_id: Some(porkbun_account_id.to_string()),
        cloudflare_account_id: cf_account,
        cloudflare_zone_id: cf_zone,
        nameservers,
        dns_provider,
        whois_privacy: preview.whois_privacy.or(Some(existing.whois_privacy)),
        status: Some(map_status(&preview.status)),
        ..Default::default()
    }
}

fn should_import_porkbun_dns(domain: &Domain) -> bool {
    let provider = domain.dns_provider.trim();
    provider.is_empty() || provider.eq_ignore_ascii_case("Porkbun")
}

fn map_status(remote_status: &str) -> String {
    match remote_status.trim().to_uppercase().as_str() {
        "ACTIVE" => "active".to_string(),
        "EXPIRED" => "expired".to_string(),
        "PENDING" => "pending".to_string(),
        "" => "active".to_string(),
        other => other.to_lowercase(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_domain(dns_provider: &str) -> Domain {
        Domain {
            id: "dom_1".into(),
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
            purchase_currency: "USD".into(),
            renewal_price: None,
            renewal_currency: "USD".into(),
            expiry_date: None,
            auto_renew: false,
            registration_years: 1,
            nameservers: None,
            cloudflare_account_id: None,
            cloudflare_zone_id: None,
            porkbun_account_id: None,
            arvan_account_id: None,
            dns_provider: dns_provider.into(),
            whois_privacy: false,
            status: "active".into(),
            notes: None,
            created_at: String::new(),
            updated_at: String::new(),
        }
    }

    fn sample_preview(name: &str, uses_cf: bool, ns: &[&str]) -> DomainPreview {
        DomainPreview {
            name: name.into(),
            status: "ACTIVE".into(),
            dns_fetch_error: None,
            fetched_dns_count: 0,
            fetched_dns_records: vec![],
            domain_exists: false,
            existing_domain_id: None,
            will_create_domain: true,
            dns_to_create: vec![],
            dns_existing_count: 0,
            purchase_date: None,
            expiry_date: None,
            auto_renew: None,
            whois_privacy: None,
            api_access: true,
            nameservers: ns.iter().map(|s| (*s).to_string()).collect(),
            uses_cloudflare_dns: uses_cf,
            existing_cloudflare_account_id: None,
            existing_cloudflare_zone_id: None,
        }
    }

    #[test]
    fn should_import_porkbun_dns_only_for_porkbun_or_empty() {
        assert!(should_import_porkbun_dns(&sample_domain("Porkbun")));
        assert!(!should_import_porkbun_dns(&sample_domain("Cloudflare")));
        assert!(should_import_porkbun_dns(&sample_domain("")));
    }

    #[test]
    fn resolve_cloudflare_fields_links_from_index() {
        let mut index = CloudflareZoneIndex::default();
        index.insert("example.com", "cfa_1".into(), "zone_1".into());

        let preview = sample_preview(
            "example.com",
            true,
            &["ada.ns.cloudflare.com", "bob.ns.cloudflare.com"],
        );
        let (account, zone, provider) = resolve_cloudflare_fields(&preview, None, &index);
        assert_eq!(account.as_deref(), Some("cfa_1"));
        assert_eq!(zone.as_deref(), Some("zone_1"));
        assert_eq!(provider, "Cloudflare");
    }

    #[test]
    fn resolve_cloudflare_fields_preserves_existing_cf_link() {
        let index = CloudflareZoneIndex::default();
        let mut existing = sample_domain("Cloudflare");
        existing.cloudflare_account_id = Some("cfa_existing".into());
        existing.cloudflare_zone_id = Some("zone_existing".into());

        let preview = sample_preview("example.com", false, &[]);
        let (account, zone, provider) =
            resolve_cloudflare_fields(&preview, Some(&existing), &index);
        assert_eq!(account.as_deref(), Some("cfa_existing"));
        assert_eq!(zone.as_deref(), Some("zone_existing"));
        assert_eq!(provider, "Cloudflare");
    }

    #[test]
    fn nameservers_look_like_cloudflare_detection() {
        assert!(PorkbunClient::nameservers_look_like_cloudflare(&[
            "ada.ns.cloudflare.com".into()
        ]));
        assert!(!PorkbunClient::nameservers_look_like_cloudflare(&[
            "curitiba.ns.porkbun.com".into()
        ]));
    }
}
