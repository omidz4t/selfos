use sqlx::SqlitePool;

use crate::entities::porkbun_account::{self, CreatePorkbunAccount};

use super::billing::sync_account_billing;
use super::billing_merge::merge_billing_summary;
use super::client::{PorkbunAuth, PorkbunClient};
use super::domains_apply::{apply_domain_previews, format_apply_message, DomainApplyOptions};
use super::jobs::{PorkbunWizardJobManager, PorkbunWizardJobSummary};
use super::preview::{PreviewStore, WizardPreviewResponse};

pub async fn run_import_job(
    pool: SqlitePool,
    jobs: PorkbunWizardJobManager,
    previews: PreviewStore,
    job_id: String,
    preview_id: String,
) {
    jobs.set_running(&job_id, "Creating Porkbun account…").await;

    let preview_data = match previews.load_for_import(&pool, &preview_id).await {
        Ok(data) => data,
        Err(error) => {
            jobs.fail(&job_id, error.to_string()).await;
            return;
        }
    };

    let result = import_preview(
        &pool,
        &preview_data.account_name,
        &preview_data.auth,
        &preview_data.response,
    )
    .await;

    match result {
        Ok(summary) => {
            if let Err(error) = previews.delete(&pool, &preview_id).await {
                tracing::warn!(
                    preview_id,
                    error = %error,
                    "failed to delete porkbun wizard preview after import"
                );
            }

            let message = format_apply_message(&summary);
            jobs.complete(&job_id, summary, &message).await;
        }
        Err(error) => {
            jobs.fail(&job_id, error).await;
        }
    }
}

async fn import_preview(
    pool: &SqlitePool,
    account_name: &str,
    auth: &PorkbunAuth,
    preview: &WizardPreviewResponse,
) -> Result<PorkbunWizardJobSummary, String> {
    let account = porkbun_account::create(
        pool,
        CreatePorkbunAccount {
            account_email: account_name.to_string(),
            api_key: Some(auth.api_key.clone()),
            secret_api_key: Some(auth.secret_api_key.clone()),
            account_name: Some(account_name.to_string()),
            project_id: None,
            webhook_endpoint_id: None,
            webhook_secret: None,
            account_balance_cents: None,
            account_balance_display: None,
            balance_synced_at: None,
            is_active: Some(true),
            notes: Some("Imported via Porkbun wizard".to_string()),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    let mut summary = apply_domain_previews(
        pool,
        &account.id,
        &account.account_email,
        &preview.domains,
        DomainApplyOptions {
            link_existing_domains: true,
        },
    )
    .await?;

    let client = PorkbunClient::new(auth.clone());
    let billing = sync_account_billing(pool, &account.id, &client, None).await?;
    merge_billing_summary(&mut summary, billing);

    Ok(summary)
}
