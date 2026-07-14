use axum::{
    extract::{Query, State},
    routing::get,
    Json, Router,
};
use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{search, GlobalSearchResponse};

#[derive(Debug, Deserialize)]
pub struct GlobalSearchQuery {
    #[serde(default)]
    pub q: String,
}

pub fn routes() -> Router<AppState> {
    Router::new().route("/search", get(global_search))
}

/// Search servers, domains, websites, projects, and people by free text.
#[utoipa::path(
    get,
    path = "/api/v1/search",
    tag = "Search",
    params(
        ("q" = String, Query, description = "Free-text search query"),
    ),
    responses(
        (status = 200, description = "Search hits grouped by entity kind", body = GlobalSearchResponse),
        (status = 400, description = "Missing or invalid query"),
    )
)]
pub(crate) async fn global_search(
    State(state): State<AppState>,
    Query(query): Query<GlobalSearchQuery>,
) -> AppResult<Json<GlobalSearchResponse>> {
    let pool = state.pool();
    let response = search(&pool, &query.q).await?;
    Ok(Json(response))
}
