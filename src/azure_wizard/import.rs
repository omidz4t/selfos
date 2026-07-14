use sqlx::SqlitePool;

use crate::entities::azure_account::{self, CreateAzureAccount};

use super::client::{account_email_for_subscription, AzureClient};
use super::jobs::{AzureWizardJobManager, AzureWizardJobSummary};
use super::preview::{PreviewKind, PreviewStore};
use super::servers::sync_servers_from_list;
use super::sync::format_sync_message;

pub async fn run_import_job(
    pool: SqlitePool,
    jobs: AzureWizardJobManager,
    previews: PreviewStore,
    job_id: String,
    preview_id: String,
) {
    jobs.set_running(&job_id, "Importing from Azure…").await;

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
                    "failed to delete azure wizard preview after import"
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
    azure_account_id: Option<String>,
    auth: &'a super::client::AzureAuth,
    response: &'a super::preview::WizardPreviewResponse,
}

async fn import_preview(
    pool: &SqlitePool,
    preview_data: &super::preview::StoredPreview,
) -> Result<AzureWizardJobSummary, String> {
    let context = ImportContext {
        preview_kind: preview_data.preview_kind,
        account_name: preview_data.account_name.as_deref(),
        azure_account_id: preview_data.azure_account_id.clone(),
        auth: &preview_data.auth,
        response: &preview_data.response,
    };

    let azure_account_id = resolve_azure_account_id(pool, &context).await?;
    sync_account_metadata(pool, &azure_account_id, &context).await?;
    let client = AzureClient::new(context.auth.clone()).map_err(|error| error.to_string())?;

    let vms = client
        .list_all_vms()
        .await
        .map_err(|error| error.to_string())?;

    let server_summary = sync_servers_from_list(pool, &azure_account_id, &vms, false).await?;

    Ok(AzureWizardJobSummary {
        azure_account_id: Some(azure_account_id),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
    })
}

async fn resolve_azure_account_id(
    pool: &SqlitePool,
    context: &ImportContext<'_>,
) -> Result<String, String> {
    if let Some(account_id) = &context.azure_account_id {
        azure_account::find_by_id(pool, account_id)
            .await
            .map_err(|error| error.to_string())?;
        return Ok(account_id.clone());
    }

    if context.preview_kind != PreviewKind::Account {
        return Err("azure_account_id is required for server import".to_string());
    }

    let account_name = context
        .account_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "account name is required".to_string())?;

    let subscription_id = context
        .response
        .azure_subscription_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "Azure subscription id is missing".to_string())?;

    let account = azure_account::create(
        pool,
        CreateAzureAccount {
            account_email: account_email_for_subscription(subscription_id),
            tenant_id: Some(context.auth.tenant_id.clone()),
            client_id: Some(context.auth.client_id.clone()),
            client_secret: context.auth.client_secret.clone(),
            refresh_token: context.auth.refresh_token.clone(),
            auth_kind: Some(context.auth.auth_kind.as_str().to_string()),
            subscription_id: Some(subscription_id.to_string()),
            subscription_name: context.response.azure_subscription_name.clone(),
            account_name: Some(account_name.to_string()),
            project_id: None,
            is_active: Some(true),
            notes: Some(format!("Imported via Azure wizard as {account_name}")),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(account.id)
}

async fn sync_account_metadata(
    pool: &SqlitePool,
    azure_account_id: &str,
    context: &ImportContext<'_>,
) -> Result<(), String> {
    let mut update = azure_account::UpdateAzureAccount::default();
    let mut needs_update = true;

    update.auth_kind = Some(context.auth.auth_kind.as_str().to_string());

    if let Some(refresh_token) = context
        .auth
        .refresh_token
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        update.refresh_token = Some(refresh_token.to_string());
        needs_update = true;
    }

    if let Some(client_secret) = context
        .auth
        .client_secret
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        update.client_secret = Some(client_secret.to_string());
        needs_update = true;
    }

    if let Some(subscription_name) = context
        .response
        .azure_subscription_name
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        update.subscription_name = Some(subscription_name.to_string());
        needs_update = true;
    }

    if let Some(account_name) = context
        .account_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        update.account_name = Some(account_name.to_string());
        needs_update = true;
    }

    if needs_update {
        azure_account::update(pool, azure_account_id, update)
            .await
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

fn format_import_message(kind: PreviewKind, summary: &AzureWizardJobSummary) -> String {
    if summary.servers_created == 0 && kind == PreviewKind::Account {
        return "Azure account connected — no new servers to import".to_string();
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
