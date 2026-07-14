use axum::{
    body::Body,
    extract::{DefaultBodyLimit, Multipart, State},
    http::{header, HeaderMap, HeaderValue},
    routing::{get, post},
    Json, Router,
};

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::service::{database_info, export_database, import_database, wipe_database};

/// SQLite backups are often multi‑MB; Axum's default multipart limit is 2 MiB.
const DATABASE_IMPORT_BODY_LIMIT: usize = 512 * 1024 * 1024;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/database/info", get(database_info_handler))
        .route("/database/export", get(export_database_handler))
        .route(
            "/database/import",
            post(import_database_handler)
                .layer(DefaultBodyLimit::max(DATABASE_IMPORT_BODY_LIMIT)),
        )
        .route("/database/wipe", post(wipe_database_handler))
}

async fn database_info_handler(
    State(state): State<AppState>,
) -> AppResult<Json<super::service::DatabaseInfo>> {
    let info = database_info(state.database_url()).await?;
    Ok(Json(info))
}

async fn export_database_handler(State(state): State<AppState>) -> AppResult<(HeaderMap, Body)> {
    let (filename, bytes) = export_database(&state.pool(), state.database_url()).await?;

    let mut headers = HeaderMap::new();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/octet-stream"),
    );
    headers.insert(
        header::CONTENT_DISPOSITION,
        HeaderValue::from_str(&format!(
            "attachment; filename=\"{}\"",
            filename.replace('"', "_")
        ))
        .map_err(|error| AppError::BadRequest(error.to_string()))?,
    );

    Ok((headers, Body::from(bytes)))
}

async fn import_database_handler(
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> AppResult<Json<super::service::ImportDatabaseResult>> {
    let mut filename = String::from("import.db");
    let mut bytes: Option<Vec<u8>> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|error| {
            AppError::BadRequest(format!(
                "failed to read multipart upload (is the file under 512 MiB?): {error}"
            ))
        })?
    {
        let field_name = field.name().unwrap_or_default();
        if field_name != "file" && field_name != "database" {
            continue;
        }

        filename = field
            .file_name()
            .map(ToString::to_string)
            .unwrap_or_else(|| filename.clone());
        bytes = Some(
            field
                .bytes()
                .await
                .map_err(|error| {
                    AppError::BadRequest(format!(
                        "failed to buffer uploaded database file: {error}"
                    ))
                })?
                .to_vec(),
        );
        break;
    }

    let bytes = bytes.ok_or_else(|| {
        AppError::BadRequest("multipart field `file` with database content is required".into())
    })?;

    if bytes.is_empty() {
        return Err(AppError::BadRequest(
            "uploaded database file is empty".into(),
        ));
    }

    // Clone the pool handle (Arc) so we can drop the read lock before close/replace.
    let pool = state.pool();
    let result = import_database(&pool, state.database_url(), &bytes).await?;

    // Hot-reload: open the newly written file and swap it into AppState so the UI
    // keeps working without a manual backend restart.
    let new_pool = crate::db::connect(state.database_url())
        .await
        .map_err(|error| {
            AppError::BadRequest(format!(
                "database file was written (backup at {}) but reconnect failed: {error}. \
                 Restart the SelfOS backend.",
                result.backup_path
            ))
        })?;
    // import_database already closed `pool`; replace_pool swaps + closes whatever is stored.
    state.replace_pool(new_pool).await;

    tracing::warn!(
        backup_path = %result.backup_path,
        uploaded_filename = %filename,
        "database imported and pool reconnected"
    );
    Ok(Json(result))
}

async fn wipe_database_handler(
    State(state): State<AppState>,
) -> AppResult<Json<super::service::WipeDatabaseResult>> {
    let result = wipe_database(&state.pool(), state.database_url()).await?;
    tracing::warn!(
        backup_path = %result.backup_path,
        tables_cleared = result.tables_cleared,
        rows_deleted = result.rows_deleted,
        "database wiped (local SelfOS data only; remote resources untouched)"
    );
    Ok(Json(result))
}
