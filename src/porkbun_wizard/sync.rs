use sqlx::SqlitePool;

use super::billing::sync_account_billing;
use super::billing_merge::merge_billing_summary;
use super::client::PorkbunClient;
use super::domains_apply::{apply_domain_previews, format_apply_message, DomainApplyOptions};
use super::jobs::PorkbunWizardJobManager;
use super::preview::{fetch_porkbun_domains, resolve_auth};

pub async fn run_account_sync_job(
    pool: SqlitePool,
    jobs: PorkbunWizardJobManager,
    job_id: String,
    porkbun_account_id: String,
) {
    jobs.set_running(&job_id, "Fetching from Porkbun…").await;

    let result = sync_account(&pool, &porkbun_account_id, Some((&jobs, &job_id))).await;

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
    porkbun_account_id: &str,
    jobs: Option<(&PorkbunWizardJobManager, &str)>,
) -> Result<super::jobs::PorkbunWizardJobSummary, String> {
    let account = crate::entities::porkbun_account::find_by_id(pool, porkbun_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let auth = resolve_auth(pool, Some(porkbun_account_id), None, None)
        .await
        .map_err(|error| error.to_string())?;

    let fetched = fetch_porkbun_domains(pool, auth.clone())
        .await
        .map_err(|error| error.to_string())?;

    let mut summary = apply_domain_previews(
        pool,
        porkbun_account_id,
        &account.account_email,
        &fetched.domains,
        DomainApplyOptions {
            link_existing_domains: true,
        },
    )
    .await?;

    let client = PorkbunClient::new(auth);
    let billing = sync_account_billing(pool, porkbun_account_id, &client, jobs).await?;
    merge_billing_summary(&mut summary, billing);

    Ok(summary)
}
