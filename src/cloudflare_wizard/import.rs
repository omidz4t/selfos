use sqlx::SqlitePool;

use crate::entities::cloudflare_account::{self, CreateCloudflareAccount};

use super::client::CloudflareAuth;
use super::jobs::{CloudflareWizardJobManager, CloudflareWizardJobSummary};
use super::preview::{PreviewStore, WizardPreviewResponse};
use super::zones_apply::{apply_zone_previews, format_apply_message, ZoneApplyOptions};

pub async fn run_import_job(
    pool: SqlitePool,
    jobs: CloudflareWizardJobManager,
    previews: PreviewStore,
    job_id: String,
    preview_id: String,
) {
    jobs.set_running(&job_id, "Creating Cloudflare account…")
        .await;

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
                    "failed to delete cloudflare wizard preview after import"
                );
            }

            let message = format_apply_message(&summary);
            jobs.complete(&job_id, summary, &message).await;
        }
        Err(error) => {
            jobs.fail(&job_id, error.to_string()).await;
        }
    }
}

async fn import_preview(
    pool: &SqlitePool,
    account_name: &str,
    auth: &CloudflareAuth,
    preview: &WizardPreviewResponse,
) -> Result<CloudflareWizardJobSummary, String> {
    let (api_token, api_key, stored_email) = match auth {
        CloudflareAuth::ApiToken(token) => (Some(token.clone()), None, account_name.to_string()),
        CloudflareAuth::GlobalApiKey { email, key } => (None, Some(key.clone()), email.clone()),
    };

    let account = cloudflare_account::create(
        pool,
        CreateCloudflareAccount {
            account_email: stored_email,
            api_token,
            api_key,
            account_id: preview.cloudflare_account_id.clone(),
            project_id: None,
            is_active: Some(true),
            notes: Some("Imported via Cloudflare wizard".to_string()),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    apply_zone_previews(
        pool,
        &account.id,
        &account.account_email,
        &preview.zones,
        ZoneApplyOptions {
            link_existing_domains: true,
        },
    )
    .await
}
