use sqlx::SqlitePool;

use crate::entities::azure_account::{self, AzureAccount, UpdateAzureAccount};

use super::client::AzureClient;
use super::jobs::{AzureWizardJobManager, AzureWizardJobSummary};
use super::preview::resolve_auth;
use super::servers::sync_servers_from_list;

pub async fn run_account_sync_job(
    pool: SqlitePool,
    jobs: AzureWizardJobManager,
    job_id: String,
    azure_account_id: String,
) {
    jobs.set_running(&job_id, "Syncing from Azure…").await;

    let result = sync_account(&pool, &azure_account_id).await;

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
    azure_account_id: &str,
) -> Result<AzureWizardJobSummary, String> {
    let account = azure_account::find_by_id(pool, azure_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let auth = resolve_auth(pool, Some(azure_account_id), None)
        .await
        .map_err(|error| error.to_string())?;
    let client = AzureClient::new(auth).map_err(|error| error.to_string())?;

    let subscription = client
        .subscription()
        .await
        .map_err(|error| error.to_string())?;
    sync_account_profile(pool, azure_account_id, &subscription, &account).await?;

    let vms = client
        .list_all_vms()
        .await
        .map_err(|error| error.to_string())?;

    let server_summary = sync_servers_from_list(pool, azure_account_id, &vms, true).await?;

    Ok(AzureWizardJobSummary {
        azure_account_id: Some(azure_account_id.to_string()),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
    })
}

async fn sync_account_profile(
    pool: &SqlitePool,
    azure_account_id: &str,
    subscription: &super::client::AzureSubscription,
    current: &AzureAccount,
) -> Result<(), String> {
    let display_name = subscription.display_name.trim();
    let mut update = UpdateAzureAccount::default();
    let mut needs_update = false;

    if !display_name.is_empty() && current.subscription_name.as_deref() != Some(display_name) {
        update.subscription_name = Some(display_name.to_string());
        needs_update = true;
    }

    if !subscription.subscription_id.is_empty()
        && current.subscription_id.as_deref() != Some(subscription.subscription_id.as_str())
    {
        update.subscription_id = Some(subscription.subscription_id.clone());
        needs_update = true;
    }

    if needs_update {
        azure_account::update(pool, azure_account_id, update)
            .await
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

pub fn format_sync_message(summary: &AzureWizardJobSummary) -> String {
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

    if parts.is_empty() {
        "Already up to date".to_string()
    } else {
        parts.join(" · ")
    }
}

#[cfg(test)]
mod tests {
    use super::format_sync_message;
    use crate::azure_wizard::jobs::AzureWizardJobSummary;

    #[test]
    fn format_sync_message_reports_changes() {
        let message = format_sync_message(&AzureWizardJobSummary {
            azure_account_id: Some("azc_test".to_string()),
            servers_created: 2,
            servers_updated: 1,
            servers_skipped: 0,
        });

        assert_eq!(message, "2 servers created · 1 server updated");
    }
}
