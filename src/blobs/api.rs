use axum::{
    body::Body,
    extract::{Multipart, Path, State},
    http::{header, HeaderMap, HeaderValue},
    routing::{get, post},
    Json, Router,
};

use serde::Serialize;

use crate::entities::blob::Blob;
use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::store::{self, StoredBlobInput};

#[derive(Debug, Serialize)]
pub struct UploadBlobResponse {
    pub blob: Blob,
    pub created: bool,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/blobs/upload", post(upload_blob))
        .route("/blobs/{id}/download", get(download_blob))
}

async fn upload_blob(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> AppResult<Json<UploadBlobResponse>> {
    let mut filename = String::from("upload.bin");
    let mut bytes: Option<Vec<u8>> = None;
    let mut mime_type: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|error| AppError::BadRequest(error.to_string()))?
    {
        let field_name = field.name().unwrap_or_default().to_string();
        if field_name != "file" && field_name != "blob" {
            continue;
        }

        filename = field
            .file_name()
            .map(ToString::to_string)
            .unwrap_or_else(|| filename.clone());
        mime_type = field.content_type().map(str::to_string);
        bytes = Some(
            field
                .bytes()
                .await
                .map_err(|error| AppError::BadRequest(error.to_string()))?
                .to_vec(),
        );
        break;
    }

    let bytes = bytes.ok_or_else(|| {
        AppError::BadRequest("multipart field `file` with blob content is required".to_string())
    })?;

    if bytes.is_empty() {
        return Err(AppError::BadRequest("uploaded blob is empty".to_string()));
    }

    let mime_type = mime_type
        .filter(|value| !value.trim().is_empty())
        .unwrap_or_else(|| store::guess_mime_type(&filename).to_string());

    let blob = store::store_new_blob(
        &state.pool(),
        StoredBlobInput {
            filename: &filename,
            mime_type: &mime_type,
            bytes: &bytes,
        },
    )
    .await?;

    Ok(Json(UploadBlobResponse {
        blob,
        created: true,
    }))
}

async fn download_blob(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<(HeaderMap, Body)> {
    let record = crate::entities::blob::find_by_id(&state.pool(), &id).await?;
    let bytes = store::read_blob_bytes(&state.pool(), &id).await?;

    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_str(&record.mime_type)
            .unwrap_or_else(|_| HeaderValue::from_static("application/octet-stream")),
    );
    headers.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&format!(
            "attachment; filename=\"{}\"",
            record.original_filename.replace('"', "_")
        ))
        .map_err(|error| AppError::BadRequest(error.to_string()))?,
    );

    Ok((headers, Body::from(bytes)))
}
