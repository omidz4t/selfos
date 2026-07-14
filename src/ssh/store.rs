use sqlx::SqlitePool;

use crate::error::{AppError, AppResult};

use super::protocol::SshSessionStatus;

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct SshSessionRow {
    pub id: String,
    pub label: String,
    pub host: String,
    pub port: i64,
    pub username: String,
    pub status: String,
    pub error_message: Option<String>,
    pub cols: i64,
    pub rows: i64,
    pub created_at: String,
    pub updated_at: String,
    pub closed_at: Option<String>,
}

#[derive(Debug, Clone)]
pub struct OutputChunk {
    pub stream: String,
    pub data: Vec<u8>,
}

pub async fn close_stale_sessions(pool: &SqlitePool) -> AppResult<()> {
    sqlx::query(
        "UPDATE ssh_sessions
         SET status = 'closed',
             error_message = 'backend restarted',
             closed_at = datetime('now'),
             updated_at = datetime('now')
         WHERE status IN ('connecting', 'connected') AND closed_at IS NULL",
    )
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn insert_session(
    pool: &SqlitePool,
    id: &str,
    label: &str,
    host: &str,
    port: u16,
    username: &str,
) -> AppResult<()> {
    sqlx::query(
        "INSERT INTO ssh_sessions (id, label, host, port, username, status)
         VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(id)
    .bind(label)
    .bind(host)
    .bind(i64::from(port))
    .bind(username)
    .bind(SshSessionStatus::Connecting.as_str())
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn update_session_status(
    pool: &SqlitePool,
    id: &str,
    status: SshSessionStatus,
    error_message: Option<&str>,
) -> AppResult<()> {
    if status == SshSessionStatus::Closed {
        sqlx::query(
            "UPDATE ssh_sessions
             SET status = ?, error_message = ?, closed_at = datetime('now'), updated_at = datetime('now')
             WHERE id = ?",
        )
        .bind(status.as_str())
        .bind(error_message)
        .bind(id)
        .execute(pool)
        .await?;
    } else {
        sqlx::query(
            "UPDATE ssh_sessions
             SET status = ?, error_message = ?, updated_at = datetime('now')
             WHERE id = ?",
        )
        .bind(status.as_str())
        .bind(error_message)
        .bind(id)
        .execute(pool)
        .await?;
    }

    Ok(())
}

pub async fn update_session_label(pool: &SqlitePool, id: &str, label: &str) -> AppResult<()> {
    let result = sqlx::query(
        "UPDATE ssh_sessions
         SET label = ?, updated_at = datetime('now')
         WHERE id = ? AND closed_at IS NULL",
    )
    .bind(label)
    .bind(id)
    .execute(pool)
    .await?;

    if result.rows_affected() == 0 {
        return Err(AppError::not_found("ssh session", id));
    }

    Ok(())
}

pub async fn update_session_resize(
    pool: &SqlitePool,
    id: &str,
    cols: u32,
    rows: u32,
) -> AppResult<()> {
    sqlx::query(
        "UPDATE ssh_sessions SET cols = ?, rows = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .bind(i64::from(cols))
    .bind(i64::from(rows))
    .bind(id)
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn append_output(
    pool: &SqlitePool,
    session_id: &str,
    stream: &str,
    data: &[u8],
) -> AppResult<()> {
    sqlx::query("INSERT INTO ssh_session_output (session_id, stream, data) VALUES (?, ?, ?)")
        .bind(session_id)
        .bind(stream)
        .bind(data)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn list_active_sessions(pool: &SqlitePool) -> AppResult<Vec<SshSessionRow>> {
    let rows = sqlx::query_as::<_, SshSessionRow>(
        "SELECT id, label, host, port, username, status, error_message, cols, rows,
                created_at, updated_at, closed_at
         FROM ssh_sessions
         WHERE status IN ('connecting', 'connected', 'error')
           AND closed_at IS NULL
         ORDER BY created_at ASC",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn get_session(pool: &SqlitePool, id: &str) -> AppResult<SshSessionRow> {
    sqlx::query_as::<_, SshSessionRow>(
        "SELECT id, label, host, port, username, status, error_message, cols, rows,
                created_at, updated_at, closed_at
         FROM ssh_sessions WHERE id = ?",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::not_found("ssh session", id))
}

pub async fn load_output_history(
    pool: &SqlitePool,
    session_id: &str,
) -> AppResult<Vec<OutputChunk>> {
    let rows = sqlx::query_as::<_, (String, Vec<u8>)>(
        "SELECT stream, data FROM ssh_session_output WHERE session_id = ? ORDER BY id ASC",
    )
    .bind(session_id)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|(stream, data)| OutputChunk { stream, data })
        .collect())
}

pub async fn count_active_sessions(pool: &SqlitePool) -> AppResult<i64> {
    let count = sqlx::query_scalar::<_, i64>(
        "SELECT COUNT(*) FROM ssh_sessions
         WHERE status IN ('connecting', 'connected') AND closed_at IS NULL",
    )
    .fetch_one(pool)
    .await?;
    Ok(count)
}
