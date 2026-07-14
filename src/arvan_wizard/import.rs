use sqlx::SqlitePool;

use crate::entities::arvan_account::{self, CreateArvanAccount};

use super::billing::sync_account_billing;
use super::client::storage_api_key;
use super::client::ArvanClient;
use super::domains_sync::sync_cdn_domains;
use super::jobs::{ArvanWizardJobManager, ArvanWizardJobSummary};
use super::preview::{PreviewKind, PreviewStore};
use super::servers::{purge_stale_quota_placeholders, sync_servers_from_list};
use super::sync::format_sync_message;

pub async fn run_import_job(
    pool: SqlitePool,
    jobs: ArvanWizardJobManager,
    previews: PreviewStore,
    job_id: String,
    preview_id: String,
) {
    jobs.set_running(&job_id, "Importing from Arvan…").await;

    let preview_data = match previews.load_for_import(&pool, &preview_id).await {
        Ok(data) => data,
        Err(error) => {
            jobs.fail(&job_id, error.to_string()).await;
            return;
        }
    };

    let result = import_preview(&pool, &preview_data).await;

    match result {
        Ok(summary) => {
            if let Err(error) = previews.delete(&pool, &preview_id).await {
                tracing::warn!(
                    preview_id,
                    error = %error,
                    "failed to delete arvan wizard preview after import"
                );
            }

            let message = format_import_message(preview_data.preview_kind, &summary);
            jobs.complete(&job_id, summary, &message).await;
        }
        Err(error) => {
            jobs.fail(&job_id, error).await;
        }
    }
}

struct ImportContext<'a> {
    preview_kind: PreviewKind,
    account_name: Option<&'a str>,
    account_email: Option<&'a str>,
    arvan_account_id: Option<String>,
    auth: &'a super::client::ArvanAuth,
    response: &'a super::preview::WizardPreviewResponse,
}

async fn import_preview(
    pool: &SqlitePool,
    preview_data: &super::preview::StoredPreview,
) -> Result<ArvanWizardJobSummary, String> {
    let context = ImportContext {
        preview_kind: preview_data.preview_kind,
        account_name: preview_data.account_name.as_deref(),
        account_email: preview_data.account_email.as_deref(),
        arvan_account_id: preview_data.arvan_account_id.clone(),
        auth: &preview_data.auth,
        response: &preview_data.response,
    };

    let arvan_account_id = resolve_arvan_account_id(pool, &context).await?;
    let client = ArvanClient::new(context.auth.clone()).map_err(|error| error.to_string())?;

    let servers = client
        .list_all_servers()
        .await
        .map_err(|error| error.to_string())?;

    let mut server_summary =
        sync_servers_from_list(pool, &arvan_account_id, &servers, false).await?;
    let purge_summary = purge_stale_quota_placeholders(pool, &arvan_account_id, &servers).await?;
    server_summary.servers_skipped += purge_summary.servers_skipped;

    let account = arvan_account::find_by_id(pool, &arvan_account_id)
        .await
        .map_err(|error| error.to_string())?;
    let account_label = account
        .account_name
        .or(Some(account.account_email.clone()))
        .unwrap_or_else(|| "Arvan account".to_string());

    let domain_summary = sync_cdn_domains(pool, &arvan_account_id, &account_label, &client)
        .await
        .unwrap_or_default();

    let billing_summary = sync_account_billing(pool, &arvan_account_id, &client, &servers)
        .await
        .unwrap_or_default();

    Ok(ArvanWizardJobSummary {
        arvan_account_id: Some(arvan_account_id),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
        domains_created: domain_summary.domains_created,
        domains_updated: domain_summary.domains_updated,
        cdn_domain_count: billing_summary.cdn_domain_count,
        monthly_estimate_display: Some(billing_summary.monthly_estimate_display),
    })
}

async fn resolve_arvan_account_id(
    pool: &SqlitePool,
    context: &ImportContext<'_>,
) -> Result<String, String> {
    if let Some(account_id) = &context.arvan_account_id {
        arvan_account::find_by_id(pool, account_id)
            .await
            .map_err(|error| error.to_string())?;
        return Ok(account_id.clone());
    }

    if context.preview_kind != PreviewKind::Account {
        return Err("arvan_account_id is required for server import".to_string());
    }

    let account_name = context
        .account_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "account name is required".to_string())?;

    let email = context
        .account_email
        .or(context.response.arvan_email.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "Arvan account email is missing".to_string())?;

    let account = arvan_account::create(
        pool,
        CreateArvanAccount {
            account_email: email.to_string(),
            api_key: Some(storage_api_key(&context.auth.api_key)),
            account_name: Some(account_name.to_string()),
            project_id: None,
            account_balance_rials: None,
            account_balance_display: None,
            balance_synced_at: None,
            monthly_estimate_rials: None,
            monthly_estimate_display: None,
            cdn_domain_count: None,
            instances_used: None,
            cores_used: None,
            ram_used_mb: None,
            billing_synced_at: None,
            is_active: Some(true),
            notes: Some(format!("Imported via Arvan wizard as {account_name}")),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(account.id)
}

fn format_import_message(kind: PreviewKind, summary: &ArvanWizardJobSummary) -> String {
    if summary.servers_created == 0 && kind == PreviewKind::Account {
        return "Arvan account connected — no new servers to import".to_string();
    }

    if summary.servers_created == 0 {
        return format_sync_message(summary);
    }

    let mut message = format!(
        "Imported {} server{}",
        summary.servers_created,
        if summary.servers_created == 1 {
            ""
        } else {
            "s"
        }
    );
    if summary.servers_skipped > 0 {
        message.push_str(&format!(" · skipped {} existing", summary.servers_skipped));
    }
    message
}
