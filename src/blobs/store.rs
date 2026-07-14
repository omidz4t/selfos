//! Persist uploaded blobs under `data/blobs/` and track them in SQLite.

use std::path::{Path, PathBuf};

use sha2::{Digest, Sha256};
use sqlx::SqlitePool;

use crate::entities::blob::{self, Blob, UpdateBlob};
use crate::entities::blob_reference::{
    self, BlobReference, CreateBlobReference, UpdateBlobReference,
};
use crate::error::{AppError, AppResult};
use crate::ids;
use crate::types;

const DATA_ROOT: &str = "data/blobs";

#[derive(Debug, Clone)]
pub struct StoredBlobInput<'a> {
    pub filename: &'a str,
    pub mime_type: &'a str,
    pub bytes: &'a [u8],
}

pub async fn store_new_blob(pool: &SqlitePool, input: StoredBlobInput<'_>) -> AppResult<Blob> {
    let id = ids::generate(pool, "blobs").await?;
    let storage_path =
        write_bytes_to_disk(&id, input.filename, input.bytes).map_err(AppError::BadRequest)?;
    insert_blob_row(
        pool,
        &id,
        &storage_path,
        input.filename,
        input.mime_type,
        input.bytes,
    )
    .await
}

pub async fn replace_blob_bytes(
    pool: &SqlitePool,
    blob_id: &str,
    input: StoredBlobInput<'_>,
) -> AppResult<Blob> {
    let existing = blob::find_by_id(pool, blob_id).await?;
    let storage_path =
        write_bytes_to_disk(blob_id, input.filename, input.bytes).map_err(AppError::BadRequest)?;

    if existing.storage_path != storage_path {
        let _ = std::fs::remove_file(&existing.storage_path);
    }

    blob::update(
        pool,
        blob_id,
        UpdateBlob {
            storage_path: Some(storage_path),
            original_filename: Some(sanitize_filename(input.filename)),
            mime_type: Some(input.mime_type.to_string()),
            size_bytes: Some(
                i64::try_from(input.bytes.len())
                    .map_err(|error| AppError::BadRequest(format!("blob is too large: {error}")))?,
            ),
            sha256: Some(sha256_hex(input.bytes)),
        },
    )
    .await
}

pub async fn attach_blob_reference(
    pool: &SqlitePool,
    blob_id: &str,
    reference_type: &str,
    reference_id: &str,
    role: &str,
) -> AppResult<BlobReference> {
    let existing: Option<String> = sqlx::query_scalar(
        "SELECT id FROM blob_references
         WHERE reference_type = ? AND reference_id = ? AND role = ?",
    )
    .bind(reference_type)
    .bind(reference_id)
    .bind(role)
    .fetch_optional(pool)
    .await?;

    if let Some(existing_id) = existing {
        return blob_reference::update(
            pool,
            &existing_id,
            UpdateBlobReference {
                blob_id: Some(blob_id.to_string()),
                reference_type: Some(reference_type.to_string()),
                reference_id: Some(reference_id.to_string()),
                role: Some(role.to_string()),
            },
        )
        .await;
    }

    blob_reference::create(
        pool,
        CreateBlobReference {
            blob_id: blob_id.to_string(),
            reference_type: reference_type.to_string(),
            reference_id: reference_id.to_string(),
            role: Some(role.to_string()),
        },
    )
    .await
}

pub async fn read_blob_bytes(pool: &SqlitePool, blob_id: &str) -> AppResult<Vec<u8>> {
    let record = blob::find_by_id(pool, blob_id).await?;
    std::fs::read(&record.storage_path).map_err(|error| {
        AppError::BadRequest(format!(
            "stored blob missing on disk for {}: {error}",
            record.id
        ))
    })
}

pub fn guess_mime_type(filename: &str) -> &'static str {
    let lower = filename.to_ascii_lowercase();
    if lower.ends_with(".pdf") {
        "application/pdf"
    } else if lower.ends_with(".png") {
        "image/png"
    } else if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        "image/jpeg"
    } else if lower.ends_with(".json") {
        "application/json"
    } else if lower.ends_with(".txt") {
        "text/plain"
    } else {
        "application/octet-stream"
    }
}

async fn insert_blob_row(
    pool: &SqlitePool,
    id: &str,
    storage_path: &str,
    filename: &str,
    mime_type: &str,
    bytes: &[u8],
) -> AppResult<Blob> {
    let size_bytes = i64::try_from(bytes.len())
        .map_err(|error| AppError::BadRequest(format!("blob is too large: {error}")))?;
    let now = types::now();

    sqlx::query(
        "INSERT INTO blobs (id, storage_path, original_filename, mime_type, size_bytes, sha256, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(id)
    .bind(storage_path)
    .bind(sanitize_filename(filename))
    .bind(mime_type)
    .bind(size_bytes)
    .bind(sha256_hex(bytes))
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await?;

    blob::find_by_id(pool, id).await
}

fn write_bytes_to_disk(blob_id: &str, filename: &str, bytes: &[u8]) -> Result<String, String> {
    let safe_name = sanitize_filename(filename);
    let dir = PathBuf::from(DATA_ROOT).join(blob_id);
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    let path = dir.join(&safe_name);
    std::fs::write(&path, bytes).map_err(|error| error.to_string())?;
    Ok(path_to_string(&path))
}

fn path_to_string(path: &Path) -> String {
    path.to_string_lossy().into_owned()
}

fn sanitize_filename(filename: &str) -> String {
    let base = Path::new(filename)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("file.bin");
    base.chars()
        .map(|ch| {
            if ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_') {
                ch
            } else {
                '_'
            }
        })
        .collect()
}

fn sha256_hex(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}
