use std::path::{Path, PathBuf};

use chrono::Utc;
use serde::Serialize;
use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};

const SQLITE_MAGIC: &[u8] = b"SQLite format 3\0";
/// Tables that must survive a wipe:
/// - `_sqlx_migrations` — migration history / schema version
/// - `entity_id_types` — static prefix registry seeded by migrations (not user data)
const PRESERVED_TABLES: &[&str] = &["_sqlx_migrations", "entity_id_types"];

#[derive(Debug, Clone, Serialize)]
pub struct DatabaseInfo {
    pub path: String,
    pub size_bytes: u64,
    pub exportable: bool,
    pub importable: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ImportDatabaseResult {
    pub imported: bool,
    pub requires_restart: bool,
    pub backup_path: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct WipeDatabaseResult {
    pub wiped: bool,
    pub tables_cleared: usize,
    pub rows_deleted: i64,
    pub backup_path: String,
    pub message: String,
}

pub fn sqlite_file_path(database_url: &str) -> AppResult<PathBuf> {
    let trimmed = database_url.trim();
    let path = trimmed
        .strip_prefix("sqlite://")
        .or_else(|| trimmed.strip_prefix("sqlite:"))
        .ok_or_else(|| {
            AppError::BadRequest(format!(
                "database export/import only supports SQLite file URLs (got {database_url})"
            ))
        })?;

    if path == ":memory:" || path.ends_with(":memory:") {
        return Err(AppError::BadRequest(
            "in-memory SQLite databases cannot be exported or imported".into(),
        ));
    }

    Ok(PathBuf::from(path))
}

pub async fn database_info(database_url: &str) -> AppResult<DatabaseInfo> {
    let path = sqlite_file_path(database_url)?;
    let metadata = tokio::fs::metadata(&path).await.map_err(|error| {
        AppError::BadRequest(format!(
            "database file not found at {}: {error}",
            path.display()
        ))
    })?;

    Ok(DatabaseInfo {
        path: path.display().to_string(),
        size_bytes: metadata.len(),
        exportable: true,
        importable: true,
    })
}

fn escape_sqlite_path(path: &Path) -> String {
    path.to_string_lossy().replace('\'', "''")
}

pub async fn export_database(
    pool: &SqlitePool,
    database_url: &str,
) -> AppResult<(String, Vec<u8>)> {
    let _ = sqlite_file_path(database_url)?;

    let timestamp = Utc::now().format("%Y%m%d-%H%M%S");
    // Unique path so concurrent exports (e.g. tests) never clobber each other.
    let export_path = std::env::temp_dir().join(format!(
        "selfos-export-{timestamp}-{}.db",
        uuid::Uuid::new_v4()
    ));
    if export_path.exists() {
        tokio::fs::remove_file(&export_path)
            .await
            .map_err(map_io_error)?;
    }

    let escaped = escape_sqlite_path(&export_path);
    let sql = format!("VACUUM INTO '{escaped}'");
    sqlx::query(&sql)
        .execute(pool)
        .await
        .map_err(|error| AppError::BadRequest(format!("database export failed: {error}")))?;

    let bytes = tokio::fs::read(&export_path).await.map_err(map_io_error)?;
    tokio::fs::remove_file(&export_path)
        .await
        .map_err(map_io_error)?;

    if bytes.len() < SQLITE_MAGIC.len() || &bytes[..SQLITE_MAGIC.len()] != SQLITE_MAGIC {
        return Err(AppError::BadRequest(
            "exported database file is not a valid SQLite database".into(),
        ));
    }

    Ok((format!("selfos-export-{timestamp}.db"), bytes))
}

pub fn validate_sqlite_bytes(bytes: &[u8]) -> AppResult<()> {
    if bytes.len() < SQLITE_MAGIC.len() || &bytes[..SQLITE_MAGIC.len()] != SQLITE_MAGIC {
        return Err(AppError::BadRequest(
            "uploaded file is not a valid SQLite database".into(),
        ));
    }
    Ok(())
}

pub async fn import_database(
    pool: &SqlitePool,
    database_url: &str,
    bytes: &[u8],
) -> AppResult<ImportDatabaseResult> {
    validate_sqlite_bytes(bytes)?;

    let db_path = sqlite_file_path(database_url)?;
    let timestamp = Utc::now().format("%Y%m%d-%H%M%S");
    let backup_path = db_path.with_extension(format!("db.pre-import-{timestamp}"));

    // Consistent snapshot of the current DB before replace (works under WAL).
    if backup_path.exists() {
        tokio::fs::remove_file(&backup_path)
            .await
            .map_err(map_io_error)?;
    }
    let escaped = escape_sqlite_path(&backup_path);
    let vacuum_sql = format!("VACUUM INTO '{escaped}'");
    if let Err(error) = sqlx::query(&vacuum_sql).execute(pool).await {
        // Fall back to a raw file copy if VACUUM INTO fails (e.g. pool already flaky).
        tracing::warn!(
            error = %error,
            "VACUUM INTO pre-import backup failed; falling back to file copy"
        );
        tokio::fs::copy(&db_path, &backup_path)
            .await
            .map_err(map_io_error)?;
    }

    // Release all connections so the file can be overwritten safely.
    pool.close().await;

    tokio::fs::write(&db_path, bytes)
        .await
        .map_err(map_io_error)?;

    remove_wal_sidecars(&db_path).await?;

    Ok(ImportDatabaseResult {
        imported: true,
        // Handler reconnects the pool; a process restart is only needed for long-lived
        // subsystems that cached the old pool (e.g. active SSH session managers).
        requires_restart: false,
        backup_path: backup_path.display().to_string(),
        message: "Database imported and reloaded. Active SSH sessions may need reconnecting."
            .into(),
    })
}

/// Delete all application data from the SQLite database.
///
/// Preserves schema and `_sqlx_migrations`. Does **not** call cloud provider
/// APIs or delete remote resources (servers, domains, DNS records, etc.).
/// A pre-wipe backup is written next to the live database file.
pub async fn wipe_database(pool: &SqlitePool, database_url: &str) -> AppResult<WipeDatabaseResult> {
    let db_path = sqlite_file_path(database_url)?;
    let timestamp = Utc::now().format("%Y%m%d-%H%M%S");
    let backup_path = db_path.with_extension(format!("db.pre-wipe-{timestamp}"));

    let escaped = escape_sqlite_path(&backup_path);
    let vacuum_sql = format!("VACUUM INTO '{escaped}'");
    sqlx::query(&vacuum_sql)
        .execute(pool)
        .await
        .map_err(|error| {
            AppError::BadRequest(format!("pre-wipe database backup failed: {error}"))
        })?;

    let table_names: Vec<String> = sqlx::query_scalar(
        r#"
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
        "#,
    )
    .fetch_all(pool)
    .await?;

    let tables_to_clear: Vec<String> = table_names
        .into_iter()
        .filter(|name| !PRESERVED_TABLES.contains(&name.as_str()))
        .collect();

    // FK constraints are not DEFERRABLE; disable them on a single connection
    // so table order does not matter. PRAGMA foreign_keys cannot change inside
    // an open transaction.
    let mut conn = pool.acquire().await?;
    sqlx::query("PRAGMA foreign_keys = OFF")
        .execute(&mut *conn)
        .await?;

    let mut rows_deleted: i64 = 0;
    let clear_result = async {
        for table in &tables_to_clear {
            // Table names come from sqlite_master, not user input.
            let sql = format!(r#"DELETE FROM "{table}""#);
            let result = sqlx::query(&sql)
                .execute(&mut *conn)
                .await
                .map_err(|error| {
                    AppError::BadRequest(format!("failed to clear table `{table}`: {error}"))
                })?;
            rows_deleted += result.rows_affected() as i64;
        }
        Ok::<(), AppError>(())
    }
    .await;

    let reenable = sqlx::query("PRAGMA foreign_keys = ON")
        .execute(&mut *conn)
        .await;
    clear_result?;
    reenable?;
    drop(conn);

    crate::me_person::bootstrap_default_identity(pool)
        .await
        .map_err(|error| {
            AppError::BadRequest(format!(
                "database wiped but default identity bootstrap failed: {error}"
            ))
        })?;

    let tables_cleared = tables_to_clear.len();
    Ok(WipeDatabaseResult {
        wiped: true,
        tables_cleared,
        rows_deleted,
        backup_path: backup_path.display().to_string(),
        message: format!(
            "Deleted all SelfOS database data ({tables_cleared} tables, {rows_deleted} rows). \
             Cloud resources (servers, domains, DNS, etc.) were not touched. \
             A backup was saved before wipe."
        ),
    })
}

async fn remove_wal_sidecars(db_path: &Path) -> AppResult<()> {
    let wal_path = PathBuf::from(format!("{}-wal", db_path.display()));
    let shm_path = PathBuf::from(format!("{}-shm", db_path.display()));
    for path in [wal_path, shm_path] {
        if tokio::fs::metadata(&path).await.is_ok() {
            tokio::fs::remove_file(&path).await.map_err(map_io_error)?;
        }
    }
    Ok(())
}

fn map_io_error(error: std::io::Error) -> AppError {
    AppError::BadRequest(error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_sqlite_urls() {
        assert_eq!(
            sqlite_file_path("sqlite:selfos.db").unwrap(),
            PathBuf::from("selfos.db")
        );
        assert_eq!(
            sqlite_file_path("sqlite://selfos.db").unwrap(),
            PathBuf::from("selfos.db")
        );
    }

    #[test]
    fn rejects_memory_database() {
        assert!(sqlite_file_path("sqlite::memory:").is_err());
    }
}
