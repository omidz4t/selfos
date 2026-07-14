use std::path::PathBuf;

use russh::keys::PrivateKey;
use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};
use crate::me_person::{default_me_public_ssh_key, ensure_me_person};

use super::client::{LinodeClient, LinodeSshKey};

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

pub fn default_linode_ssh_key_ids(
    keys: &[LinodeSshKey],
    local_pubkey: Option<&str>,
    me_person_keys: &[ActivePersonKeyRow],
) -> Vec<i64> {
    let managed = managed_key_statuses(me_person_keys, keys);
    let managed_ids: Vec<i64> = managed
        .iter()
        .filter_map(|status| status.linode_key_id)
        .collect();
    if !managed_ids.is_empty() {
        return managed_ids;
    }

    let label = default_ssh_key_label();

    let by_label: Vec<i64> = keys
        .iter()
        .filter(|key| key.label == label)
        .map(|key| key.id)
        .collect();
    if !by_label.is_empty() {
        return by_label;
    }

    let Some(local_pubkey) = local_pubkey.map(normalize_ssh_pubkey) else {
        return Vec::new();
    };

    keys.iter()
        .filter(|key| normalize_ssh_pubkey(&key.ssh_key) == local_pubkey)
        .map(|key| key.id)
        .collect()
}

#[derive(Debug, Clone, sqlx::FromRow, serde::Serialize)]
pub struct ActivePersonKeyRow {
    pub id: String,
    pub person_id: String,
    pub key_name: Option<String>,
    pub key_value: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct LinodeManagedKeyStatus {
    pub person_key_id: String,
    pub person_id: String,
    pub key_name: String,
    pub on_linode: bool,
    pub linode_key_id: Option<i64>,
    pub uploadable: bool,
}

fn normalize_key_label(value: &str) -> String {
    value.trim().to_lowercase()
}

pub fn linode_key_id_for_pubkey(keys: &[LinodeSshKey], public_key: &str) -> Option<i64> {
    let normalized = normalize_ssh_pubkey(public_key);
    keys.iter()
        .find(|key| normalize_ssh_pubkey(&key.ssh_key) == normalized)
        .map(|key| key.id)
}

pub fn linode_key_id_for_label(keys: &[LinodeSshKey], key_name: &str) -> Option<i64> {
    let normalized = normalize_key_label(key_name);
    keys.iter()
        .find(|key| normalize_key_label(&key.label) == normalized)
        .map(|key| key.id)
}

pub fn person_key_has_uploadable_material(row: &ActivePersonKeyRow) -> bool {
    row.key_value
        .as_deref()
        .is_some_and(|value| resolve_ssh_public_key(value).is_some())
}

pub fn resolve_linode_key_id_for_person_key(
    row: &ActivePersonKeyRow,
    linode_keys: &[LinodeSshKey],
) -> Option<i64> {
    if let Some(public_key) = row.key_value.as_deref().and_then(resolve_ssh_public_key) {
        if let Some(id) = linode_key_id_for_pubkey(linode_keys, &public_key) {
            return Some(id);
        }
    }

    row.key_name
        .as_deref()
        .and_then(|name| linode_key_id_for_label(linode_keys, name))
}

pub fn managed_key_statuses(
    person_keys: &[ActivePersonKeyRow],
    linode_keys: &[LinodeSshKey],
) -> Vec<LinodeManagedKeyStatus> {
    let mut statuses = Vec::new();

    for row in person_keys {
        let linode_key_id = resolve_linode_key_id_for_person_key(row, linode_keys);
        let uploadable = person_key_has_uploadable_material(row);
        if !uploadable && linode_key_id.is_none() {
            continue;
        }

        let key_name = row
            .key_name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or("SSH key")
            .to_string();

        statuses.push(LinodeManagedKeyStatus {
            person_key_id: row.id.clone(),
            person_id: row.person_id.clone(),
            key_name,
            on_linode: linode_key_id.is_some(),
            linode_key_id,
            uploadable,
        });
    }

    statuses.sort_by(|left, right| left.key_name.cmp(&right.key_name));
    statuses
}

pub fn resolve_ssh_public_key(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return None;
    }

