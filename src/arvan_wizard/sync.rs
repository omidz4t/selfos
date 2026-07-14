use sqlx::SqlitePool;

use crate::entities::arvan_account;

use super::billing::sync_account_billing;
use super::client::ArvanClient;
use super::domains_sync::sync_cdn_domains;
use super::jobs::{ArvanWizardJobManager, ArvanWizardJobSummary};
use super::preview::resolve_auth;
use super::servers::{purge_stale_quota_placeholders, sync_servers_from_list};

pub async fn run_account_sync_job(
    pool: SqlitePool,
    jobs: ArvanWizardJobManager,
    job_id: String,
    arvan_account_id: String,
) {
    jobs.set_running(&job_id, "Syncing from Arvan…").await;

    let result = sync_account(&pool, &arvan_account_id).await;

    match result {
        Ok(summary) => {
            let message = format_sync_message(&summary);
            jobs.complete(&job_id, summary, &message).await;
        }
        Err(error) => {
            jobs.fail(&job_id, error).await;
        }
    }
}

pub async fn sync_account(
    pool: &SqlitePool,
    arvan_account_id: &str,
) -> Result<ArvanWizardJobSummary, String> {
    arvan_account::find_by_id(pool, arvan_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let auth = resolve_auth(pool, Some(arvan_account_id), None)
        .await
        .map_err(|error| error.to_string())?;
    let client = ArvanClient::new(auth).map_err(|error| error.to_string())?;

    let servers = client
        .list_all_servers()
        .await
        .map_err(|error| error.to_string())?;

    let mut server_summary = sync_servers_from_list(pool, arvan_account_id, &servers, true).await?;
    let purge_summary = purge_stale_quota_placeholders(pool, arvan_account_id, &servers).await?;
    server_summary.servers_skipped += purge_summary.servers_skipped;

    let account = arvan_account::find_by_id(pool, arvan_account_id)
        .await
        .map_err(|error| error.to_string())?;
    let account_label = account
        .account_name
        .or(Some(account.account_email.clone()))
        .unwrap_or_else(|| "Arvan account".to_string());

    let domain_summary = sync_cdn_domains(pool, arvan_account_id, &account_label, &client)
        .await
        .unwrap_or_default();

    let billing_summary = sync_account_billing(pool, arvan_account_id, &client, &servers)
        .await
        .unwrap_or_default();

    Ok(ArvanWizardJobSummary {
        arvan_account_id: Some(arvan_account_id.to_string()),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
        domains_created: domain_summary.domains_created,
        domains_updated: domain_summary.domains_updated,
        cdn_domain_count: billing_summary.cdn_domain_count,
        monthly_estimate_display: Some(billing_summary.monthly_estimate_display),
    })
}

pub fn format_sync_message(summary: &ArvanWizardJobSummary) -> String {
    let mut parts = Vec::new();

    if summary.servers_created > 0 {
        parts.push(format!(
            "{} server{} created",
            summary.servers_created,
            if summary.servers_created == 1 {
                ""
            } else {
                "s"
            }
        ));
    }
    if summary.servers_updated > 0 {
        parts.push(format!(
            "{} server{} updated",
            summary.servers_updated,
            if summary.servers_updated == 1 {
                ""
            } else {
                "s"
            }
        ));
    }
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

    parts.push("Billing snapshot refreshed".to_string());
    parts.join(" · ")
}
