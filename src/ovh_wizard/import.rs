use sqlx::SqlitePool;

use crate::entities::ovh_account::{self, CreateOvhAccount};

use super::client::OvhClient;
use super::jobs::{OvhWizardJobManager, OvhWizardJobSummary};
use super::preview::{PreviewKind, PreviewStore};
use super::servers::sync_servers_from_list;
use super::sync::format_sync_message;

pub async fn run_import_job(
    pool: SqlitePool,
    jobs: OvhWizardJobManager,
    previews: PreviewStore,
    job_id: String,
    preview_id: String,
) {
    jobs.set_running(&job_id, "Importing from OVH…").await;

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
                    "failed to delete ovh wizard preview after import"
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
    ovh_account_id: Option<String>,
    auth: &'a super::client::OvhAuth,
    response: &'a super::preview::WizardPreviewResponse,
}

async fn import_preview(
    pool: &SqlitePool,
    preview_data: &super::preview::StoredPreview,
) -> Result<OvhWizardJobSummary, String> {
    let context = ImportContext {
        preview_kind: preview_data.preview_kind,
        account_name: preview_data.account_name.as_deref(),
        ovh_account_id: preview_data.ovh_account_id.clone(),
        auth: &preview_data.auth,
        response: &preview_data.response,
    };

    let ovh_account_id = resolve_ovh_account_id(pool, &context).await?;
    sync_consumer_key_expiration(pool, &ovh_account_id, &context).await?;
    let client = OvhClient::new(context.auth.clone()).map_err(|error| error.to_string())?;

    let servers = client
        .list_all_servers()
        .await
        .map_err(|error| error.to_string())?;

    let server_summary = sync_servers_from_list(pool, &ovh_account_id, &servers, false).await?;

    Ok(OvhWizardJobSummary {
        ovh_account_id: Some(ovh_account_id),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
    })
}

async fn resolve_ovh_account_id(
    pool: &SqlitePool,
    context: &ImportContext<'_>,
) -> Result<String, String> {
    if let Some(account_id) = &context.ovh_account_id {
        ovh_account::find_by_id(pool, account_id)
            .await
            .map_err(|error| error.to_string())?;
        return Ok(account_id.clone());
    }

    if context.preview_kind != PreviewKind::Account {
        return Err("ovh_account_id is required for server import".to_string());
    }

    let account_name = context
        .account_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "account name is required".to_string())?;

    let email = context
        .response
        .ovh_email
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "OVH profile email is missing".to_string())?;

    let account = ovh_account::create(
        pool,
        CreateOvhAccount {
            account_email: email.to_string(),
            application_key: Some(context.auth.application_key.clone()),
            application_secret: Some(context.auth.application_secret.clone()),
            consumer_key: Some(context.auth.consumer_key.clone()),
            consumer_key_expires_at: context.response.consumer_key_expires_at.clone(),
            endpoint: Some(context.auth.normalized_endpoint()),
            account_name: Some(account_name.to_string()),
            project_id: None,
            is_active: Some(true),
            notes: Some(format!("Imported via OVH wizard as {account_name}")),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(account.id)
}

async fn sync_consumer_key_expiration(
    pool: &SqlitePool,
    ovh_account_id: &str,
    context: &ImportContext<'_>,
) -> Result<(), String> {
    let mut expires_at = context.response.consumer_key_expires_at.clone();
    if expires_at.is_none() {
        let client = OvhClient::new(context.auth.clone()).map_err(|error| error.to_string())?;
        expires_at = client.fetch_consumer_key_expiration().await;
    }

    let Some(expires_at) = expires_at else {
        return Ok(());
    };

    ovh_account::update(
        pool,
        ovh_account_id,
        crate::entities::ovh_account::UpdateOvhAccount {
            consumer_key_expires_at: Some(expires_at),
            ..Default::default()
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(())
}

fn format_import_message(kind: PreviewKind, summary: &OvhWizardJobSummary) -> String {
    if summary.servers_created == 0 && kind == PreviewKind::Account {
        return "OVH account connected — no new servers to import".to_string();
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
