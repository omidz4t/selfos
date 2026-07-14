use axum::{
    body::Body,
    extract::{Path, Query, State},
    http::{header, StatusCode},
    response::Response,
    routing::get,
    Json, Router,
};
use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::store::{count_active_jobs, get_job, list_jobs, read_log_archive_blob};
use super::types::BackgroundJobResponse;

#[derive(Debug, Deserialize)]
pub struct ListBackgroundJobsQuery {
    #[serde(default = "default_limit")]
    pub limit: i64,
}

fn default_limit() -> i64 {
    50
}

#[derive(Debug, serde::Serialize)]
pub struct BackgroundJobsListResponse {
    pub jobs: Vec<BackgroundJobResponse>,
    pub active_count: i64,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/background-jobs", get(list_background_jobs))
        .route("/background-jobs/{job_id}", get(get_background_job))
        .route(
            "/background-jobs/{job_id}/logs/download",
            get(download_job_logs),
        )
}

async fn list_background_jobs(
    State(state): State<AppState>,
    Query(query): Query<ListBackgroundJobsQuery>,
) -> AppResult<Json<BackgroundJobsListResponse>> {
    let pool = state.pool();
    let limit = query.limit.clamp(1, 200);
    let jobs = list_jobs(&pool, limit).await.map_err(AppError::BadRequest)?;
    let active_count = count_active_jobs(&pool)
        .await
        .map_err(AppError::BadRequest)?;
    Ok(Json(BackgroundJobsListResponse { jobs, active_count }))
}

async fn get_background_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<BackgroundJobResponse>> {
    let job = get_job(&state.pool(), &job_id)
        .await
        .map_err(AppError::BadRequest)?
        .ok_or_else(|| AppError::not_found("background job", job_id))?;
    Ok(Json(job))
}

async fn download_job_logs(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Response> {
    let blob = read_log_archive_blob(&state.pool(), &job_id)
        .await
        .map_err(AppError::BadRequest)?
        .ok_or_else(|| AppError::not_found("job log archive", job_id.clone()))?;

    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/gzip")
        .header(
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"{job_id}.tar.gz\""),
        )
        .body(Body::from(blob))
        .map_err(|err| AppError::BadRequest(err.to_string()))
}
