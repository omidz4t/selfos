use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::{Row, SqlitePool};

use crate::background_jobs::get_job;
use crate::ssh::exec::ssh_exec_with_timeout;

use super::jobs::DeploymentJobSummary;
use super::runner::{build_ssh_config, load_server};

const MADMAIL_SYNC_TIMEOUT_SECS: u64 = 90;

const MADMAIL_SYNC_SCRIPT: &str = r#"set -euo pipefail

MADMAIL_BIN=""
for candidate in madmail maddy; do
  if command -v "${candidate}" >/dev/null 2>&1; then
    MADMAIL_BIN="$(command -v "${candidate}")"
    break
  fi
done
if [ -z "${MADMAIL_BIN}" ] && [ -x /usr/local/bin/madmail ]; then
  MADMAIL_BIN=/usr/local/bin/madmail
fi

BIN_NAME="$(basename "${MADMAIL_BIN:-madmail}")"
CONF="/etc/${BIN_NAME}/${BIN_NAME}.conf"
ADMIN_PATH="/api/admin"
TOKEN=""
API_URL=""
STATE_DIR=""

if [ -f "${CONF}" ]; then
  CONF_STATE="$(grep -E '^[[:space:]]*state_dir[[:space:]]+' "${CONF}" 2>/dev/null | head -1 | awk '{print $2}' || true)"
  if [ -n "${CONF_STATE}" ]; then
    STATE_DIR="${CONF_STATE}"
  fi
fi

if [ -z "${STATE_DIR}" ] && command -v systemctl >/dev/null 2>&1; then
  STATE_DIR="$(systemctl show "${BIN_NAME}.service" -p StateDirectoryPath --value 2>/dev/null || true)"
  if [ -z "${STATE_DIR}" ]; then
    STATE_DIR_NAME="$(systemctl show "${BIN_NAME}.service" -p StateDirectory --value 2>/dev/null || true)"
    if [ -n "${STATE_DIR_NAME}" ]; then
      case "${STATE_DIR_NAME}" in
        /*) STATE_DIR="${STATE_DIR_NAME}" ;;
        *) STATE_DIR="/var/lib/${STATE_DIR_NAME}" ;;
      esac
    fi
  fi
fi

if [ -z "${STATE_DIR}" ]; then
  STATE_DIR="/var/lib/${BIN_NAME}"
fi

if [ -f "${CONF}" ]; then
  CONF_TOKEN="$(grep -E '^[[:space:]]*admin_token[[:space:]]+' "${CONF}" 2>/dev/null | head -1 | awk '{print $2}' || true)"
  if [ "${CONF_TOKEN}" = "disabled" ]; then
    echo "SELFOS_MADMAIL_ERROR=admin API is disabled in ${CONF}" >&2
    exit 1
  fi
  if [ -n "${CONF_TOKEN}" ]; then
    TOKEN="${CONF_TOKEN}"
  fi
  CONF_PATH="$(grep -E '^[[:space:]]*admin_path[[:space:]]+' "${CONF}" 2>/dev/null | head -1 | awk '{print $2}' || true)"
  if [ -n "${CONF_PATH}" ]; then
    ADMIN_PATH="${CONF_PATH}"
  fi
fi

if [ -z "${TOKEN}" ] && [ -f "${STATE_DIR}/admin_token" ]; then
  TOKEN="$(tr -d '[:space:]' < "${STATE_DIR}/admin_token")"
fi

if [ -z "${TOKEN}" ]; then
  echo "SELFOS_MADMAIL_ERROR=admin token not found in ${STATE_DIR}/admin_token or ${CONF}" >&2
  exit 1
fi

if [ -n "${MADMAIL_BIN}" ]; then
  "${MADMAIL_BIN}" admin-web enable >/dev/null 2>&1 || true
fi

ADMIN_WEB_ENABLED="unknown"
ADMIN_WEB_PATH="/admin"
if [ -n "${MADMAIL_BIN}" ]; then
  JSON_STATUS="$("${MADMAIL_BIN}" admin-web --json status 2>/dev/null || true)"
  if [ -n "${JSON_STATUS}" ] && echo "${JSON_STATUS}" | grep -q '{'; then
    PARSED="$(printf '%s' "${JSON_STATUS}" | python3 -c 'import json,sys
try:
  d=json.load(sys.stdin)
  en=d.get("enabled")
  if isinstance(en,bool):
    print("enabled" if en else "disabled")
  elif isinstance(en,str):
    print(en)
  else:
    print("unknown")
  print(d.get("path") or "/admin")
except Exception:
  print("unknown")
  print("/admin")' 2>/dev/null || true)"
    ADMIN_WEB_ENABLED="$(printf '%s' "${PARSED}" | sed -n '1p')"
    ADMIN_WEB_PATH="$(printf '%s' "${PARSED}" | sed -n '2p')"
  else
    STATUS_OUT="$("${MADMAIL_BIN}" admin-web status 2>/dev/null || true)"
    if echo "${STATUS_OUT}" | grep -qi 'disabled'; then
      ADMIN_WEB_ENABLED="disabled"
    elif echo "${STATUS_OUT}" | grep -qi 'enabled'; then
      ADMIN_WEB_ENABLED="enabled"
    fi
    PARSED_PATH="$(echo "${STATUS_OUT}" | grep -i 'Admin Web Path' | sed 's/.*:[[:space:]]*//' | head -1)"
    if [ -n "${PARSED_PATH}" ] && [ "${PARSED_PATH}" != "(config default)" ]; then
      ADMIN_WEB_PATH="${PARSED_PATH}"
    fi
  fi