    if trimmed.starts_with("ssh-") {
        return Some(trimmed.to_string());
    }

    if !(trimmed.contains("PRIVATE KEY") || trimmed.contains("BEGIN OPENSSH")) {
        return None;
    }

    let private = PrivateKey::from_openssh(trimmed).ok()?;
    private.public_key().to_openssh().ok()
}

fn unique_linode_key_label(base: &str, keys: &[LinodeSshKey]) -> String {
    let sanitized = base.trim();
    let sanitized = if sanitized.is_empty() {
        "selfos-key"
    } else {
        sanitized
    };

    if !keys.iter().any(|key| key.label == sanitized) {
        return sanitized.to_string();
    }

    for index in 2..=100 {
        let candidate = format!("{sanitized}-{index}");
        if !keys.iter().any(|key| key.label == candidate) {
            return candidate;
        }
    }

    format!("{sanitized}-extra")
}

fn is_duplicate_linode_key_error(error: &AppError) -> bool {
    let message = error.to_string().to_lowercase();
    message.contains("duplicate") || message.contains("already exists") || message.contains("81057")
}

pub async fn load_active_person_keys(pool: &SqlitePool) -> AppResult<Vec<ActivePersonKeyRow>> {
    sqlx::query_as::<_, ActivePersonKeyRow>(
        "SELECT id, person_id, key_name, key_value
         FROM person_keys
         WHERE is_active = 1
           AND (
             (key_name IS NOT NULL AND TRIM(key_name) != '')
             OR (key_value IS NOT NULL AND TRIM(key_value) != '')
           )",
    )
    .fetch_all(pool)
    .await
    .map_err(|err| AppError::BadRequest(err.to_string()))
}

pub async fn load_me_person_keys(pool: &SqlitePool) -> AppResult<Vec<ActivePersonKeyRow>> {
    let me = ensure_me_person(pool).await?;
    let rows = load_active_person_keys(pool).await?;
    Ok(rows
        .into_iter()
        .filter(|row| row.person_id == me.id)
        .collect())
}

pub fn find_person_key_for_pubkey<'a>(
    person_keys: &'a [ActivePersonKeyRow],
    public_key: &str,
) -> Option<&'a ActivePersonKeyRow> {
    let normalized = normalize_ssh_pubkey(public_key);
    person_keys.iter().find(|row| {
        row.key_value
            .as_deref()
            .and_then(resolve_ssh_public_key)
            .is_some_and(|value| normalize_ssh_pubkey(&value) == normalized)
    })
}

pub fn find_person_key_for_linode_key<'a>(
    person_keys: &'a [ActivePersonKeyRow],
    linode_key: &LinodeSshKey,
) -> Option<&'a ActivePersonKeyRow> {
    if let Some(row) = find_person_key_for_pubkey(person_keys, &linode_key.ssh_key) {
        return Some(row);
    }

    let label = normalize_key_label(&linode_key.label);
    person_keys.iter().find(|row| {
        row.key_name
            .as_deref()
            .is_some_and(|name| normalize_key_label(name) == label)
    })
}

