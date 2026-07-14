use sqlx::SqlitePool;

use crate::entities::ovh_account::{self, OvhAccount, UpdateOvhAccount};

use super::client::{OvhClient, OvhMeProfile};
use super::jobs::{OvhWizardJobManager, OvhWizardJobSummary};
use super::preview::resolve_auth;
use super::servers::sync_servers_from_list;

pub async fn run_account_sync_job(
    pool: SqlitePool,
    jobs: OvhWizardJobManager,
    job_id: String,
    ovh_account_id: String,
) {
    jobs.set_running(&job_id, "Syncing from OVH…").await;

    let result = sync_account(&pool, &ovh_account_id).await;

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
    ovh_account_id: &str,
) -> Result<OvhWizardJobSummary, String> {
    let account = ovh_account::find_by_id(pool, ovh_account_id)
        .await
        .map_err(|error| error.to_string())?;

    let auth = resolve_auth(pool, Some(ovh_account_id), None)
        .await
        .map_err(|error| error.to_string())?;
    let client = OvhClient::new(auth).map_err(|error| error.to_string())?;

    let profile = client.me().await.map_err(|error| error.to_string())?;
    let consumer_key_expires_at = client.fetch_consumer_key_expiration().await;
    sync_account_profile(
        pool,
        ovh_account_id,
        &profile,
        &account,
        consumer_key_expires_at,
    )
    .await?;

    let servers = client
        .list_all_servers()
        .await
        .map_err(|error| error.to_string())?;

    let server_summary = sync_servers_from_list(pool, ovh_account_id, &servers, true).await?;

    Ok(OvhWizardJobSummary {
        ovh_account_id: Some(ovh_account_id.to_string()),
        servers_created: server_summary.servers_created,
        servers_updated: server_summary.servers_updated,
        servers_skipped: server_summary.servers_skipped,
    })
}

async fn sync_account_profile(
    pool: &SqlitePool,
    ovh_account_id: &str,
    profile: &OvhMeProfile,
    current: &OvhAccount,
    consumer_key_expires_at: Option<String>,
) -> Result<(), String> {
    let display_name = format_display_name(profile);
    let email = profile.email.trim();
    let mut update = UpdateOvhAccount::default();
    let mut needs_update = false;

    if !display_name.is_empty() && current.account_name.as_deref() != Some(display_name.as_str()) {
        update.account_name = Some(display_name);
        needs_update = true;
    }

    if !email.is_empty() && email != current.account_email {
        let taken = sqlx::query_scalar::<_, String>(
            "SELECT id FROM ovh_accounts WHERE account_email = ? AND id != ?",
        )
        .bind(email)
        .bind(ovh_account_id)
        .fetch_optional(pool)
        .await
        .map_err(|error| error.to_string())?;

        if taken.is_none() {
            update.account_email = Some(email.to_string());
            needs_update = true;
        }
    }

    if consumer_key_expires_at.as_deref() != current.consumer_key_expires_at.as_deref() {
        update.consumer_key_expires_at = consumer_key_expires_at;
        needs_update = true;
    }

    if needs_update {
        ovh_account::update(pool, ovh_account_id, update)
            .await
            .map_err(|error| error.to_string())?;
    }

    Ok(())
}

fn format_display_name(profile: &OvhMeProfile) -> String {
    let first = profile.firstname.trim();
    let last = profile.name.trim();

    match (first.is_empty(), last.is_empty()) {
        (true, true) => profile.nichandle.trim().to_string(),
        (false, true) => first.to_string(),
        (true, false) => last.to_string(),
        (false, false) => format!("{first} {last}"),
    }
}

pub fn format_sync_message(summary: &OvhWizardJobSummary) -> String {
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
    use super::{format_display_name, format_sync_message};
    use crate::ovh_wizard::client::OvhMeProfile;
    use crate::ovh_wizard::jobs::OvhWizardJobSummary;

    #[test]
    fn format_display_name_joins_first_and_last() {
        let profile = OvhMeProfile {
            firstname: "Jane".to_string(),
            name: "Doe".to_string(),
            nichandle: "ab12345-ovh".to_string(),
            email: "jane@example.com".to_string(),
            country: None,
        };

        assert_eq!(format_display_name(&profile), "Jane Doe");
    }

    #[test]
    fn format_display_name_falls_back_to_nichandle() {
        let profile = OvhMeProfile {
            firstname: String::new(),
            name: String::new(),
            nichandle: "ab12345-ovh".to_string(),
            email: "jane@example.com".to_string(),
            country: None,
        };

        assert_eq!(format_display_name(&profile), "ab12345-ovh");
    }

    #[test]
    fn format_sync_message_reports_changes() {
        let message = format_sync_message(&OvhWizardJobSummary {
            ovh_account_id: Some("oac_test".to_string()),
            servers_created: 2,
            servers_updated: 1,
            servers_skipped: 0,
        });

        assert_eq!(message, "2 servers created · 1 server updated");
    }
}
