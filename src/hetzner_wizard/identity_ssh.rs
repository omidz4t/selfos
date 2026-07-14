use std::path::PathBuf;

use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};
use crate::me_person::default_me_public_ssh_key;

use super::client::{HetznerClient, HetznerSshKey};

const DEFAULT_SSH_KEY_LABEL: &str = "id_ed25519";

pub fn default_ssh_key_label() -> String {
    std::env::var("SELFOS_DEFAULT_SSH_KEY_LABEL")
        .ok()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .unwrap_or_else(|| DEFAULT_SSH_KEY_LABEL.to_string())
}

fn expand_home_path(path: &str) -> PathBuf {
    if let Some(rest) = path.strip_prefix("~/") {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join(rest);
        }
    }
    PathBuf::from(path)
}

fn ssh_dir() -> PathBuf {
    expand_home_path("~/.ssh")
}

pub fn read_local_public_key() -> Option<String> {
    let label = default_ssh_key_label();
    let key_path = ssh_dir().join(format!("{label}.pub"));
    let content = std::fs::read_to_string(&key_path).ok()?;
    let trimmed = content.trim();
    if trimmed.is_empty() {
        return None;
    }
    Some(trimmed.to_string())
}

pub fn normalize_ssh_pubkey(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

pub fn default_hetzner_ssh_key_ids(keys: &[HetznerSshKey], local_pubkey: Option<&str>) -> Vec<i64> {
    let label = default_ssh_key_label();

    let by_label: Vec<i64> = keys
        .iter()
        .filter(|key| key.name == label)
        .map(|key| key.id)
        .collect();
    if !by_label.is_empty() {
        return by_label;
    }

    let Some(local_pubkey) = local_pubkey.map(normalize_ssh_pubkey) else {
        return Vec::new();
    };

    keys.iter()
        .filter(|key| normalize_ssh_pubkey(&key.public_key) == local_pubkey)
        .map(|key| key.id)
        .collect()
}

pub async fn resolve_identity_public_key(pool: &SqlitePool) -> Option<String> {
    if let Some(local) = read_local_public_key() {
        return Some(local);
    }

    default_me_public_ssh_key(pool).await.ok().flatten()
}

pub async fn ensure_identity_ssh_key_on_account(
    pool: &SqlitePool,
    client: &HetznerClient,
) -> AppResult<Vec<HetznerSshKey>> {
    let label = default_ssh_key_label();
    let mut keys = client.list_ssh_keys().await?;

    if keys.iter().any(|key| key.name == label) {
        return Ok(keys);
    }

    let Some(pubkey) = resolve_identity_public_key(pool).await else {
        tracing::warn!(
            label = %label,
            "no local or managed SSH public key found; skipping Hetzner SSH key upload"
        );
        return Ok(keys);
    };

    let normalized = normalize_ssh_pubkey(&pubkey);
    if keys
        .iter()
        .any(|key| normalize_ssh_pubkey(&key.public_key) == normalized)
    {
        return Ok(keys);
    }

    let created =
        client
            .create_ssh_key(label.clone(), pubkey)
            .await
            .map_err(|error| match error {
                AppError::BadRequest(message)
                    if message.to_lowercase().contains("already exists") =>
                {
                    AppError::BadRequest(format!(
                        "Hetzner account already has an SSH key matching {label}"
                    ))
                }
                other => other,
            })?;
    keys.push(created);
    keys.sort_by(|left, right| left.name.cmp(&right.name));
    Ok(keys)
}