pub async fn ensure_person_keys_on_linode_account(
    pool: &SqlitePool,
    client: &LinodeClient,
    keys: &mut Vec<LinodeSshKey>,
) -> AppResult<()> {
    let rows = load_me_person_keys(pool).await?;

    for row in rows {
        let Some(private_or_public) = row.key_value.as_deref() else {
            continue;
        };
        let Some(public_key) = resolve_ssh_public_key(private_or_public) else {
            continue;
        };
        let normalized = normalize_ssh_pubkey(&public_key);
        if keys
            .iter()
            .any(|key| normalize_ssh_pubkey(&key.ssh_key) == normalized)
        {
            continue;
        }

        let base_label = row
            .key_name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or("selfos-key");
        let label = unique_linode_key_label(base_label, keys);

        match client.create_ssh_key(label.clone(), public_key).await {
            Ok(created) => keys.push(created),
            Err(error) if is_duplicate_linode_key_error(&error) => {
                tracing::debug!(label = %label, "Linode SSH key already exists");
            }
            Err(error) => {
                tracing::warn!(
                    label = %label,
                    error = %error,
                    "failed to upload SelfOS person key to Linode"
                );
            }
        }
    }

    keys.sort_by(|left, right| left.label.cmp(&right.label));
    Ok(())
}

pub async fn resolve_identity_public_key(pool: &SqlitePool) -> Option<String> {
    if let Some(local) = read_local_public_key() {
        return Some(local);
    }

    default_me_public_ssh_key(pool).await.ok().flatten()
}

pub async fn ensure_all_ssh_keys_on_account(
    pool: &SqlitePool,
    client: &LinodeClient,
) -> AppResult<Vec<LinodeSshKey>> {
    let mut keys = ensure_identity_ssh_key_on_account(pool, client).await?;
    ensure_person_keys_on_linode_account(pool, client, &mut keys).await?;
    Ok(keys)
}

pub async fn ensure_identity_ssh_key_on_account(
    pool: &SqlitePool,
    client: &LinodeClient,
) -> AppResult<Vec<LinodeSshKey>> {
    let label = default_ssh_key_label();
    let mut keys = client.list_ssh_keys().await?;

    if keys.iter().any(|key| key.label == label) {
        return Ok(keys);
    }

    let Some(pubkey) = resolve_identity_public_key(pool).await else {
        tracing::warn!(
            label = %label,
            "no local or managed SSH public key found; skipping Linode SSH key upload"
        );
        return Ok(keys);
    };

    let normalized = normalize_ssh_pubkey(&pubkey);
    if keys
        .iter()
        .any(|key| normalize_ssh_pubkey(&key.ssh_key) == normalized)
    {
        return Ok(keys);
    }

    let created =
        client
            .create_ssh_key(label.clone(), pubkey)
            .await
            .map_err(|error| match error {
                AppError::BadRequest(message) if message.to_lowercase().contains("duplicate") => {
                    AppError::BadRequest(format!(
                        "Linode account already has an SSH key matching {label}"
                    ))
                }
                other => other,
            })?;
    keys.push(created);
    keys.sort_by(|left, right| left.label.cmp(&right.label));
    Ok(keys)
}

#[cfg(test)]
mod tests {
    use super::{
        default_linode_ssh_key_ids, default_ssh_key_label, linode_key_id_for_label,
        managed_key_statuses, normalize_ssh_pubkey, resolve_ssh_public_key,
        unique_linode_key_label, ActivePersonKeyRow, DEFAULT_SSH_KEY_LABEL,
    };
    use crate::linode_wizard::client::LinodeSshKey;

    #[test]
    fn default_label_falls_back_to_ed25519() {
        std::env::remove_var("SELFOS_DEFAULT_SSH_KEY_LABEL");
        assert_eq!(default_ssh_key_label(), DEFAULT_SSH_KEY_LABEL);
    }

    #[test]
    fn normalize_pubkey_collapses_whitespace() {
        assert_eq!(
            normalize_ssh_pubkey("ssh-ed25519   AAAA   comment"),
            "ssh-ed25519 AAAA comment"
        );
    }

    #[test]
    fn default_key_ids_prefers_label_match() {
        let keys = vec![
            LinodeSshKey {
                id: 1,
                label: "other".to_string(),
                ssh_key: "ssh-rsa AAAA".to_string(),
            },
            LinodeSshKey {
                id: 2,
                label: DEFAULT_SSH_KEY_LABEL.to_string(),
                ssh_key: "ssh-ed25519 BBBB".to_string(),
            },
        ];
        assert_eq!(
            default_linode_ssh_key_ids(&keys, Some("ssh-ed25519 CCCC"), &[]),
            vec![2]
        );
    }

