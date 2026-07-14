use sqlx::SqlitePool;

use crate::entities::{
    dns_record::{self, CreateDnsRecord},
    domain::{self, CreateDomain, Domain, UpdateDomain},
};

use super::jobs::CloudflareWizardJobSummary;
use super::preview::ZonePreview;
use super::registrar::{
    ensure_renewal_invoice, has_cloudflare_registrar_metadata, registrar_for_zone,
    registrar_provider_account_for_domain, resolve_cloudflare_registrar_provider_account,
};

#[derive(Debug, Clone, Copy)]
pub(crate) struct ZoneApplyOptions {
    pub link_existing_domains: bool,
}

#[derive(Default)]
struct DomainApplyCounters {
    created: usize,
    updated: usize,
    skipped: usize,
    invoices_created: usize,
}

pub(crate) async fn apply_zone_previews(
    pool: &SqlitePool,
    cloudflare_account_id: &str,
    account_email: &str,
    zones: &[ZonePreview],
    options: ZoneApplyOptions,
) -> Result<CloudflareWizardJobSummary, String> {
    let registrar_provider_account_id =
        resolve_cloudflare_registrar_provider_account(pool, account_email)
            .await
            .ok();

    let mut counters = DomainApplyCounters::default();
    let mut dns_created = 0_usize;
    let mut dns_skipped = 0_usize;
    let mut zones_with_dns_errors = 0_usize;

    for zone in zones {
        if zone.dns_fetch_error.is_some() {
            zones_with_dns_errors += 1;
        }

        let domain_id = match resolve_domain_id(
            pool,
            cloudflare_account_id,
            zone,
            options,
            registrar_provider_account_id.as_deref(),
            &mut counters,
        )
        .await?
        {
            Some(domain_id) => domain_id,
            None => continue,
        };

        for record in &zone.dns_to_create {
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
                    proxied: Some(record.proxied),
                    notes: Some(format!(
                        "Imported from Cloudflare record {}",
                        record.cloudflare_record_id
                    )),
                },
            )
            .await
            .map_err(|error| error.to_string())?;
            dns_created += 1;
        }

        dns_skipped += zone.dns_existing_count;
    }

    Ok(CloudflareWizardJobSummary {
        cloudflare_account_id: cloudflare_account_id.to_string(),
        domains_created: counters.created,
        domains_updated: counters.updated,
        domains_skipped: counters.skipped,
        dns_created,
        dns_skipped,
        zones_with_dns_errors,
        invoices_created: counters.invoices_created,
    })
}

async fn resolve_domain_id(
    pool: &SqlitePool,
    cloudflare_account_id: &str,
    zone: &ZonePreview,
    options: ZoneApplyOptions,
    registrar_provider_account_id: Option<&str>,
    counters: &mut DomainApplyCounters,
) -> Result<Option<String>, String> {
    if let Some(existing_id) = &zone.existing_domain_id {
        if options.link_existing_domains {
            if domain_belongs_to_account(pool, existing_id, cloudflare_account_id).await? {
                let existing = domain::find_by_id(pool, existing_id)
                    .await
                    .map_err(|error| error.to_string())?;
                domain::update(
                    pool,
                    existing_id,
                    domain_update_from_zone(
                        zone,
                        cloudflare_account_id,
                        registrar_provider_account_id,
                        &existing,
                    ),
                )
                .await
                .map_err(|error| error.to_string())?;
                sync_registrar_invoice(
                    pool,
                    existing_id,
                    zone,
                    existing.renewal_price,
                    &existing.renewal_currency,
                    &mut counters.invoices_created,
                )
                .await?;
                counters.updated += 1;
                return Ok(Some(existing_id.clone()));
            }

            counters.skipped += 1;
            return Ok(None);
        }

        counters.skipped += 1;
        return Ok(Some(existing_id.clone()));
    }

    if !zone.will_create_domain {
        counters.skipped += 1;
        return Ok(None);
    }

    let is_registrar_only = zone.source == "registrar" || zone.zone_id.is_empty();
    let cloudflare_zone_id = if is_registrar_only {
        None
    } else {
        Some(zone.zone_id.clone())
    };
    let registrar = registrar_for_zone(zone, None);
    let registrar_provider_account_id = if has_cloudflare_registrar_metadata(zone) {
        registrar_provider_account_for_domain(None, registrar_provider_account_id)
    } else {
        None
    };
    let status = if is_registrar_only {
        Some("active".to_string())
    } else {
        Some(zone.status.clone())
    };
    let notes = if is_registrar_only {
        Some("Imported from Cloudflare Registrar".to_string())
    } else {
        None
    };

    let created = domain::create(
        pool,
        CreateDomain {
            name: zone.name.clone(),
            owner_person_id: None,
            purchased_for_person_id: None,
            purchased_from_website_id: None,
            managed_by_website_id: None,
            registrar,
            registrar_account: None,
            registrar_provider_account_id,
            purchase_date: zone.registrar_purchase_date.clone(),
            purchase_price: None,
            purchase_currency: None,
            renewal_price: None,
            renewal_currency: None,
            expiry_date: zone.registrar_expiry_date.clone(),
            auto_renew: zone.registrar_auto_renew,
            registration_years: None,
            nameservers: None,
            cloudflare_account_id: Some(cloudflare_account_id.to_string()),
            cloudflare_zone_id,
            porkbun_account_id: None,
            arvan_account_id: None,
            dns_provider: Some("Cloudflare".to_string()),
            whois_privacy: None,
            status,
            notes,
        },
    )
    .await
    .map_err(|error| error.to_string())?;
    sync_registrar_invoice(
        pool,
        &created.id,
        zone,
        created.renewal_price,
        &created.renewal_currency,
        &mut counters.invoices_created,
    )
    .await?;
    counters.created += 1;
    Ok(Some(created.id))
}

