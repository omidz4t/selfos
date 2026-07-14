use axum::{extract::State, routing::post, Json, Router};
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::AppResult;
use crate::exchange_rate_sync::service::{self, CryptoRateSyncResult};
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new().route(
        "/exchange-rates/sync-crypto",
        post(sync_crypto_rates_handler),
    )
}

#[derive(Debug, Serialize, ToSchema)]
pub struct SyncCryptoRatesResponse {
    #[serde(flatten)]
    pub result: CryptoRateSyncResult,
}

/// Pull live crypto→USD prices and upsert into exchange_rates.
#[utoipa::path(
    post,
    path = "/api/v1/exchange-rates/sync-crypto",
    tag = "Exchange Rates",
    responses(
        (status = 200, description = "Rates updated", body = SyncCryptoRatesResponse),
        (status = 400, description = "Bad request", body = crate::error::ErrorBody),
    )
)]
pub async fn sync_crypto_rates_handler(
    State(state): State<AppState>,
) -> AppResult<Json<SyncCryptoRatesResponse>> {
    let result = service::sync_crypto_usd_rates(&state.pool()).await?;
    tracing::info!(
        created = result.created,
        updated = result.updated,
        historical_created = result.historical_created,
        txs_repriced = result.txs_repriced,
        "crypto exchange rates synced"
    );
    Ok(Json(SyncCryptoRatesResponse { result }))
}
