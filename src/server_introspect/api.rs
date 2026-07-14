use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};

use serde::Deserialize;

use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::jobs::IntrospectJobResponse;
use super::runner::run_introspect_job;

#[derive(Debug, Deserialize)]
pub struct StartIntrospectRequest {
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
}

#[derive(Debug, serde::Serialize)]
pub struct StartIntrospectResponse {
    pub job_id: String,
    pub server_id: String,
    pub status: &'static str,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/servers/{id}/introspect",
            axum::routing::post(start_introspect),
        )
        .route("/introspect-jobs/{job_id}", get(get_introspect_job))
}

async fn start_introspect(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(req): Json<StartIntrospectRequest>,
) -> AppResult<Json<StartIntrospectResponse>> {
    let pool = state.pool();
    let exists = sqlx::query_scalar::<_, String>("SELECT id FROM servers WHERE id = ?")
        .bind(&id)
        .fetch_optional(&pool)
        .await?;

    if exists.is_none() {
        return Err(AppError::not_found("server", &id));
    }

    if req.password.is_none() && req.private_key.is_none() {
        return Err(AppError::BadRequest(
            "password or private_key is required for SSH introspection".to_string(),
        ));
    }

    let jobs = state.introspect_jobs().clone();
    let job_id = jobs.create_job(&id).await;
    let job_id_spawn = job_id.clone();
    let server_id = id.clone();

    tokio::spawn(run_introspect_job(
        pool,
        jobs,
        job_id_spawn,
        server_id.clone(),
        req.password,
        req.private_key,
    ));

    Ok(Json(StartIntrospectResponse {
        job_id,
        server_id: id,
        status: "pending",
    }))
}

async fn get_introspect_job(
    State(state): State<AppState>,
    Path(job_id): Path<String>,
) -> AppResult<Json<IntrospectJobResponse>> {
    let job = state
        .introspect_jobs()
        .get(&job_id)
        .await
        .ok_or_else(|| AppError::not_found("introspect job", job_id))?;

    Ok(Json(job))
}
