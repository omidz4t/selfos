use axum::{
    extract::{Path, State},
    routing::post,
    Json, Router,
};

use crate::entities::provider::{self, Provider};
use crate::entities::website::{self, Website};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

use super::fetch;

#[derive(Debug, serde::Serialize)]
pub struct FetchProviderInfoResponse {
    pub provider: Provider,
}

#[derive(Debug, serde::Serialize)]
pub struct FetchWebsiteInfoResponse {
    pub website: Website,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/providers/{id}/fetch-info", post(fetch_provider_info))
        .route("/websites/{id}/fetch-info", post(fetch_website_info))
}

async fn fetch_provider_info(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<FetchProviderInfoResponse>> {
    let pool = state.pool();
    let existing = provider::find_by_id(&pool, &id).await?;

    let seed_url = existing
        .website
        .as_deref()
        .or(existing.api_base_url.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(
                "Provider needs a website or API base URL to fetch info".to_string(),
            )
        })?;

    let info = fetch::fetch_website_info(seed_url).await?;
    let mut update = provider::UpdateProvider::default();
    if let Some(favicon) = info.favicon {
        update.favicon = Some(favicon);
    }
    if let Some(site_title) = info.site_title {
        update.site_title = Some(site_title);
    }
    if let Some(site_description) = info.site_description {
        update.site_description = Some(site_description);
    }
    if let Some(website) = info.website {
        update.website = Some(website);
    }

    let updated = provider::update(&pool, &id, update).await?;

    Ok(Json(FetchProviderInfoResponse { provider: updated }))
}

async fn fetch_website_info(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<FetchWebsiteInfoResponse>> {
    let pool = state.pool();
    let existing = website::find_by_id(&pool, &id).await?;

    let seed_url = existing
        .url
        .as_deref()
        .or(existing.api_base_url.as_deref())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("Website needs a URL or API base URL to fetch favicon".to_string())
        })?;

    let info = fetch::fetch_website_info(seed_url).await?;
    let mut update = website::UpdateWebsite::default();
    if let Some(favicon) = info.favicon {
        update.favicon = Some(favicon);
    }
    if existing
        .url
        .as_deref()
        .map(str::trim)
        .is_none_or(str::is_empty)
    {
        if let Some(url) = info.website {
            update.url = Some(url);
        }
    }

    let updated = website::update(&pool, &id, update).await?;

    Ok(Json(FetchWebsiteInfoResponse { website: updated }))
}