fi

export TOKEN API_URL ADMIN_WEB_ENABLED ADMIN_WEB_PATH ADMIN_PATH BIN_NAME
python3 <<'PY'
import json
import os
import ssl
import sys
import urllib.error
import urllib.request

token = os.environ["TOKEN"].strip()
api_url = os.environ.get("API_URL") or None
admin_web_enabled = os.environ.get("ADMIN_WEB_ENABLED")
admin_web_path = os.environ.get("ADMIN_WEB_PATH") or "/admin"
admin_path = os.environ.get("ADMIN_PATH") or "/api/admin"
if not admin_path.startswith("/"):
    admin_path = "/" + admin_path

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE


def admin_get(resource: str) -> dict:
    payload = json.dumps(
        {
            "method": "GET",
            "resource": resource,
            "headers": {"Authorization": f"Bearer {token}"},
            "body": {},
        }
    ).encode()
    req = urllib.request.Request(
        f"https://127.0.0.1{admin_path}",
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, context=ctx, timeout=45) as resp:
        body = json.loads(resp.read().decode())
    inner_status = body.get("status", 0)
    if inner_status == 401:
        raise RuntimeError(
            "admin API unauthorized — token on disk does not match the running "
            f"{os.environ.get('BIN_NAME', 'madmail')} process; restart the service "
            "if a previous sync regenerated the token file"
        )
    if inner_status != 200:
        detail = body.get("error") or f"status {inner_status}"
        raise RuntimeError(f"admin API {resource} failed: {detail}")
    return body


def admin_get_optional(resource: str):
    try:
        return admin_get(resource)
    except RuntimeError as exc:
        if "status 404" in str(exc) or "unknown resource" in str(exc):
            return None
        raise


try:
    status = admin_get("/admin/status")
    storage = admin_get("/admin/storage")
    tokens = admin_get_optional("/admin/registration-token")
except Exception as exc:
    print(f"SELFOS_MADMAIL_ERROR={exc}", file=sys.stderr)
    sys.exit(1)

