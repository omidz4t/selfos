use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{Row, SqlitePool};

use crate::background_jobs::get_job;
use crate::ssh::exec::ssh_exec_with_timeout;

use super::jobs::DeploymentJobSummary;
use super::runner::{build_ssh_config, load_server};

const RELAY_NOCREATE_FILE: &str = "/etc/chatmail-nocreate";
const RELAY_REGISTRATION_TIMEOUT_SECS: u64 = 30;

const RELAY_REGISTRATION_STATUS_SCRIPT: &str = r##"set -euo pipefail
python3 <<'PY'
import json
import os
from pathlib import Path

conf_path = Path("/usr/local/lib/chatmaild/chatmail.ini")
mailboxes_dir = None
mail_domain = None
if conf_path.is_file():
    for line in conf_path.read_text().splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped.startswith("mailboxes_dir") and "=" in stripped:
            mailboxes_dir = stripped.split("=", 1)[1].strip()
        elif stripped.startswith("mail_domain") and "=" in stripped:
            mail_domain = stripped.split("=", 1)[1].strip()

if not mailboxes_dir and mail_domain:
    mailboxes_dir = f"/home/vmail/mail/{mail_domain}"

registered = 0
if mailboxes_dir:
    root = Path(mailboxes_dir)
    if root.is_dir():
        registered = sum(
            1
            for entry in root.iterdir()
            if entry.is_dir() and "@" in entry.name
        )

print(
    json.dumps(
        {
            "registration_open": not os.path.exists("/etc/chatmail-nocreate"),
            "registered_accounts": registered,
        }
    )
)
PY
"##;

const RELAY_REGISTRATION_CLOSE_SCRIPT: &str = r#"set -euo pipefail
touch /etc/chatmail-nocreate
"#;

const RELAY_REGISTRATION_OPEN_SCRIPT: &str = r#"set -euo pipefail
rm -f /etc/chatmail-nocreate
"#;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct RelayRegistrationSyncResponse {
    pub registration_open: bool,
    pub registered_accounts: i64,
    pub nocreate_file: String,
    pub synced_at: String,
}

#[derive(Debug, Deserialize)]
struct RelayRegistrationStatusPayload {
    registration_open: bool,
    registered_accounts: i64,
}

fn deployment_summary_from_job(summary: Option<Value>) -> Result<DeploymentJobSummary, String> {
    let value = summary.ok_or_else(|| "deployment summary is missing".to_string())?;
    serde_json::from_value(value).map_err(|err| format!("invalid deployment summary: {err}"))
}

fn format_ssh_error(host: &str, port: u16, username: &str, err: String) -> String {
    format!("SSH to {username}@{host}:{port} failed: {err}")
}

fn parse_registration_status(raw: &str) -> Result<RelayRegistrationStatusPayload, String> {
    serde_json::from_str(raw.trim())
        .map_err(|err| format!("invalid relay registration status JSON: {err}"))
}

async fn prepare_relay_registration_ssh(
    pool: &SqlitePool,
    job_id: &str,
    username: Option<String>,
    password: Option<String>,
    private_key: Option<String>,
) -> Result<
    (
        DeploymentJobSummary,
        crate::ssh::SshConnectConfig,
        (String, u16, String),
    ),
    String,
> {
    let username = username
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let password = password
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let private_key = private_key
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());

    if password.is_none() && private_key.is_none() {
        return Err("password or private_key is required for SSH access".to_string());
    }

    let job = get_job(pool, job_id)
        .await?
        .ok_or_else(|| format!("deployment job {job_id} not found"))?;

    if job.job_type != "deployment" {
        return Err("job is not a deployment".to_string());
    }
    if job.status != crate::background_jobs::BackgroundJobStatus::Completed {
        return Err("deployment must be completed before managing relay registration".to_string());
    }

    let summary = deployment_summary_from_job(job.summary)?;
    if !summary.app.trim().eq_ignore_ascii_case("relay") {
        return Err("deployment app is not relay".to_string());
    }

    let server = load_server(pool, &summary.server_id).await?;
    let mut ssh_config = build_ssh_config(&server, password.as_deref().unwrap_or(""));
    if let Some(username) = username {
        ssh_config.username = username;
    }
    if password.is_some() {
        ssh_config.password = password;
        ssh_config.private_key = None;
    } else {
        ssh_config.password = None;
        ssh_config.private_key = private_key;
    }

    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    Ok((summary, ssh_config, ssh_target))
}

async fn read_registration_status_via_ssh(
    ssh_config: &crate::ssh::SshConnectConfig,
    ssh_target: &(String, u16, String),
) -> Result<RelayRegistrationStatusPayload, String> {
    let raw = ssh_exec_with_timeout(
        ssh_config,
        RELAY_REGISTRATION_STATUS_SCRIPT,
        RELAY_REGISTRATION_TIMEOUT_SECS,
    )
    .await
    .map_err(|err| format_ssh_error(&ssh_target.0, ssh_target.1, &ssh_target.2, err))?;

    parse_registration_status(&raw).map_err(|err| {
        format!(
            "Relay registration status on {}@{}:{} failed: {err}",
            ssh_target.2, ssh_target.0, ssh_target.1
        )
    })
}

