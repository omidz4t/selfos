use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::SqlitePool;

use crate::background_jobs::get_job;
use crate::error::{AppError, AppResult};
use crate::ssh::exec::{ssh_exec_with_timeout, ssh_upload_bytes_with_timeout};
use crate::ssh::SshConnectConfig;

use super::jobs::DeploymentJobSummary;
use super::releases::resolve_bedrud_download_url;
use super::runner::{build_ssh_config, load_server};
use super::scripts::shell_single_quote;
use super::verify::normalize_arch;

const BEDRUD_SSH_TIMEOUT_SECS: u64 = 60;
const BEDRUD_UPLOAD_TIMEOUT_SECS: u64 = 900;
const BEDRUD_DOWNLOAD_TIMEOUT_SECS: u64 = 300;
const BEDRUD_MAX_UPLOAD_BYTES: usize = 400 * 1024 * 1024; // 400 MiB

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BedrudUser {
    pub email: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    #[serde(default)]
    pub is_admin: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrudUsersResponse {
    pub users: Vec<BedrudUser>,
    pub total: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrudPromoteResponse {
    pub email: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrudReplaceBinaryResponse {
    pub remote_path: String,
    pub bytes_uploaded: usize,
    pub filename: String,
    pub version: Option<String>,
    pub message: String,
}

#[derive(Debug, Deserialize)]
pub struct BedrudUpdateReleaseRequest {
    /// GitHub release tag (e.g. `nightly-20260711`). Empty → newest server build.
    #[serde(default)]
    pub version: Option<String>,
    #[serde(flatten)]
    pub credentials: BedrudSshCredentials,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrudUpdateReleaseResponse {
    pub release_tag: String,
    pub arch: String,
    pub download_url: String,
    pub remote_path: String,
    pub bytes_uploaded: usize,
    pub version: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct BedrudConfigResponse {
    pub path: String,
    pub content: String,
}

#[derive(Debug, Deserialize)]
pub struct BedrudConfigSaveRequest {
    pub content: String,
    #[serde(default = "default_true")]
    pub restart: bool,
    #[serde(flatten)]
    pub credentials: BedrudSshCredentials,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Deserialize, Default)]
pub struct BedrudSshCredentials {
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct BedrudPromoteRequest {
    pub email: String,
    #[serde(flatten)]
    pub credentials: BedrudSshCredentials,
}

fn deployment_summary_from_job(summary: Option<Value>) -> Result<DeploymentJobSummary, String> {
    let value = summary.ok_or_else(|| "deployment summary is missing".to_string())?;
    serde_json::from_value(value).map_err(|err| format!("invalid deployment summary: {err}"))
}

fn format_ssh_error(host: &str, port: u16, username: &str, err: String) -> String {
    format!("SSH to {username}@{host}:{port} failed: {err}")
}

struct ResolvedSshCredentials {
    username: Option<String>,
    password: Option<String>,
    private_key: Option<String>,
}

fn require_ssh_credentials(
    credentials: &BedrudSshCredentials,
) -> Result<ResolvedSshCredentials, String> {
    let username = credentials
        .username
        .as_ref()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let password = credentials
        .password
        .as_ref()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let private_key = credentials
        .private_key
        .as_ref()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());

    if password.is_none() && private_key.is_none() {
        return Err("password or private_key is required for SSH access".to_string());
    }

    Ok(ResolvedSshCredentials {
        username,
        password,
        private_key,
    })
}

async fn load_bedrud_deployment(
    pool: &SqlitePool,
    job_id: &str,
) -> Result<DeploymentJobSummary, String> {
    let job = get_job(pool, job_id)
        .await?
        .ok_or_else(|| format!("deployment job {job_id} not found"))?;

    if job.job_type != "deployment" {
        return Err("job is not a deployment".to_string());
    }
    if job.status != crate::background_jobs::BackgroundJobStatus::Completed {
        return Err("deployment must be completed before managing Bedrud".to_string());
    }

    let summary = deployment_summary_from_job(job.summary)?;
    if !summary.app.trim().eq_ignore_ascii_case("bedrud") {
        return Err("deployment app is not bedrud".to_string());
    }
    Ok(summary)
}

fn build_ssh(
    server: &super::runner::ServerSshRow,
    username: Option<String>,
    password: Option<String>,
    private_key: Option<String>,
) -> SshConnectConfig {
    let mut ssh_config = build_ssh_config(server, password.as_deref().unwrap_or(""));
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
    ssh_config
}

fn bedrud_bin_prelude() -> &'static str {
    r#"set -euo pipefail
BEDRUD_BIN=""
if command -v bedrud >/dev/null 2>&1; then
  BEDRUD_BIN="$(command -v bedrud)"
elif [ -x /usr/local/bin/bedrud ]; then
  BEDRUD_BIN=/usr/local/bin/bedrud
fi
if [ -z "${BEDRUD_BIN}" ]; then
  echo "SELFOS_BEDRUD_ERROR=bedrud binary not found on server" >&2
  exit 1
fi
"#
}

fn list_users_command() -> String {
    format!(
        r#"{prelude}
# Prefer JSON; fall back to plain text if --json is unsupported on older builds.
if ! OUT="$("${{BEDRUD_BIN}}" user list --json --page-size 100 2>/tmp/selfos-bedrud-err)"; then
  if OUT="$("${{BEDRUD_BIN}}" --json user list --page-size 100 2>/tmp/selfos-bedrud-err)"; then
    :
  else
    cat /tmp/selfos-bedrud-err >&2 || true
    exit 1
  fi
fi
printf '%s\n' "$OUT"
"#,
        prelude = bedrud_bin_prelude()
    )
}

fn promote_command(email: &str) -> String {
    let email_q = shell_single_quote(email);
    format!(
        r#"{prelude}
"${{BEDRUD_BIN}}" user promote --email {email_q}
"#,
        prelude = bedrud_bin_prelude(),
        email_q = email_q,
    )
}

fn string_field(value: &Value, keys: &[&str]) -> Option<String> {
    for key in keys {
        if let Some(raw) = value.get(*key) {
            if let Some(s) = raw.as_str().map(str::trim).filter(|s| !s.is_empty()) {
                return Some(s.to_string());
            }
            if let Some(n) = raw.as_i64() {
                return Some(n.to_string());
            }
            if let Some(n) = raw.as_u64() {
                return Some(n.to_string());
            }
        }
    }
    None
}

fn bool_field(value: &Value, keys: &[&str]) -> bool {
    for key in keys {
        if let Some(raw) = value.get(*key) {
            if let Some(b) = raw.as_bool() {
                return b;
            }
            if let Some(s) = raw.as_str() {
                let lower = s.trim().to_ascii_lowercase();
                if matches!(lower.as_str(), "true" | "1" | "yes" | "admin" | "superadmin") {
                    return true;
                }
            }
        }
    }
    false
}

fn accesses_include_admin(value: &Value) -> bool {
    let Some(accesses) = value.get("accesses").or_else(|| value.get("roles")) else {
        return false;
    };
    match accesses {
        Value::Array(items) => items.iter().any(|item| {
            item.as_str()
                .map(|s| {
                    let lower = s.trim().to_ascii_lowercase();
                    lower == "admin" || lower == "superadmin" || lower.contains("admin")
                })
                .unwrap_or(false)
        }),
        Value::String(s) => {
            let lower = s.to_ascii_lowercase();
            lower.contains("admin")
        }
        _ => false,
    }
}

fn parse_user_object(value: &Value) -> Option<BedrudUser> {
    let email = string_field(value, &["email", "Email", "userEmail", "user_email"])?;
    let name = string_field(
        value,
        &["name", "displayName", "display_name", "fullName", "full_name"],
    );
    let id = string_field(value, &["id", "userId", "user_id"]);
    let is_admin = bool_field(
        value,
        &[
            "isAdmin",
            "is_admin",
            "isSuperAdmin",
            "is_super_admin",
            "superadmin",
            "admin",
        ],
    ) || accesses_include_admin(value);

    Some(BedrudUser {
        email,
        name,
        is_admin,
        id,
    })
}

fn extract_user_array(root: &Value) -> Option<&Vec<Value>> {
    match root {
        Value::Array(items) => Some(items),
        Value::Object(map) => {
            for key in ["users", "items", "data", "results", "rows"] {
                if let Some(Value::Array(items)) = map.get(key) {
                    return Some(items);
                }
            }
            // Nested data.users
            if let Some(Value::Object(data)) = map.get("data") {
                for key in ["users", "items", "results"] {
                    if let Some(Value::Array(items)) = data.get(key) {
                        return Some(items);
                    }
                }
            }
            None
        }
        _ => None,
    }
}

/// Parse `bedrud user list --json` output (flexible shapes).
pub fn parse_bedrud_users_json(raw: &str) -> Result<Vec<BedrudUser>, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    if let Some(err) = trimmed
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_ERROR="))
    {
        return Err(err.to_string());
    }

    // Prefer the last JSON object/array in the stream (in case of banners).
    let json_slice = if let Some(start) = trimmed.find(['{', '[']) {
        &trimmed[start..]
    } else {
        trimmed
    };

    let root: Value = serde_json::from_str(json_slice).map_err(|err| {
        format!("invalid bedrud user list JSON: {err}; raw tail: {}", tail(trimmed, 280))
    })?;

    let items = extract_user_array(&root).ok_or_else(|| {
        format!(
            "bedrud user list JSON missing users array; raw tail: {}",
            tail(trimmed, 280)
        )
    })?;

    let mut users = Vec::new();
    for item in items {
        if let Some(user) = parse_user_object(item) {
            users.push(user);
        }
    }
    Ok(users)
}

fn tail(value: &str, max: usize) -> String {
    let trimmed = value.trim();
    if trimmed.chars().count() <= max {
        return trimmed.to_string();
    }
    trimmed
        .chars()
        .rev()
        .take(max)
        .collect::<String>()
        .chars()
        .rev()
        .collect()
}

fn parse_promote_output(raw: &str, email: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if let Some(err) = trimmed
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_ERROR="))
    {
        return Err(err.to_string());
    }
    let lower = trimmed.to_ascii_lowercase();
    if lower.contains("error") && !lower.contains("promot") {
        // Keep soft: CLI may print success without "promoted"
        if lower.contains("failed") || lower.contains("not found") || lower.contains("no such") {
            return Err(if trimmed.is_empty() {
                format!("failed to promote {email}")
            } else {
                trimmed.to_string()
            });
        }
    }
    if trimmed.is_empty() {
        Ok(format!("Promoted {email} to admin"))
    } else {
        Ok(trimmed.lines().next().unwrap_or(trimmed).to_string())
    }
}

pub async fn list_bedrud_users(
    pool: &SqlitePool,
    job_id: &str,
    credentials: BedrudSshCredentials,
) -> AppResult<BedrudUsersResponse> {
    let creds = require_ssh_credentials(&credentials).map_err(AppError::BadRequest)?;
    let summary = load_bedrud_deployment(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;
    let server = load_server(pool, &summary.server_id)
        .await
        .map_err(AppError::BadRequest)?;
    let ssh_config = build_ssh(
        &server,
        creds.username,
        creds.password,
        creds.private_key,
    );
    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    let raw = ssh_exec_with_timeout(&ssh_config, &list_users_command(), BEDRUD_SSH_TIMEOUT_SECS)
        .await
        .map_err(|err| {
            AppError::BadRequest(format_ssh_error(
                &ssh_target.0,
                ssh_target.1,
                &ssh_target.2,
                err,
            ))
        })?;

    let users = parse_bedrud_users_json(raw.trim()).map_err(AppError::BadRequest)?;
    let total = users.len();
    Ok(BedrudUsersResponse { users, total })
}

pub async fn promote_bedrud_user(
    pool: &SqlitePool,
    job_id: &str,
    email: &str,
    credentials: BedrudSshCredentials,
) -> AppResult<BedrudPromoteResponse> {
    let email = email.trim();
    if email.is_empty() || !email.contains('@') {
        return Err(AppError::BadRequest(
            "a valid email is required to promote a Bedrud user".to_string(),
        ));
    }

    let creds = require_ssh_credentials(&credentials).map_err(AppError::BadRequest)?;
    let summary = load_bedrud_deployment(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;
    let server = load_server(pool, &summary.server_id)
        .await
        .map_err(AppError::BadRequest)?;
    let ssh_config = build_ssh(
        &server,
        creds.username,
        creds.password,
        creds.private_key,
    );
    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    let raw = ssh_exec_with_timeout(
        &ssh_config,
        &promote_command(email),
        BEDRUD_SSH_TIMEOUT_SECS,
    )
    .await
    .map_err(|err| {
        AppError::BadRequest(format_ssh_error(
            &ssh_target.0,
            ssh_target.1,
            &ssh_target.2,
            err,
        ))
    })?;

    let message = parse_promote_output(raw.trim(), email).map_err(AppError::BadRequest)?;
    Ok(BedrudPromoteResponse {
        email: email.to_string(),
        message,
    })
}

fn is_archive_filename(filename: &str) -> bool {
    let lower = filename.to_ascii_lowercase();
    lower.ends_with(".tar.xz")
        || lower.ends_with(".txz")
        || lower.ends_with(".tar.gz")
        || lower.ends_with(".tgz")
        || lower.ends_with(".tar")
}

fn replace_binary_install_script(upload_path: &str, is_archive: bool) -> String {
    let upload_q = shell_single_quote(upload_path);
    let extract = if is_archive {
        r#"
WORK="$(mktemp -d /tmp/selfos-bedrud-extract.XXXXXX)"
cleanup() { rm -rf "$WORK"; }
trap cleanup EXIT
case "$UPLOAD" in
  *.tar.xz|*.txz) tar -xJf "$UPLOAD" -C "$WORK" ;;
  *.tar.gz|*.tgz) tar -xzf "$UPLOAD" -C "$WORK" ;;
  *.tar) tar -xf "$UPLOAD" -C "$WORK" ;;
  *) echo "SELFOS_BEDRUD_ERROR=unsupported archive type" >&2; exit 1 ;;
esac
BIN_CANDIDATE="$(find "$WORK" -type f \( -name bedrud -o -name 'bedrud_linux_*' \) ! -name '*.tar*' ! -name '*.deb' ! -name '*.AppImage' | head -1 || true)"
if [ -z "$BIN_CANDIDATE" ]; then
  # Prefer a non-desktop executable named bedrud anywhere in the archive
  BIN_CANDIDATE="$(find "$WORK" -type f -perm -u+x | while read -r f; do
    base="$(basename "$f")"
    case "$base" in
      bedrud|bedrud_linux_amd64|bedrud_linux_arm64) echo "$f"; break ;;
    esac
  done || true)"
