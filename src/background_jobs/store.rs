use serde_json::Value;
use sqlx::{Row, SqlitePool};
use uuid::Uuid;

use super::types::{BackgroundJobResponse, BackgroundJobStatus};

#[derive(Debug, Clone)]
pub struct CreateBackgroundJob {
    pub job_type: String,
    pub title: String,
    pub payload: Option<Value>,
}

fn row_to_response(row: &sqlx::sqlite::SqliteRow) -> BackgroundJobResponse {
    let status_raw: String = row.get("status");
    let payload_raw: Option<String> = row.get("payload_json");
    let summary_raw: Option<String> = row.get("summary_json");
    let archive_path: Option<String> = row.try_get("log_archive_path").ok().flatten();
    let archive_blob: Option<Vec<u8>> = row.try_get("log_archive_blob").ok().flatten();

    BackgroundJobResponse {
        id: row.get("id"),
        job_type: row.get("job_type"),
        status: BackgroundJobStatus::parse(&status_raw).unwrap_or(BackgroundJobStatus::Pending),
        title: row.get("title"),
        message: row.get("message"),
        payload: payload_raw.and_then(|raw| serde_json::from_str(&raw).ok()),
        summary: summary_raw.and_then(|raw| serde_json::from_str(&raw).ok()),
        started_at: row.get("started_at"),
        finished_at: row.get("finished_at"),
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
        has_log_archive: archive_path.is_some() || archive_blob.is_some(),
    }
}

pub async fn create_job(pool: &SqlitePool, input: CreateBackgroundJob) -> Result<String, String> {
    let id = Uuid::new_v4().to_string();
    let payload_json = input
        .payload
        .as_ref()
        .map(serde_json::to_string)
        .transpose()
        .map_err(|err| err.to_string())?;

    sqlx::query(
        "INSERT INTO background_jobs (id, job_type, status, title, payload_json)
         VALUES (?, ?, 'pending', ?, ?)",
    )
    .bind(&id)
    .bind(&input.job_type)
    .bind(&input.title)
    .bind(payload_json)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;

    Ok(id)
}

pub async fn set_running(pool: &SqlitePool, job_id: &str, message: &str) -> Result<(), String> {
    sqlx::query(
        "UPDATE background_jobs
         SET status = 'running', message = ?, updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(message)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;
    Ok(())
}

pub async fn complete_job(
    pool: &SqlitePool,
    job_id: &str,
    message: &str,
    summary: Option<Value>,
) -> Result<(), String> {
    let summary_json = summary
        .map(|value| serde_json::to_string(&value))
        .transpose()
        .map_err(|err| err.to_string())?;

    sqlx::query(
        "UPDATE background_jobs
         SET status = 'completed',
             message = ?,
             summary_json = ?,
             finished_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(message)
    .bind(summary_json)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;
    Ok(())
}

pub async fn fail_job(pool: &SqlitePool, job_id: &str, message: &str) -> Result<(), String> {
    sqlx::query(
        "UPDATE background_jobs
         SET status = 'failed',
             message = ?,
             finished_at = datetime('now'),
             updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(message)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;
    Ok(())
}

pub async fn get_job(
    pool: &SqlitePool,
    job_id: &str,
) -> Result<Option<BackgroundJobResponse>, String> {
    let row = sqlx::query(
        "SELECT id, job_type, status, title, message, payload_json, summary_json,
                started_at, finished_at, created_at, updated_at,
                log_archive_path, log_archive_blob
         FROM background_jobs WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(job_id)
    .fetch_optional(pool)
    .await
    .map_err(|err| err.to_string())?;

    Ok(row.as_ref().map(row_to_response))
}

pub async fn soft_delete_job(pool: &SqlitePool, job_id: &str) -> Result<(), String> {
    let result = sqlx::query(
        "UPDATE background_jobs
         SET deleted_at = datetime('now'), updated_at = datetime('now')
         WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;

    if result.rows_affected() == 0 {
        return Err(format!(
            "background job not found or already deleted: {job_id}"
        ));
    }

    Ok(())
}

pub async fn list_jobs(
    pool: &SqlitePool,
    limit: i64,
) -> Result<Vec<BackgroundJobResponse>, String> {
    let rows = sqlx::query(
        "SELECT id, job_type, status, title, message, payload_json, summary_json,
                started_at, finished_at, created_at, updated_at,
                log_archive_path, log_archive_blob
         FROM background_jobs
         WHERE deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT ?",
    )
    .bind(limit)
    .fetch_all(pool)
    .await
    .map_err(|err| err.to_string())?;

    Ok(rows.iter().map(row_to_response).collect())
}

pub async fn set_log_temp_dir(
    pool: &SqlitePool,
    job_id: &str,
    temp_dir: &str,
) -> Result<(), String> {
    sqlx::query(
        "UPDATE background_jobs SET log_temp_dir = ?, updated_at = datetime('now') WHERE id = ?",
    )
    .bind(temp_dir)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;
    Ok(())
}

pub async fn set_log_archive(
    pool: &SqlitePool,
    job_id: &str,
    archive_path: &str,
    blob: &[u8],
) -> Result<(), String> {
    sqlx::query(
        "UPDATE background_jobs
         SET log_archive_path = ?,
             log_archive_blob = ?,
             log_temp_dir = NULL,
             updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(archive_path)
    .bind(blob)
    .bind(job_id)
    .execute(pool)
    .await
    .map_err(|err| err.to_string())?;
    Ok(())
}

pub async fn read_log_archive_blob(
    pool: &SqlitePool,
    job_id: &str,
) -> Result<Option<Vec<u8>>, String> {
    let row = sqlx::query(
        "SELECT log_archive_blob FROM background_jobs WHERE id = ? AND deleted_at IS NULL",
    )
    .bind(job_id)
    .fetch_optional(pool)
    .await
    .map_err(|err| err.to_string())?;

    Ok(row.and_then(|record| {
        record
            .try_get::<Option<Vec<u8>>, _>("log_archive_blob")
            .ok()
            .flatten()
    }))
}

pub async fn count_active_jobs(pool: &SqlitePool) -> Result<i64, String> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM background_jobs WHERE deleted_at IS NULL AND status IN ('pending', 'running')",
    )
    .fetch_one(pool)
    .await
    .map_err(|err| err.to_string())?;
    Ok(count)
}