async fn sync_registrar_invoice(
    pool: &SqlitePool,
    domain_id: &str,
    zone: &ZonePreview,
    renewal_price: Option<f64>,
    renewal_currency: &str,
    invoices_created: &mut usize,
) -> Result<(), String> {
    if !has_cloudflare_registrar_metadata(zone) {
        return Ok(());
    }

    let Some(expiry_date) = zone
        .registrar_expiry_date
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    else {
        return Ok(());
    };

    if ensure_renewal_invoice(
        pool,
        domain_id,
        &zone.name,
        expiry_date,
        renewal_price,
        renewal_currency,
    )
    .await?
    {
        *invoices_created += 1;
    }

    Ok(())
}

async fn domain_belongs_to_account(
    pool: &SqlitePool,
    domain_id: &str,
    cloudflare_account_id: &str,
) -> Result<bool, String> {
    let domain = domain::find_by_id(pool, domain_id)
        .await
        .map_err(|error| error.to_string())?;

    match domain
        .cloudflare_account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        None => Ok(true),
        Some(linked) if linked == cloudflare_account_id => Ok(true),
        Some(_) => Ok(false),
    }
}

fn domain_update_from_zone(
    zone: &ZonePreview,
    cloudflare_account_id: &str,
    registrar_provider_account_id: Option<&str>,
    existing: &Domain,
) -> UpdateDomain {
    let is_registrar_only = zone.source == "registrar" || zone.zone_id.is_empty();
    let cloudflare_zone_id = if is_registrar_only {
        None
    } else {
        Some(zone.zone_id.clone())
    };

    let registrar_provider_account_id = if has_cloudflare_registrar_metadata(zone) {
        registrar_provider_account_for_domain(
            existing.registrar_provider_account_id.as_deref(),
            registrar_provider_account_id,
        )
    } else {
        None
    };

    UpdateDomain {
        cloudflare_account_id: Some(cloudflare_account_id.to_string()),
        cloudflare_zone_id,
        registrar: registrar_for_zone(zone, existing.registrar.as_deref()),
        registrar_provider_account_id,
        purchase_date: zone.registrar_purchase_date.clone(),
        expiry_date: zone.registrar_expiry_date.clone(),
        auto_renew: zone.registrar_auto_renew,
        status: Some(zone.status.clone()),
        dns_provider: Some("Cloudflare".to_string()),
        ..Default::default()
    }
}

pub(crate) fn format_apply_message(summary: &CloudflareWizardJobSummary) -> String {
    let mut parts = Vec::new();

    if summary.domains_created > 0 {
        parts.push(format!(
            "{} domain{} created",
            summary.domains_created,
            if summary.domains_created == 1 {
                ""
            } else {
                "s"
            }
        ));
    }
    if summary.domains_updated > 0 {
        parts.push(format!(
            "{} domain{} updated",
            summary.domains_updated,
            if summary.domains_updated == 1 {
                ""
            } else {
                "s"
            }
        ));
    }
    if summary.dns_created > 0 {
        parts.push(format!(
            "{} DNS record{} created",
            summary.dns_created,
            if summary.dns_created == 1 { "" } else { "s" }
        ));
    }
    if summary.invoices_created > 0 {
        parts.push(format!(
            "{} renewal invoice{} created",
            summary.invoices_created,
            if summary.invoices_created == 1 {
                ""
            } else {
                "s"
            }
        ));
    }

    if parts.is_empty() {
        "Already up to date".to_string()
    } else {
        parts.join(" · ")
    }
}