fi
if [ -z "$BIN_CANDIDATE" ]; then
  echo "SELFOS_BEDRUD_ERROR=no bedrud binary found inside archive" >&2
  exit 1
fi
SRC="$BIN_CANDIDATE"
"#
    } else {
        r#"
SRC="$UPLOAD"
"#
    };

    format!(
        r#"set -euo pipefail
UPLOAD={upload_q}
if [ ! -f "$UPLOAD" ]; then
  echo "SELFOS_BEDRUD_ERROR=upload missing at $UPLOAD" >&2
  exit 1
fi
{extract}
TARGET="/usr/local/bin/bedrud"
if command -v bedrud >/dev/null 2>&1; then
  CURRENT="$(command -v bedrud)"
  case "$CURRENT" in
    /*) TARGET="$CURRENT" ;;
  esac
fi
chmod +x "$SRC" || true
# Brief stop so the binary is not busy; keep LiveKit up if possible.
systemctl stop bedrud 2>/dev/null || true
install -m 755 "$SRC" "$TARGET"
# Allow binding privileged ports when needed (TLS 443).
if command -v setcap >/dev/null 2>&1; then
  setcap cap_net_bind_service=+ep "$TARGET" 2>/dev/null || true
fi
systemctl daemon-reload 2>/dev/null || true
systemctl start bedrud 2>/dev/null || true
# LiveKit may already be running; ensure bedrud is active.
systemctl is-active --quiet bedrud 2>/dev/null || systemctl restart bedrud 2>/dev/null || true
VERSION="$("$TARGET" --version 2>/dev/null | head -1 || true)"
echo "SELFOS_BEDRUD_VERSION=${{VERSION}}"
echo "SELFOS_BEDRUD_TARGET=${{TARGET}}"
rm -f "$UPLOAD" 2>/dev/null || true
"#,
        upload_q = upload_q,
        extract = extract,
    )
}

pub async fn replace_bedrud_binary(
    pool: &SqlitePool,
    job_id: &str,
    filename: &str,
    bytes: Vec<u8>,
    credentials: BedrudSshCredentials,
) -> AppResult<BedrudReplaceBinaryResponse> {
    if bytes.is_empty() {
        return Err(AppError::BadRequest("uploaded file is empty".to_string()));
    }
    if bytes.len() > BEDRUD_MAX_UPLOAD_BYTES {
        return Err(AppError::BadRequest(format!(
            "upload too large ({} bytes); max is {} bytes",
            bytes.len(),
            BEDRUD_MAX_UPLOAD_BYTES
        )));
    }

    let filename = filename.trim();
    let filename = if filename.is_empty() {
        "bedrud"
    } else {
        filename
    };

    let creds = require_ssh_credentials(&credentials).map_err(AppError::BadRequest)?;
    let summary = load_bedrud_deployment(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;
    let server = load_server(pool, &summary.server_id)
        .await
        .map_err(AppError::BadRequest)?;
    let ssh_config = build_ssh(
        &server,
        creds.username,
        creds.password,
        creds.private_key,
    );
    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    let remote_upload = format!(
        "/tmp/selfos-bedrud-upload-{}-{}",
        std::process::id(),
        filename
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '_'
            })
            .collect::<String>()
    );

    let bytes_uploaded = bytes.len();
    ssh_upload_bytes_with_timeout(
        &ssh_config,
        &remote_upload,
        bytes,
        BEDRUD_UPLOAD_TIMEOUT_SECS,
    )
    .await
    .map_err(|err| {
        AppError::BadRequest(format_ssh_error(
            &ssh_target.0,
            ssh_target.1,
            &ssh_target.2,
            err,
        ))
    })?;

    let is_archive = is_archive_filename(filename);
    let install_script = replace_binary_install_script(&remote_upload, is_archive);
    let raw = ssh_exec_with_timeout(
        &ssh_config,
        &install_script,
        BEDRUD_SSH_TIMEOUT_SECS,
    )
    .await
    .map_err(|err| {
        AppError::BadRequest(format_ssh_error(
            &ssh_target.0,
            ssh_target.1,
            &ssh_target.2,
            err,
        ))
    })?;

    if let Some(err) = raw
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_ERROR="))
    {
        return Err(AppError::BadRequest(err.to_string()));
    }

    let version = raw
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_VERSION="))
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string);
    let remote_path = raw
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_TARGET="))
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or("/usr/local/bin/bedrud")
        .to_string();

    let message = match version.as_deref() {
        Some(v) => format!("Replaced Bedrud binary at {remote_path} ({v})"),
        None => format!("Replaced Bedrud binary at {remote_path}"),
    };

    Ok(BedrudReplaceBinaryResponse {
        remote_path,
        bytes_uploaded,
        filename: filename.to_string(),
        version,
        message,
    })
}

/// Download a Bedrud GitHub release tarball and install it on the deployment host.
///
/// Detects server arch over SSH, resolves `bedrud_linux_{arch}.tar.xz` for the
/// given release tag (or newest when omitted), downloads on SelfOS, SCPs, then
/// replaces `/usr/local/bin/bedrud` and restarts the service.
pub async fn update_bedrud_from_release(
    pool: &SqlitePool,
    job_id: &str,
    version: Option<&str>,
    credentials: BedrudSshCredentials,
) -> AppResult<BedrudUpdateReleaseResponse> {
    let release_tag = version.map(str::trim).filter(|value| !value.is_empty());

    let creds = require_ssh_credentials(&credentials).map_err(AppError::BadRequest)?;
    let summary = load_bedrud_deployment(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;
    let server = load_server(pool, &summary.server_id)
        .await
        .map_err(AppError::BadRequest)?;
    let ssh_config = build_ssh(
        &server,
        creds.username,
        creds.password,
        creds.private_key,
    );
    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    let uname_raw = ssh_exec_with_timeout(&ssh_config, "uname -m", 30)
        .await
        .map_err(|err| {
            AppError::BadRequest(format_ssh_error(
                &ssh_target.0,
                ssh_target.1,
                &ssh_target.2,
                err,
            ))
        })?;
    let arch = normalize_arch(&uname_raw).ok_or_else(|| {
        let trimmed = uname_raw.trim();
        AppError::BadRequest(if trimmed.is_empty() {
            "Could not detect server architecture: uname -m returned no output".to_string()
        } else {
            format!(
                "Unsupported server architecture: {trimmed} (expected x86_64/amd64 or aarch64/arm64)"
            )
        })
    })?;

    let download_url = resolve_bedrud_download_url(arch, release_tag)
        .await
        .map_err(AppError::BadRequest)?;

    // Prefer the tag from the download URL path when newest was selected.
    let resolved_tag = release_tag
        .map(str::to_string)
        .or_else(|| extract_release_tag_from_url(&download_url))
        .unwrap_or_else(|| "latest".to_string());

    let filename = format!("bedrud_linux_{arch}.tar.xz");
    let bytes = download_release_bytes(&download_url).await?;

    let installed = replace_bedrud_binary(
        pool,
        job_id,
        &filename,
        bytes,
        credentials,
    )
    .await?;

    let message = match installed.version.as_deref() {
        Some(v) => format!(
            "Updated Bedrud to release {resolved_tag} at {} ({v})",
            installed.remote_path
        ),
        None => format!(
            "Updated Bedrud to release {resolved_tag} at {}",
            installed.remote_path
        ),
    };

    Ok(BedrudUpdateReleaseResponse {
        release_tag: resolved_tag,
        arch: arch.to_string(),
        download_url,
        remote_path: installed.remote_path,
        bytes_uploaded: installed.bytes_uploaded,
        version: installed.version,
        message,
    })
}

fn extract_release_tag_from_url(url: &str) -> Option<String> {
    // https://github.com/.../releases/download/<tag>/bedrud_linux_amd64.tar.xz
    let marker = "/releases/download/";
    let idx = url.find(marker)?;
    let rest = &url[idx + marker.len()..];
    let tag = rest.split('/').next()?.trim();
    if tag.is_empty() {
        None
    } else {
        Some(tag.to_string())
    }
}

async fn download_release_bytes(url: &str) -> AppResult<Vec<u8>> {
    let client = reqwest::Client::builder()
        .user_agent("selfos-deployment")
        .timeout(std::time::Duration::from_secs(BEDRUD_DOWNLOAD_TIMEOUT_SECS))
        .redirect(reqwest::redirect::Policy::limited(10))
        .build()
        .map_err(|err| AppError::BadRequest(format!("HTTP client error: {err}")))?;

    let response = client
        .get(url)
        .send()
        .await
        .map_err(|err| AppError::BadRequest(format!("Failed to download Bedrud release: {err}")))?
        .error_for_status()
        .map_err(|err| {
            AppError::BadRequest(format!("Bedrud release download returned error: {err}"))
        })?;

    let bytes = response
        .bytes()
        .await
        .map_err(|err| AppError::BadRequest(format!("Failed to read Bedrud release body: {err}")))?
        .to_vec();

    if bytes.is_empty() {
        return Err(AppError::BadRequest(
            "Downloaded Bedrud release is empty".to_string(),
        ));
    }
    if bytes.len() > BEDRUD_MAX_UPLOAD_BYTES {
        return Err(AppError::BadRequest(format!(
            "Downloaded release too large ({} bytes); max is {} bytes",
            bytes.len(),
            BEDRUD_MAX_UPLOAD_BYTES
        )));
    }

    Ok(bytes)
}

const DEFAULT_BEDRUD_CONFIG_PATH: &str = "/etc/bedrud/config.yaml";

fn load_config_command() -> String {
    format!(
        r#"set -euo pipefail
CONFIG_PATH="{default_path}"
BEDRUD_BIN=""
if command -v bedrud >/dev/null 2>&1; then
  BEDRUD_BIN="$(command -v bedrud)"
elif [ -x /usr/local/bin/bedrud ]; then
  BEDRUD_BIN=/usr/local/bin/bedrud
fi
if [ -n "$BEDRUD_BIN" ]; then
  if PATH_OUT="$("$BEDRUD_BIN" config path 2>/dev/null)"; then
    PATH_LINE="$(printf '%s\n' "$PATH_OUT" | sed -n '/^\//p' | tail -1)"
    if [ -n "$PATH_LINE" ]; then
      CONFIG_PATH="$PATH_LINE"
    fi
  fi
fi
if [ ! -f "$CONFIG_PATH" ]; then
  echo "SELFOS_BEDRUD_ERROR=config file not found at $CONFIG_PATH" >&2
  exit 1
fi
echo "SELFOS_CONFIG_PATH=$CONFIG_PATH"
echo "SELFOS_CONFIG_BEGIN"
cat "$CONFIG_PATH"
echo
echo "SELFOS_CONFIG_END"
"#,
        default_path = DEFAULT_BEDRUD_CONFIG_PATH,
    )
}

fn parse_config_load_output(raw: &str) -> Result<BedrudConfigResponse, String> {
    let trimmed = raw.trim();
    if let Some(err) = trimmed
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_ERROR="))
    {
        return Err(err.to_string());
    }

    let path = trimmed
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_CONFIG_PATH="))
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .unwrap_or(DEFAULT_BEDRUD_CONFIG_PATH)
        .to_string();

    let begin = trimmed
        .find("SELFOS_CONFIG_BEGIN\n")
        .or_else(|| trimmed.find("SELFOS_CONFIG_BEGIN\r\n"))
        .ok_or_else(|| "config load output missing SELFOS_CONFIG_BEGIN".to_string())?;
    let after_begin = trimmed[begin..]
        .strip_prefix("SELFOS_CONFIG_BEGIN\n")
        .or_else(|| trimmed[begin..].strip_prefix("SELFOS_CONFIG_BEGIN\r\n"))
        .unwrap_or("");
    let end = after_begin
        .find("\nSELFOS_CONFIG_END")
        .or_else(|| after_begin.find("SELFOS_CONFIG_END"))
        .ok_or_else(|| "config load output missing SELFOS_CONFIG_END".to_string())?;
    let content = after_begin[..end].to_string();

    Ok(BedrudConfigResponse { path, content })
}

fn save_config_restart_command(restart: bool) -> String {
    let restart_block = if restart {
        r#"
systemctl daemon-reload 2>/dev/null || true
systemctl restart bedrud 2>/dev/null || true
if ! systemctl is-active --quiet bedrud 2>/dev/null; then
  systemctl start bedrud 2>/dev/null || true
fi
if systemctl is-active --quiet bedrud 2>/dev/null; then
  echo "SELFOS_BEDRUD_RESTARTED=1"
else
  echo "SELFOS_BEDRUD_RESTARTED=0"
fi
"#
    } else {
        r#"
echo "SELFOS_BEDRUD_RESTARTED=0"
"#
    };

    format!(
        r#"set -euo pipefail
BEDRUD_BIN=""
if command -v bedrud >/dev/null 2>&1; then
  BEDRUD_BIN="$(command -v bedrud)"
elif [ -x /usr/local/bin/bedrud ]; then
  BEDRUD_BIN=/usr/local/bin/bedrud
fi
# Optional validate when CLI supports it.
if [ -n "$BEDRUD_BIN" ] && "$BEDRUD_BIN" config validate >/tmp/selfos-bedrud-validate.out 2>&1; then
  echo "SELFOS_BEDRUD_VALIDATED=1"
else
  echo "SELFOS_BEDRUD_VALIDATED=0"
fi
{restart_block}
VERSION=""
if [ -n "$BEDRUD_BIN" ]; then
  VERSION="$("$BEDRUD_BIN" --version 2>/dev/null | head -1 || true)"
fi
echo "SELFOS_BEDRUD_VERSION=${{VERSION}}"
"#,
        restart_block = restart_block,
    )
}

pub async fn load_bedrud_config(
    pool: &SqlitePool,
    job_id: &str,
    credentials: BedrudSshCredentials,
) -> AppResult<BedrudConfigResponse> {
    let creds = require_ssh_credentials(&credentials).map_err(AppError::BadRequest)?;
    let summary = load_bedrud_deployment(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;
    let server = load_server(pool, &summary.server_id)
        .await
        .map_err(AppError::BadRequest)?;
    let ssh_config = build_ssh(
        &server,
        creds.username,
        creds.password,
        creds.private_key,
    );
    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    let raw = ssh_exec_with_timeout(&ssh_config, &load_config_command(), BEDRUD_SSH_TIMEOUT_SECS)
        .await
        .map_err(|err| {
            AppError::BadRequest(format_ssh_error(
                &ssh_target.0,
                ssh_target.1,
                &ssh_target.2,
                err,
            ))
        })?;

    parse_config_load_output(raw.trim()).map_err(AppError::BadRequest)
}

pub async fn save_bedrud_config(
    pool: &SqlitePool,
    job_id: &str,
    content: &str,
    restart: bool,
    credentials: BedrudSshCredentials,
) -> AppResult<BedrudConfigResponse> {
    if content.len() > 2 * 1024 * 1024 {
        return Err(AppError::BadRequest(
            "config content too large (max 2 MiB)".to_string(),
        ));
    }

    let creds = require_ssh_credentials(&credentials).map_err(AppError::BadRequest)?;
    let summary = load_bedrud_deployment(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;
    let server = load_server(pool, &summary.server_id)
        .await
        .map_err(AppError::BadRequest)?;
    let ssh_config = build_ssh(
        &server,
        creds.username,
        creds.password,
        creds.private_key,
    );
    let ssh_target = (
        ssh_config.host.clone(),
        ssh_config.port,
        ssh_config.username.clone(),
    );

    // Resolve path first (same logic as load), defaulting if path command fails.
    let path_raw =
        ssh_exec_with_timeout(&ssh_config, &load_config_command(), BEDRUD_SSH_TIMEOUT_SECS)
            .await
            .map_err(|err| {
                AppError::BadRequest(format_ssh_error(
                    &ssh_target.0,
                    ssh_target.1,
                    &ssh_target.2,
                    err,
                ))
            })?;
    let loaded = parse_config_load_output(path_raw.trim()).map_err(AppError::BadRequest)?;
    let path = loaded.path;

    let bytes = content.as_bytes().to_vec();
    ssh_upload_bytes_with_timeout(
        &ssh_config,
        &path,
        bytes,
        BEDRUD_UPLOAD_TIMEOUT_SECS,
    )
    .await
    .map_err(|err| {
        AppError::BadRequest(format_ssh_error(
            &ssh_target.0,
            ssh_target.1,
            &ssh_target.2,
            format!("failed to write config: {err}"),
        ))
    })?;

    let raw = ssh_exec_with_timeout(
        &ssh_config,
        &save_config_restart_command(restart),
        BEDRUD_SSH_TIMEOUT_SECS,
    )
    .await
    .map_err(|err| {
        AppError::BadRequest(format_ssh_error(
            &ssh_target.0,
            ssh_target.1,
            &ssh_target.2,
            err,
        ))
    })?;

    if let Some(err) = raw
        .lines()
        .find_map(|line| line.strip_prefix("SELFOS_BEDRUD_ERROR="))
    {
        return Err(AppError::BadRequest(err.to_string()));
    }

    // Re-read after save so the client sees what's on disk.
    let reloaded =
        ssh_exec_with_timeout(&ssh_config, &load_config_command(), BEDRUD_SSH_TIMEOUT_SECS)
            .await
            .map_err(|err| {
                AppError::BadRequest(format_ssh_error(
                    &ssh_target.0,
                    ssh_target.1,
                    &ssh_target.2,
                    err,
                ))
            })?;
    let mut response = parse_config_load_output(reloaded.trim()).map_err(AppError::BadRequest)?;

    // Prefer the path we wrote if reload path differs slightly.
    if response.path.trim().is_empty() {
        response.path = path;
    }

    let _ = raw; // restart markers already applied on server
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_users_array_root() {
        let raw = r#"[
          {"email":"a@example.com","name":"A","isAdmin":true},
          {"email":"b@example.com","displayName":"B","isAdmin":false}
        ]"#;
        let users = parse_bedrud_users_json(raw).unwrap();
        assert_eq!(users.len(), 2);
        assert!(users[0].is_admin);
        assert_eq!(users[0].email, "a@example.com");
        assert_eq!(users[1].name.as_deref(), Some("B"));
        assert!(!users[1].is_admin);
    }

    #[test]
    fn parses_users_object_wrapper() {
        let raw = json!({
            "users": [
                {"email":"admin@ex.com","accesses":["superadmin"]},
                {"email":"user@ex.com","accesses":["user"]}
            ],
            "total": 2
        })
        .to_string();
        let users = parse_bedrud_users_json(&raw).unwrap();
        assert_eq!(users.len(), 2);
        assert!(users[0].is_admin);
        assert!(!users[1].is_admin);
    }

    #[test]
    fn extract_release_tag_from_github_download_url() {
        let url = "https://github.com/themadorg/bedrud/releases/download/nightly-20260711/bedrud_linux_amd64.tar.xz";
        assert_eq!(
            extract_release_tag_from_url(url).as_deref(),
            Some("nightly-20260711")
        );
        assert_eq!(extract_release_tag_from_url("https://example.com/nope"), None);
    }

    #[test]
    fn promote_command_quotes_email() {
        let cmd = promote_command("o'reilly@example.com");
        assert!(cmd.contains("user promote --email"));
        assert!(cmd.contains("'o'\\''reilly@example.com'"));
    }

    #[test]
    fn parses_config_load_markers() {
        let raw = "SELFOS_CONFIG_PATH=/etc/bedrud/config.yaml\nSELFOS_CONFIG_BEGIN\nserver:\n  port: 443\nSELFOS_CONFIG_END\n";
        let cfg = parse_config_load_output(raw).unwrap();
        assert_eq!(cfg.path, "/etc/bedrud/config.yaml");
        assert!(cfg.content.contains("port: 443"));
    }
}