async fn merge_relay_registration_into_job_summary(
    pool: &SqlitePool,
    job_id: &str,
    registration_open: bool,
    registered_accounts: i64,
    synced_at: &str,
) -> Result<(), String> {
    let row = sqlx::query("SELECT summary_json FROM background_jobs WHERE id = ?")
        .bind(job_id)
        .fetch_optional(pool)
        .await
        .map_err(|err| err.to_string())?
        .ok_or_else(|| format!("deployment job {job_id} not found"))?;

    let summary_raw: Option<String> = row.get("summary_json");
    let mut summary = summary_raw
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
        .unwrap_or_else(|| json!({}));

    let Some(summary_obj) = summary.as_object_mut() else {
        return Err("deployment summary is not an object".to_string());
    };

    summary_obj.insert(
        "relay_registration_open".to_string(),
        Value::Bool(registration_open),
    );
    summary_obj.insert(
        "relay_registration_synced_at".to_string(),
        Value::String(synced_at.to_string()),
    );
    summary_obj.insert(
        "relay_registered_accounts".to_string(),
        Value::Number(registered_accounts.into()),
    );
    summary_obj.remove("relay_registration_sync_error");
    summary_obj.remove("relay_registration_sync_failed_at");

    let summary_json = serde_json::to_string(&summary).map_err(|err| err.to_string())?;
    sqlx::query(
        "UPDATE background_jobs
         SET summary_json = ?, updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(summary_json)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;

    Ok(())
}

async fn record_relay_registration_sync_error(
    pool: &SqlitePool,
    job_id: &str,
    error: &str,
) -> Result<(), String> {
    let row = sqlx::query("SELECT summary_json FROM background_jobs WHERE id = ?")
        .bind(job_id)
        .fetch_optional(pool)
        .await
        .map_err(|err| err.to_string())?
        .ok_or_else(|| format!("deployment job {job_id} not found"))?;

    let summary_raw: Option<String> = row.get("summary_json");
    let mut summary = summary_raw
        .as_deref()
        .and_then(|raw| serde_json::from_str::<Value>(raw).ok())
        .unwrap_or_else(|| json!({}));

    let Some(summary_obj) = summary.as_object_mut() else {
        return Err("deployment summary is not an object".to_string());
    };

    summary_obj.insert(
        "relay_registration_sync_error".to_string(),
        Value::String(error.to_string()),
    );
    summary_obj.insert(
        "relay_registration_sync_failed_at".to_string(),
        Value::String(Utc::now().to_rfc3339()),
    );

    let summary_json = serde_json::to_string(&summary).map_err(|err| err.to_string())?;
    sqlx::query(
        "UPDATE background_jobs
         SET summary_json = ?, updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(summary_json)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;

    Ok(())
}

pub async fn sync_relay_registration(
    pool: &SqlitePool,
    job_id: &str,
    username: Option<String>,
    password: Option<String>,
    private_key: Option<String>,
) -> Result<RelayRegistrationSyncResponse, String> {
    let (_summary, ssh_config, ssh_target) =
        prepare_relay_registration_ssh(pool, job_id, username, password, private_key).await?;

    let status = match read_registration_status_via_ssh(&ssh_config, &ssh_target).await {
        Ok(status) => status,
        Err(err) => {
            let _ = record_relay_registration_sync_error(pool, job_id, &err).await;
            return Err(err);
        }
    };

    let synced_at = Utc::now().to_rfc3339();
    merge_relay_registration_into_job_summary(
        pool,
        job_id,
        status.registration_open,
        status.registered_accounts,
        &synced_at,
    )
    .await?;

    Ok(RelayRegistrationSyncResponse {
        registration_open: status.registration_open,
        registered_accounts: status.registered_accounts,
        nocreate_file: RELAY_NOCREATE_FILE.to_string(),
        synced_at,
    })
}

pub async fn set_relay_registration(
    pool: &SqlitePool,
    job_id: &str,
    enabled: bool,
    username: Option<String>,
    password: Option<String>,
    private_key: Option<String>,
) -> Result<RelayRegistrationSyncResponse, String> {
    let (_summary, ssh_config, ssh_target) =
        prepare_relay_registration_ssh(pool, job_id, username, password, private_key).await?;

    let script = if enabled {
        RELAY_REGISTRATION_OPEN_SCRIPT
    } else {
        RELAY_REGISTRATION_CLOSE_SCRIPT
    };

    if let Err(err) =
        ssh_exec_with_timeout(&ssh_config, script, RELAY_REGISTRATION_TIMEOUT_SECS).await
    {
        let message = format_ssh_error(&ssh_target.0, ssh_target.1, &ssh_target.2, err);
        let _ = record_relay_registration_sync_error(pool, job_id, &message).await;
        return Err(message);
    }

    let status = match read_registration_status_via_ssh(&ssh_config, &ssh_target).await {
        Ok(status) => status,
        Err(err) => {
            let _ = record_relay_registration_sync_error(pool, job_id, &err).await;
            return Err(err);
        }
    };

    if status.registration_open != enabled {
        let message = format!(
            "Relay registration on {}@{}:{} did not change to {}",
            ssh_target.2,
            ssh_target.0,
            ssh_target.1,
            if enabled { "open" } else { "closed" }
        );
        let _ = record_relay_registration_sync_error(pool, job_id, &message).await;
        return Err(message);
    }

    let synced_at = Utc::now().to_rfc3339();
    merge_relay_registration_into_job_summary(
        pool,
        job_id,
        status.registration_open,
        status.registered_accounts,
        &synced_at,
    )
    .await?;

    Ok(RelayRegistrationSyncResponse {
        registration_open: status.registration_open,
        registered_accounts: status.registered_accounts,
        nocreate_file: RELAY_NOCREATE_FILE.to_string(),
        synced_at,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_registration_status_reads_open_flag_and_account_count() {
        let open =
            parse_registration_status(r#"{"registration_open":true,"registered_accounts":12}"#)
                .expect("open status should parse");
        assert!(open.registration_open);
        assert_eq!(open.registered_accounts, 12);

        let closed =
            parse_registration_status(r#"{"registration_open":false,"registered_accounts":0}"#)
                .expect("closed status should parse");
        assert!(!closed.registration_open);
        assert_eq!(closed.registered_accounts, 0);
    }
}
