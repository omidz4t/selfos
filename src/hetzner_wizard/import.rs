use sqlx::SqlitePool;

use crate::entities::hetzner_account::{self, CreateHetznerAccount};

use super::client::{account_email_from_name, HetznerAuth, HetznerClient};
use super::invoices::sync_invoices_for_account;
use super::jobs::{HetznerWizardJobManager, HetznerWizardJobSummary};
use super::preview::{PreviewKind, PreviewStore};
use super::servers::sync_servers_from_list;
use super::sync::format_sync_message;

pub async fn run_import_job(
    pool: SqlitePool,
    jobs: HetznerWizardJobManager,
    previews: PreviewStore,
    job_id: String,
    preview_id: String,
) {
    jobs.set_running(&job_id, "Importing from Hetzner…").await;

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
                    "failed to delete hetzner wizard preview after import"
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
    hetzner_account_id: Option<String>,
    auth: &'a HetznerAuth,
    response: &'a super::preview::WizardPreviewResponse,
}

async fn import_preview(
    pool: &SqlitePool,
    preview_data: &super::preview::StoredPreview,
) -> Result<HetznerWizardJobSummary, String> {
    let context = ImportContext {
        preview_kind: preview_data.preview_kind,
        account_name: preview_data.account_name.as_deref(),
        hetzner_account_id: preview_data.hetzner_account_id.clone(),
        auth: &preview_data.auth,
        response: &preview_data.response,
    };

    let hetzner_account_id = resolve_hetzner_account_id(pool, &context).await?;
    let client = HetznerClient::new(context.auth.clone());

    let servers = client
        .list_all_servers()
        .await
        .map_err(|error| error.to_string())?;

    let pricing = client.pricing().await.ok();

    let server_summary =
        sync_servers_from_list(pool, &hetzner_account_id, &servers, pricing.as_ref(), false)
            .await?;

    let invoice_summary = sync_invoices_for_account(pool, &hetzner_account_id, &client).await?;

    Ok(HetznerWizardJobSummary {
        hetzner_account_id: Some(hetzner_account_id),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
        invoices_created: invoice_summary.invoices_created,
        invoices_updated: invoice_summary.invoices_updated,
        invoices_skipped: invoice_summary.invoices_skipped,
    })
}

async fn resolve_hetzner_account_id(
    pool: &SqlitePool,
    context: &ImportContext<'_>,
) -> Result<String, String> {
    if let Some(account_id) = &context.hetzner_account_id {
        hetzner_account::find_by_id(pool, account_id)
            .await
            .map_err(|error| error.to_string())?;
        return Ok(account_id.clone());
    }

    if context.preview_kind != PreviewKind::Account {
        return Err("hetzner_account_id is required for server import".to_string());
    }

    let account_name = context
        .account_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "account name is required".to_string())?;

    let email = context
        .response
        .hetzner_email
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| account_email_from_name(account_name));

    let account = hetzner_account::create(
        pool,
        CreateHetznerAccount {
            account_email: email,
            api_token: Some(context.auth.api_token.clone()),
            account_name: Some(account_name.to_string()),
            project_id: None,
            is_active: Some(true),
            notes: Some(format!("Imported via Hetzner wizard as {account_name}")),
        },
    )
    .await
    .map_err(|error| error.to_string())?;

    Ok(account.id)
}

fn format_import_message(kind: PreviewKind, summary: &HetznerWizardJobSummary) -> String {
    if summary.servers_created == 0 && kind == PreviewKind::Account {
        let mut message = "Hetzner account connected".to_string();
        if summary.invoices_created > 0 || summary.invoices_updated > 0 {
            message.push_str(&format!(
                " · {} billing record{} synced",
                summary.invoices_created + summary.invoices_updated,
                if summary.invoices_created + summary.invoices_updated == 1 {
                    ""
                } else {
                    "s"
                }
            ));
        } else {
            message.push_str(" — no new servers to import");
        }
        return message;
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
    if summary.invoices_created > 0 || summary.invoices_updated > 0 {
        message.push_str(&format!(
            " · {} billing record{} synced",
            summary.invoices_created + summary.invoices_updated,
            if summary.invoices_created + summary.invoices_updated == 1 {
                ""
            } else {
                "s"
            }
        ));
    }
    message
}
