use std::path::{Path, PathBuf};

use russh::keys::{ssh_key::LineEnding, Algorithm, PrivateKey};
use sqlx::{Row, SqlitePool};

use crate::entities::person::Person;
use crate::entities::person_key::{self, CreatePersonKey, UpdatePersonKey};
use crate::error::{AppError, AppResult};
use crate::{ids, types};

pub const ME_MARKER: &str = "selfos:me";
pub const ME_NAME: &str = "Me";

const LOCAL_KEY_FILES: &[&str] = &["id_rsa", "id_ed25519", "id_ecdsa"];

#[derive(Debug, Clone, serde::Serialize)]
pub struct ImportedLocalKey {
    pub key_name: String,
    pub key_path: String,
    pub person_key_id: String,
    pub created: bool,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct GeneratedSshKey {
    pub person_key_id: String,
    pub person_id: String,
    pub key_name: String,
    pub key_type: String,
    pub public_key: String,
    pub created: bool,
}

const DEFAULT_GENERATED_KEY_NAME: &str = "main-me";

pub fn public_key_from_stored_value(value: &str) -> Option<String> {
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

pub async fn default_me_public_ssh_key(pool: &SqlitePool) -> AppResult<Option<String>> {
    let me = ensure_me_person(pool).await?;
    let values = sqlx::query_scalar::<_, Option<String>>(
        "SELECT key_value FROM person_keys WHERE person_id = ? AND is_active = 1 ORDER BY created_at",
    )
    .bind(&me.id)
    .fetch_all(pool)
    .await?;

    for value in values {
        let Some(stored) = value else { continue };
        if let Some(public_key) = public_key_from_stored_value(&stored) {
            return Ok(Some(public_key));
        }
    }

    Ok(None)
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

fn key_name_from_path(path: &Path) -> String {
    path.file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("ssh_key")
        .to_string()
}

fn key_type_from_name(name: &str) -> &'static str {
    if name.contains("ed25519") {
        "ed25519"
    } else if name.contains("ecdsa") {
        "ecdsa"
    } else {
        "rsa"
    }
}

fn person_from_row(row: &sqlx::sqlite::SqliteRow) -> Person {
    Person {
        id: row.get("id"),
        full_name: row.get("full_name"),
        emoji: row.get("emoji"),
        icon: row.get("icon"),
        photo_blob_id: row.get("photo_blob_id"),
        email: row.get("email"),
        phone: row.get("phone"),
        role: row.get("role"),
        wallet_network: row.get("wallet_network"),
        wallet_address: row.get("wallet_address"),
        default_key_id: row.get("default_key_id"),
        notes: row.get("notes"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }
}

async fn find_me_person(pool: &SqlitePool) -> AppResult<Option<Person>> {
    let row = sqlx::query(
        "SELECT * FROM people WHERE notes = ? OR LOWER(full_name) = 'me' ORDER BY created_at LIMIT 1",
    )
    .bind(ME_MARKER)
    .fetch_optional(pool)
    .await?;

    Ok(row.as_ref().map(person_from_row))
}

pub async fn ensure_me_person(pool: &SqlitePool) -> AppResult<Person> {
    if let Some(person) = find_me_person(pool).await? {
        return Ok(person);
    }

    // Allocate the public ID before any write transaction. ids::generate uses its
    // own pool connection; calling it inside an open transaction locks SQLite.
    let id = ids::generate(pool, "people").await?;
    let now = types::now();
    let inserted = sqlx::query(
        "INSERT INTO people (id, full_name, emoji, icon, email, phone, role, notes, created_at, updated_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE NOT EXISTS (
             SELECT 1 FROM people WHERE notes = ? OR LOWER(full_name) = 'me'
         )",
    )
    .bind(&id)
    .bind(ME_NAME)
    .bind("👤")
    .bind(None::<String>)
    .bind(None::<String>)
    .bind(None::<String>)
    .bind("owner")
    .bind(ME_MARKER)
    .bind(&now)
    .bind(&now)
    .bind(ME_MARKER)
    .execute(pool)
    .await?;

    if inserted.rows_affected() == 0 {
        return find_me_person(pool)
            .await?
            .ok_or_else(|| AppError::Conflict("failed to resolve Me person".to_string()));
    }

    let row = sqlx::query("SELECT * FROM people WHERE id = ?")
        .bind(&id)
        .fetch_one(pool)
        .await?;
    Ok(person_from_row(&row))
}

/// On a fresh database (no people rows), creates Me and a managed Ed25519 key pair.
pub async fn bootstrap_default_identity(pool: &SqlitePool) -> AppResult<()> {
    let people_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM people")
        .fetch_one(pool)
        .await?;
    if people_count > 0 {
        return Ok(());
    }

    tracing::info!("bootstrapping default identity: Me + managed SSH key pair");
    let me = ensure_me_person(pool).await?;
    let key = generate_ssh_key_for_person(pool, &me.id, Some(DEFAULT_GENERATED_KEY_NAME)).await?;
    tracing::info!(
        person_id = %me.id,
        person_key_id = %key.person_key_id,
        key_name = %key.key_name,
        "default identity ready"
    );
    Ok(())
}

async fn find_or_create_person_key(
    pool: &SqlitePool,
    person_id: &str,
    key_name: &str,
    key_type: &str,
    key_value: &str,
    key_path: &str,
) -> AppResult<(String, bool)> {
    if let Some(id) = sqlx::query_scalar::<_, String>(
        "SELECT id FROM person_keys WHERE person_id = ? AND key_value = ? LIMIT 1",
    )
    .bind(person_id)
    .bind(key_value)
    .fetch_optional(pool)
    .await?
    {
        return Ok((id, false));
    }

    if let Some(id) = sqlx::query_scalar::<_, String>(
        "SELECT id FROM person_keys WHERE person_id = ? AND key_name = ? LIMIT 1",
    )
    .bind(person_id)
    .bind(key_name)
    .fetch_optional(pool)
    .await?
    {
        let updated = person_key::update(
            pool,
            &id,
            UpdatePersonKey {
                key_value: Some(key_value.to_string()),
                key_type: Some(key_type.to_string()),
                is_active: Some(true),
                notes: Some(format!("Imported from local {key_path}")),
                ..Default::default()
            },
        )
        .await?;
        return Ok((updated.id, false));
    }

    let created = person_key::create(
        pool,
        CreatePersonKey {
            person_id: person_id.to_string(),
            key_name: Some(key_name.to_string()),
            key_type: Some(key_type.to_string()),
            key_value: Some(key_value.to_string()),
            fingerprint: None,
            is_active: Some(true),
            expires_at: None,
            notes: Some(format!("Imported from local {key_path}")),
        },
    )
    .await?;

    Ok((created.id, true))
}

pub async fn import_local_ssh_keys(
    pool: &SqlitePool,
    person_id: &str,
) -> AppResult<Vec<ImportedLocalKey>> {
    let ssh_dir = ssh_dir();
    let mut imported = Vec::new();

    for file_name in LOCAL_KEY_FILES {
        let key_path = ssh_dir.join(file_name);
        let key_path_display = key_path.display().to_string();
        let private_key = match std::fs::read_to_string(&key_path) {
            Ok(content) => content,
            Err(_) => continue,
        };
        let private_key = private_key.trim();
        if private_key.is_empty() {
            continue;
        }

        let key_name = key_name_from_path(&key_path);
        let key_type = key_type_from_name(&key_name);
        let (person_key_id, created) = find_or_create_person_key(
            pool,
            person_id,
            &key_name,
            key_type,
            private_key,
            &key_path_display,
        )
        .await?;

        imported.push(ImportedLocalKey {
            key_name,
            key_path: key_path_display,
            person_key_id,
            created,
        });
    }

    Ok(imported)
}

fn default_generated_key_name(existing_names: &[String]) -> String {
    if !existing_names
        .iter()
        .any(|name| name.eq_ignore_ascii_case(DEFAULT_GENERATED_KEY_NAME))
    {
        return DEFAULT_GENERATED_KEY_NAME.to_string();
    }

    for index in 2..=100 {
        let candidate = format!("{DEFAULT_GENERATED_KEY_NAME}-{index}");
        if !existing_names
            .iter()
            .any(|name| name.eq_ignore_ascii_case(&candidate))
        {
            return candidate;
        }
    }

    format!("{DEFAULT_GENERATED_KEY_NAME}-extra")
}

pub async fn generate_ssh_key_for_person(
    pool: &SqlitePool,
    person_id: &str,
    key_name: Option<&str>,
) -> AppResult<GeneratedSshKey> {
    let private_key = PrivateKey::random(&mut rand::rng(), Algorithm::Ed25519)
        .map_err(|error| AppError::BadRequest(error.to_string()))?;
    let private_openssh = private_key
        .to_openssh(LineEnding::LF)
        .map_err(|error| AppError::BadRequest(error.to_string()))?
        .to_string();
    let public_openssh = private_key
        .public_key()
        .to_openssh()
        .map_err(|error| AppError::BadRequest(error.to_string()))?;

    let existing_names = sqlx::query_scalar::<_, String>(
        "SELECT key_name FROM person_keys WHERE person_id = ? AND key_name IS NOT NULL",
    )
    .bind(person_id)
    .fetch_all(pool)
    .await?;

    let key_name = key_name
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
        .unwrap_or_else(|| default_generated_key_name(&existing_names));

    if let Some(existing_id) = sqlx::query_scalar::<_, String>(
        "SELECT id FROM person_keys WHERE person_id = ? AND key_name = ? LIMIT 1",
    )
    .bind(person_id)
    .bind(&key_name)
    .fetch_optional(pool)
    .await?
    {
        let updated = person_key::update(
            pool,
            &existing_id,
            UpdatePersonKey {
                key_value: Some(private_openssh.clone()),
                key_type: Some("ed25519".to_string()),
                is_active: Some(true),
                notes: Some("Generated by SelfOS".to_string()),
                ..Default::default()
            },
        )
        .await?;

        return Ok(GeneratedSshKey {
            person_key_id: updated.id,
            person_id: person_id.to_string(),
            key_name,
            key_type: "ed25519".to_string(),
            public_key: public_openssh,
            created: false,
        });
    }

    let created = person_key::create(
        pool,
        CreatePersonKey {
            person_id: person_id.to_string(),
            key_name: Some(key_name.clone()),
            key_type: Some("ed25519".to_string()),
            key_value: Some(private_openssh.clone()),
            fingerprint: None,
            is_active: Some(true),
            expires_at: None,
            notes: Some("Generated by SelfOS".to_string()),
        },
    )
    .await?;

    Ok(GeneratedSshKey {
        person_key_id: created.id,
        person_id: person_id.to_string(),
        key_name,
        key_type: "ed25519".to_string(),
        public_key: public_openssh,
        created: true,
    })
}

pub async fn generate_me_ssh_key(
    pool: &SqlitePool,
    key_name: Option<&str>,
) -> AppResult<GeneratedSshKey> {
    let me = ensure_me_person(pool).await?;
    generate_ssh_key_for_person(pool, &me.id, key_name).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn bootstrap_creates_me_and_managed_key_on_fresh_database() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();

        bootstrap_default_identity(&pool).await.unwrap();

        let me = ensure_me_person(&pool).await.unwrap();
        assert_eq!(me.full_name, ME_NAME);
        assert_eq!(me.notes.as_deref(), Some(ME_MARKER));

        let key_count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM person_keys WHERE person_id = ? AND is_active = 1",
        )
        .bind(&me.id)
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(key_count, 1);

        let public_key = default_me_public_ssh_key(&pool).await.unwrap();
        assert!(public_key.is_some());
    }

    #[tokio::test]
    async fn ensure_me_person_does_not_lock_sqlite() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();

        let (first, second) = tokio::join!(ensure_me_person(&pool), ensure_me_person(&pool));
        first.unwrap();
        second.unwrap();

        let count: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM people WHERE notes = ? OR LOWER(full_name) = 'me'",
        )
        .bind(ME_MARKER)
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(count, 1);
    }
}