print(
    json.dumps(
        {
            "admin_web_enabled": admin_web_enabled,
            "admin_web_path": admin_web_path,
            "admin_api_url": api_url,
            "admin_token": token,
            "status": status,
            "storage": storage,
            "tokens": tokens,
        }
    )
)
PY
"#;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MadmailAdminInfo {
    pub admin_web_enabled: Option<String>,
    pub admin_web_path: Option<String>,
    pub admin_api_url: Option<String>,
    pub admin_token: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct MadmailStats {
    pub version: Option<String>,
    pub registered_users: Option<i64>,
    pub imap_connections: Option<i32>,
    pub imap_unique_ips: Option<i32>,
    pub turn_relays: Option<i32>,
    pub shadowsocks_connections: Option<i32>,
    pub shadowsocks_unique_ips: Option<i32>,
    pub sent_messages: Option<i64>,
    pub received_messages: Option<i64>,
    pub outbound_messages: Option<i64>,
    pub uptime: Option<String>,
    pub disk_percent_used: Option<f64>,
    pub disk_used_bytes: Option<u64>,
    pub disk_total_bytes: Option<u64>,
    pub disk_available_bytes: Option<u64>,
    pub registration_tokens: Option<i64>,
    pub email_server_connection_ips: Option<i32>,
    pub email_server_domain_servers: Option<i32>,
    pub email_server_ip_servers: Option<i32>,
    pub push_mode: Option<String>,
    pub push_enabled: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
pub struct MadmailSyncResponse {
    pub stats: MadmailStats,
    pub admin: MadmailAdminInfo,
    pub synced_at: String,
}

#[derive(Debug, Deserialize)]
struct MadmailAdminEnvelope {
    status: Option<i64>,
    body: Option<Value>,
    error: Option<Value>,
}

#[derive(Debug, Deserialize)]
struct MadmailSyncPayload {
    admin_web_enabled: Option<String>,
    admin_web_path: Option<String>,
    admin_api_url: Option<String>,
    admin_token: Option<String>,
    status: Value,
    storage: Value,
    #[serde(default)]
    tokens: Option<Value>,
}

pub fn parse_madmail_sync_response(raw: &str) -> Result<(MadmailStats, MadmailAdminInfo), String> {
    let payload: MadmailSyncPayload =
        serde_json::from_str(raw).map_err(|err| format!("invalid madmail sync JSON: {err}"))?;

    let stats = extract_madmail_stats_from_sync(&payload)?;
    let admin = MadmailAdminInfo {
        admin_web_enabled: payload.admin_web_enabled,
        admin_web_path: payload.admin_web_path,
        admin_api_url: payload.admin_api_url,
        admin_token: payload.admin_token,
    };

    Ok((stats, admin))
}

fn extract_madmail_stats_from_sync(payload: &MadmailSyncPayload) -> Result<MadmailStats, String> {
    let status_body = parse_madmail_admin_body(&payload.status, "/admin/status")?;
    let storage_body = parse_madmail_admin_body(&payload.storage, "/admin/storage")?;
    let token_total = payload
        .tokens
        .as_ref()
        .and_then(|value| parse_madmail_admin_body(value, "/admin/registration-token").ok())
        .and_then(|body| body.get("total").and_then(Value::as_i64));

    Ok(merge_madmail_stats_bodies(
        &status_body,
        &storage_body,
        token_total,
    ))
}

fn parse_madmail_admin_body(value: &Value, resource: &str) -> Result<Value, String> {
    let envelope: MadmailAdminEnvelope = serde_json::from_value(value.clone())
        .map_err(|err| format!("invalid madmail admin JSON for {resource}: {err}"))?;

    let status = envelope.status.unwrap_or(0);
    if status == 401 {
        return Err(format!(
            "admin API unauthorized for {resource} — token on disk does not match the running \
             madmail process; run `systemctl restart madmail` on the server if a previous sync \
             regenerated the token file"
        ));
    }
    if status != 200 {
        let detail = envelope
            .error
            .map(|value| value.to_string())
            .unwrap_or_else(|| format!("madmail {resource} returned status {status}"));
        return Err(detail);
    }

    envelope
        .body
        .ok_or_else(|| format!("madmail {resource} response missing body"))
}

fn merge_madmail_stats_bodies(
    status_body: &Value,
    storage_body: &Value,
    registration_tokens: Option<i64>,
) -> MadmailStats {
    let users = status_body.get("users");
    let imap = status_body.get("imap");
    let turn = status_body.get("turn");
    let shadowsocks = status_body.get("shadowsocks");
    let email_servers = status_body.get("email_servers");
    let disk = storage_body.get("disk");
    let uptime = status_body
        .get("uptime")
        .and_then(|value| value.get("duration"))
        .and_then(|value| value.as_str())
        .map(str::to_string);

    MadmailStats {
        version: status_body
            .get("version")
            .and_then(|value| value.as_str())
            .map(str::to_string),
        registered_users: users
            .and_then(|value| value.get("registered"))
            .and_then(Value::as_i64),
        imap_connections: imap
            .and_then(|value| value.get("connections"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        imap_unique_ips: imap
            .and_then(|value| value.get("unique_ips"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        turn_relays: turn
            .and_then(|value| value.get("relays"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        shadowsocks_connections: shadowsocks
            .and_then(|value| value.get("connections"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        shadowsocks_unique_ips: shadowsocks
            .and_then(|value| value.get("unique_ips"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        sent_messages: status_body.get("sent_messages").and_then(Value::as_i64),
        received_messages: status_body.get("received_messages").and_then(Value::as_i64),
        outbound_messages: status_body.get("outbound_messages").and_then(Value::as_i64),
        uptime,
        disk_percent_used: disk
            .and_then(|value| value.get("percent_used"))
            .and_then(Value::as_f64),
        disk_used_bytes: disk
            .and_then(|value| value.get("used_bytes"))
            .and_then(Value::as_u64),
        disk_total_bytes: disk
            .and_then(|value| value.get("total_bytes"))
            .and_then(Value::as_u64),
        disk_available_bytes: disk
            .and_then(|value| value.get("available_bytes"))
            .and_then(Value::as_u64),
        registration_tokens,
        email_server_connection_ips: email_servers
            .and_then(|value| value.get("connection_ips"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        email_server_domain_servers: email_servers
            .and_then(|value| value.get("domain_servers"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        email_server_ip_servers: email_servers
            .and_then(|value| value.get("ip_servers"))
            .and_then(Value::as_i64)
            .and_then(|value| i32::try_from(value).ok()),
        push_mode: None,
        push_enabled: None,
    }
}

pub fn parse_madmail_overview_response(raw: &str) -> Result<MadmailStats, String> {
    let envelope: MadmailAdminEnvelope =
        serde_json::from_str(raw).map_err(|err| format!("invalid madmail admin JSON: {err}"))?;
    parse_madmail_overview_envelope(envelope)
}

fn parse_madmail_overview_envelope(envelope: MadmailAdminEnvelope) -> Result<MadmailStats, String> {
    let status = envelope.status.unwrap_or(0);
    if status != 200 {
        let detail = envelope
            .error
            .map(|value| value.to_string())
            .unwrap_or_else(|| format!("madmail admin returned status {status}"));
        return Err(detail);
    }

    let body = envelope
        .body
        .ok_or_else(|| "madmail admin response missing body".to_string())?;

    Ok(extract_madmail_stats(&body))
}

fn extract_madmail_stats(body: &Value) -> MadmailStats {
    let empty = json!({});
    merge_madmail_stats_bodies(body, &empty, None)
}

fn deployment_summary_from_job(summary: Option<Value>) -> Result<DeploymentJobSummary, String> {
    let value = summary.ok_or_else(|| "deployment summary is missing".to_string())?;
    serde_json::from_value(value).map_err(|err| format!("invalid deployment summary: {err}"))
}

fn format_ssh_error(host: &str, port: u16, username: &str, err: String) -> String {
    format!("SSH to {username}@{host}:{port} failed: {err}")
}

fn resolve_admin_api_url(summary: &DeploymentJobSummary) -> Option<String> {
    let host = summary
        .app_domain
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .or_else(|| {
            summary
                .ipv4
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty())
        })?;

    Some(format!("https://{host}/api/admin"))
}

pub async fn sync_madmail_stats(
    pool: &SqlitePool,
    job_id: &str,
    username: Option<String>,
    password: Option<String>,
    private_key: Option<String>,
) -> Result<MadmailSyncResponse, String> {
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
        return Err("deployment must be completed before syncing madmail stats".to_string());
    }

    let summary = deployment_summary_from_job(job.summary)?;
    if !summary.app.trim().eq_ignore_ascii_case("madmail") {
        return Err("deployment app is not madmail".to_string());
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

    let raw =
        match ssh_exec_with_timeout(&ssh_config, MADMAIL_SYNC_SCRIPT, MADMAIL_SYNC_TIMEOUT_SECS)
            .await
        {
            Ok(raw) => raw,
            Err(err) => {
                let message = format_ssh_error(&ssh_target.0, ssh_target.1, &ssh_target.2, err);
                let _ = record_madmail_sync_error(pool, job_id, &message).await;
                return Err(message);
            }
        };

    let (stats, mut admin) = match parse_madmail_sync_response(raw.trim()) {
        Ok(parsed) => parsed,
        Err(err) => {
            let message = format!(
                "Madmail admin API on {}@{}:{} failed: {err}",
                ssh_target.2, ssh_target.0, ssh_target.1
            );
            let _ = record_madmail_sync_error(pool, job_id, &message).await;
            return Err(message);
        }
    };

    if admin
        .admin_api_url
        .as_deref()
        .map(str::trim)
        .is_none_or(str::is_empty)
    {
        admin.admin_api_url = resolve_admin_api_url(&summary);
    }

    let synced_at = Utc::now().to_rfc3339();

    merge_madmail_sync_into_job_summary(pool, job_id, &stats, &admin, &synced_at).await?;

    Ok(MadmailSyncResponse {
        stats,
        admin,
        synced_at,
    })
}

async fn record_madmail_sync_error(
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
        "madmail_stats_sync_error".to_string(),
        Value::String(error.to_string()),
    );
    summary_obj.insert(
        "madmail_stats_sync_failed_at".to_string(),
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

async fn merge_madmail_sync_into_job_summary(
    pool: &SqlitePool,
    job_id: &str,
    stats: &MadmailStats,
    admin: &MadmailAdminInfo,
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
        "madmail_stats".to_string(),
        serde_json::to_value(stats).map_err(|err| err.to_string())?,
    );
    summary_obj.insert(
        "madmail_admin".to_string(),
        serde_json::to_value(admin).map_err(|err| err.to_string())?,
    );
    summary_obj.insert(
        "madmail_stats_synced_at".to_string(),
        Value::String(synced_at.to_string()),
    );
    summary_obj.remove("madmail_stats_sync_error");
    summary_obj.remove("madmail_stats_sync_failed_at");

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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parse_madmail_sync_response_extracts_dashboard_metrics_and_admin_info() {
        let raw = r#"{
            "admin_web_enabled": "enabled",
            "admin_web_path": "/admin",
            "admin_api_url": "https://mail.example.org/api/admin",
            "admin_token": "secret-token",
            "status": {
                "status": 200,
                "resource": "/admin/status",
                "body": {
                    "version": "0.2.1",
                    "users": { "registered": 12 },
                    "imap": { "connections": 3, "unique_ips": 2 },
                    "turn": { "relays": 5 },
                    "shadowsocks": { "connections": 2, "unique_ips": 1 },
                    "sent_messages": 40,
                    "received_messages": 55,
                    "outbound_messages": 18,
                    "uptime": { "duration": "2h 15m 3s" },
                    "email_servers": {
                        "connection_ips": 9,
                        "domain_servers": 4,
                        "ip_servers": 2
                    }
                },
                "error": null
            },
            "storage": {
                "status": 200,
                "resource": "/admin/storage",
                "body": {
                    "disk": {
                        "percent_used": 42.5,
                        "used_bytes": 1000,
                        "total_bytes": 2000,
                        "available_bytes": 1000
                    }
                },
                "error": null
            },
            "tokens": {
                "status": 200,
                "resource": "/admin/registration-token",
                "body": { "total": 4 },
                "error": null
            }
        }"#;

        let (stats, admin) = parse_madmail_sync_response(raw).expect("sync should parse");
        assert_eq!(stats.version.as_deref(), Some("0.2.1"));
        assert_eq!(stats.registered_users, Some(12));
        assert_eq!(stats.imap_connections, Some(3));
        assert_eq!(stats.imap_unique_ips, Some(2));
        assert_eq!(stats.turn_relays, Some(5));
        assert_eq!(stats.shadowsocks_connections, Some(2));
        assert_eq!(stats.sent_messages, Some(40));
        assert_eq!(stats.received_messages, Some(55));
        assert_eq!(stats.outbound_messages, Some(18));
        assert_eq!(stats.uptime.as_deref(), Some("2h 15m 3s"));
        assert_eq!(stats.disk_percent_used, Some(42.5));
        assert_eq!(stats.registration_tokens, Some(4));
        assert_eq!(stats.email_server_connection_ips, Some(9));
        assert_eq!(admin.admin_web_enabled.as_deref(), Some("enabled"));
        assert_eq!(admin.admin_token.as_deref(), Some("secret-token"));
    }

    #[test]
    fn parse_madmail_overview_response_extracts_dashboard_metrics() {
        let raw = r#"{
            "status": 200,
            "resource": "/admin/status",
            "body": {
                "version": "0.2.1",
                "users": { "registered": 12 },
                "imap": { "connections": 3, "unique_ips": 2 },
                "sent_messages": 40,
                "received_messages": 55,
                "outbound_messages": 18,
                "uptime": { "duration": "2h 15m 3s" }
            },
            "error": null
        }"#;

        let stats = parse_madmail_overview_response(raw).expect("status should parse");
        assert_eq!(stats.version.as_deref(), Some("0.2.1"));
        assert_eq!(stats.registered_users, Some(12));
    }

    #[test]
    fn resolve_admin_api_url_prefers_domain() {
        let summary = DeploymentJobSummary {
            app: "madmail".into(),
            server_id: "srv_1".into(),
            server_label: "madmail".into(),
            ipv4: Some("1.2.3.4".into()),
            app_domain: Some("mail.example.org".into()),
            dns_record_created: true,
        };
        assert_eq!(
            resolve_admin_api_url(&summary).as_deref(),
            Some("https://mail.example.org/api/admin")
        );
    }

    #[test]
    fn parse_madmail_overview_response_surfaces_admin_errors() {
        let raw = r#"{"status": 401, "error": "unauthorized"}"#;
        let err = parse_madmail_overview_response(raw).expect_err("401 should fail");
        assert!(err.contains("401") || err.contains("unauthorized"));
    }

    #[test]
    fn format_ssh_error_includes_connection_target() {
        let message =
            format_ssh_error("203.0.113.10", 22, "root", "connection refused".to_string());
        assert!(message.contains("root@203.0.113.10:22"));
        assert!(message.contains("connection refused"));
    }
}
