use sqlx::SqlitePool;

use crate::entities::cloudflare_account::{self, UpdateCloudflareAccount};

use super::jobs::{CloudflareWizardJobManager, CloudflareWizardJobSummary};
use super::preview::{fetch_cloudflare_zones, resolve_auth};
use super::zones_apply::{apply_zone_previews, format_apply_message, ZoneApplyOptions};

pub async fn run_account_sync_job(
    pool: SqlitePool,
    jobs: CloudflareWizardJobManager,
    job_id: String,
    cloudflare_account_id: String,
) {
    jobs.set_running(&job_id, "Fetching from Cloudflare…").await;

    let result = sync_account(&pool, &cloudflare_account_id).await;

    match result {
        Ok(summary) => {
            let message = format_apply_message(&summary);
            jobs.complete(&job_id, summary, &message).await;
        }
        Err(error) => {
            jobs.fail(&job_id, error).await;
        }
    }
}

pub async fn sync_account(
    pool: &SqlitePool,
    cloudflare_account_id: &str,
) -> Result<CloudflareWizardJobSummary, String> {
    let account = cloudflare_account::find_by_id(pool, cloudflare_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let auth = resolve_auth(pool, Some(cloudflare_account_id), None, None, None)
        .await
        .map_err(|error| error.to_string())?;

    let filter_cf_account_id = account
        .account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    let fetched = fetch_cloudflare_zones(pool, auth, &account.account_email, filter_cf_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let missing_cf_account_id = account
        .account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .is_none();
    if missing_cf_account_id {
        if let Some(cf_account_id) = fetched.cloudflare_account_id.as_deref() {
            cloudflare_account::update(
                pool,
                cloudflare_account_id,
                UpdateCloudflareAccount {
                    account_id: Some(cf_account_id.to_string()),
                    ..Default::default()
                },
            )
            .await
            .map_err(|error| error.to_string())?;
        }
    }

    apply_zone_previews(
        pool,
        cloudflare_account_id,
        &account.account_email,
        &fetched.zones,
        ZoneApplyOptions {
            link_existing_domains: true,
        },
    )
    .await
}