    #[test]
    fn resolve_ssh_public_key_accepts_openssh_public_key() {
        let pubkey = "ssh-ed25519 AAAA comment";
        assert_eq!(resolve_ssh_public_key(pubkey).as_deref(), Some(pubkey));
    }

    #[test]
    fn unique_linode_key_label_avoids_collisions() {
        let keys = vec![LinodeSshKey {
            id: 1,
            label: "main-me".to_string(),
            ssh_key: "ssh-ed25519 AAAA".to_string(),
        }];
        assert_eq!(unique_linode_key_label("main-me", &keys), "main-me-2");
    }

    #[test]
    fn default_key_ids_falls_back_to_pubkey_match() {
        let pubkey = "ssh-ed25519 AAAA user@host";
        let keys = vec![LinodeSshKey {
            id: 9,
            label: "laptop".to_string(),
            ssh_key: pubkey.to_string(),
        }];
        assert_eq!(
            default_linode_ssh_key_ids(&keys, Some(pubkey), &[]),
            vec![9]
        );
    }

    #[test]
    fn managed_key_statuses_detects_missing_linode_key() {
        let person_keys = vec![ActivePersonKeyRow {
            id: "pky_1".to_string(),
            person_id: "per_1".to_string(),
            key_name: Some("laptop".to_string()),
            key_value: Some("ssh-ed25519 AAAA comment".to_string()),
        }];
        let linode_keys = vec![LinodeSshKey {
            id: 3,
            label: "other".to_string(),
            ssh_key: "ssh-ed25519 BBBB".to_string(),
        }];

        let statuses = managed_key_statuses(&person_keys, &linode_keys);
        assert_eq!(statuses.len(), 1);
        assert!(!statuses[0].on_linode);
        assert_eq!(statuses[0].linode_key_id, None);
    }

    #[test]
    fn linode_key_id_for_label_is_case_insensitive() {
        let keys = vec![LinodeSshKey {
            id: 4,
            label: "wliz-frankfurt-key".to_string(),
            ssh_key: "ssh-ed25519 AAAA".to_string(),
        }];
        assert_eq!(
            linode_key_id_for_label(&keys, "WLIZ-Frankfurt-Key"),
            Some(4)
        );
    }

    #[test]
    fn managed_key_statuses_matches_label_when_pubkey_missing() {
        let person_keys = vec![ActivePersonKeyRow {
            id: "pky_1".to_string(),
            person_id: "per_1".to_string(),
            key_name: Some("General".to_string()),
            key_value: None,
        }];
        let linode_keys = vec![LinodeSshKey {
            id: 2,
            label: "General".to_string(),
            ssh_key: "ssh-ed25519 AAAA".to_string(),
        }];

        let statuses = managed_key_statuses(&person_keys, &linode_keys);
        assert!(statuses[0].on_linode);
        assert_eq!(statuses[0].linode_key_id, Some(2));
        assert!(!statuses[0].uploadable);
    }

    #[test]
    fn managed_key_statuses_matches_pubkey_on_linode() {
        let pubkey = "ssh-ed25519 AAAA comment";
        let person_keys = vec![ActivePersonKeyRow {
            id: "pky_1".to_string(),
            person_id: "per_1".to_string(),
            key_name: Some("laptop".to_string()),
            key_value: Some(pubkey.to_string()),
        }];
        let linode_keys = vec![LinodeSshKey {
            id: 7,
            label: "laptop".to_string(),
            ssh_key: pubkey.to_string(),
        }];

        let statuses = managed_key_statuses(&person_keys, &linode_keys);
        assert!(statuses[0].on_linode);
        assert_eq!(statuses[0].linode_key_id, Some(7));
    }
}
