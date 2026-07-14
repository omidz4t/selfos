//! Prefix registry backed by `entity_id_types`.

use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};

/// Returns the 3-letter prefix for a database table name.
pub async fn prefix_for_table(pool: &SqlitePool, table_name: &str) -> AppResult<String> {
    let prefix =
        sqlx::query_scalar::<_, String>("SELECT prefix FROM entity_id_types WHERE table_name = ?")
            .bind(table_name)
            .fetch_optional(pool)
            .await?
            .ok_or_else(|| {
                AppError::BadRequest(format!(
                    "unknown entity table for id generation: {table_name}"
                ))
            })?;
    Ok(prefix)
}

/// Returns the table name for a 3-letter prefix.
pub async fn table_for_prefix(pool: &SqlitePool, prefix: &str) -> AppResult<String> {
    let table_name =
        sqlx::query_scalar::<_, String>("SELECT table_name FROM entity_id_types WHERE prefix = ?")
            .bind(prefix)
            .fetch_optional(pool)
            .await?
            .ok_or_else(|| AppError::BadRequest(format!("unknown id prefix: {prefix}")))?;
    Ok(table_name)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::connect;

    #[tokio::test]
    async fn prefix_and_table_lookup_roundtrip() {
        let pool = connect("sqlite::memory:").await.unwrap();
        let prefix = prefix_for_table(&pool, "servers").await.unwrap();
        assert_eq!(prefix, "srv");
        let table = table_for_prefix(&pool, "srv").await.unwrap();
        assert_eq!(table, "servers");
    }

    #[tokio::test]
    async fn unknown_table_returns_bad_request() {
        let pool = connect("sqlite::memory:").await.unwrap();
        let err = prefix_for_table(&pool, "not_a_table").await.unwrap_err();
        assert!(err.to_string().contains("unknown entity table"));
    }

    #[tokio::test]
    async fn unknown_prefix_returns_bad_request() {
        let pool = connect("sqlite::memory:").await.unwrap();
        let err = table_for_prefix(&pool, "zzz").await.unwrap_err();
        assert!(err.to_string().contains("unknown id prefix"));
    }
}
