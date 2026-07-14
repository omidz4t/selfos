use sqlx::SqlitePool;

use crate::entities::linode_account;

use super::client::LinodeClient;
use super::invoices::sync_invoices_for_account;
use super::jobs::{LinodeWizardJobManager, LinodeWizardJobSummary};
use super::preview::resolve_auth;
use super::servers::sync_servers_from_instances;

pub async fn run_account_sync_job(
    pool: SqlitePool,
    jobs: LinodeWizardJobManager,
    job_id: String,
    linode_account_id: String,
) {
    jobs.set_running(&job_id, "Syncing from Linode…").await;

    let result = sync_account(&pool, &linode_account_id).await;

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
    linode_account_id: &str,
) -> Result<LinodeWizardJobSummary, String> {
    linode_account::find_by_id(pool, linode_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let auth = resolve_auth(pool, Some(linode_account_id), None)
        .await
        .map_err(|error| error.to_string())?;
    let client = LinodeClient::new(auth);

    if let Err(error) = super::identity_ssh::ensure_all_ssh_keys_on_account(pool, &client).await {
        tracing::warn!(
            linode_account_id,
            error = %error,
            "failed to ensure managed SSH keys on Linode account during sync"
        );
    }

    let instances = client
        .list_all_instances()
        .await
        .map_err(|error| error.to_string())?;

    let server_summary =
        sync_servers_from_instances(pool, linode_account_id, &instances, true).await?;

    let invoice_summary = sync_invoices_for_account(pool, linode_account_id, &client).await?;

    Ok(LinodeWizardJobSummary {
        linode_account_id: Some(linode_account_id.to_string()),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
        invoices_created: invoice_summary.invoices_created,
        invoices_updated: invoice_summary.invoices_updated,
        invoices_skipped: invoice_summary.invoices_skipped,
    })
}

pub fn format_sync_message(summary: &LinodeWizardJobSummary) -> String {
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
    if summary.invoices_created > 0 || summary.invoices_updated > 0 {
        parts.push(format!(
            "{} invoice{} synced",
            summary.invoices_created + summary.invoices_updated,
            if summary.invoices_created + summary.invoices_updated == 1 {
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
