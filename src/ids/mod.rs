//! Sonyflake-based public entity IDs (`{prefix}_{base36}`) with a global registry.

mod format;
mod registry;
mod sonyflake;

use std::sync::OnceLock;

use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};

pub use format::{format_id, is_valid_shape, parse_id};
pub use registry::{prefix_for_table, table_for_prefix};

static GENERATOR: OnceLock<sonyflake::Sonyflake> = OnceLock::new();

fn generator() -> &'static sonyflake::Sonyflake {
    GENERATOR.get_or_init(|| {
        let machine_id = std::env::var("SELFOS_MACHINE_ID")
            .ok()
            .and_then(|value| value.parse::<u16>().ok())
            .unwrap_or_else(default_machine_id);
        sonyflake::Sonyflake::new(machine_id)
    })
}

fn default_machine_id() -> u16 {
    let host = std::env::var("HOSTNAME")
        .or_else(|_| std::env::var("COMPUTERNAME"))
        .unwrap_or_else(|_| "selfos".to_owned());
    let hash = host.bytes().fold(0_u32, |acc, byte| {
        acc.wrapping_mul(31).wrapping_add(u32::from(byte))
    });
    (hash & 0xffff) as u16
}

/// Generates a new public ID for `table_name`, registers it in `entity_ids`, and returns it.
pub async fn generate(pool: &SqlitePool, table_name: &str) -> AppResult<String> {
    let prefix = prefix_for_table(pool, table_name).await?;
    for _ in 0..8 {
        let flake = generator().next_id();
        let id = format_id(&prefix, flake);
        let inserted =
            sqlx::query("INSERT INTO entity_ids (id, table_name, flake) VALUES (?, ?, ?)")
                .bind(&id)
                .bind(table_name)
                .bind(i64::try_from(flake).unwrap_or(i64::MAX))
                .execute(pool)
                .await;
        match inserted {
            Ok(_) => return Ok(id),
            Err(sqlx::Error::Database(db)) if db.is_unique_violation() => continue,
            Err(error) => return Err(error.into()),
        }
    }
    Err(AppError::Conflict(
        "failed to allocate a unique entity id".to_owned(),
    ))
}

/// Validates that `id` matches the expected table prefix for `table_name`.
pub async fn validate_for_table(pool: &SqlitePool, table_name: &str, id: &str) -> AppResult<()> {
    if !is_valid_shape(id) {
        return Err(AppError::BadRequest(format!(
            "invalid entity id format: {id}"
        )));
    }
    let expected_prefix = prefix_for_table(pool, table_name).await?;
    let (prefix, _) = parse_id(id).expect("shape already validated");
    if prefix != expected_prefix {
        return Err(AppError::BadRequest(format!(
            "id prefix `{prefix}` does not match table `{table_name}` (expected `{expected_prefix}`)"
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_machine_id_is_stable_for_host() {
        let first = default_machine_id();
        let second = default_machine_id();
        assert_eq!(first, second);
    }

    #[tokio::test]
    async fn validate_for_table_accepts_matching_prefix() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let id = generate(&pool, "tags").await.unwrap();
        validate_for_table(&pool, "tags", &id).await.unwrap();
    }

    #[tokio::test]
    async fn validate_for_table_rejects_wrong_prefix() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let err = validate_for_table(&pool, "providers", "srv_00000000000000000000")
            .await
            .unwrap_err();
        assert!(err.to_string().contains("does not match table"));
    }
}
