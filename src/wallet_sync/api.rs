use axum::{
    extract::{Path, State},
    routing::post,
    Json, Router,
};
use serde::Serialize;
use utoipa::ToSchema;

use crate::entities::wallet::{self, Wallet};
use crate::error::{AppError, AppResult};
use crate::state::AppState;
use crate::wallet_networks;
use crate::wallet_sync::service::{self, SyncWalletResult};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/wallets/{id}/sync", post(sync_wallet_handler))
        .route(
            "/people/{id}/ensure-wallet",
            post(ensure_person_wallet_handler),
        )
}

#[derive(Debug, Serialize, ToSchema)]
pub struct WalletSyncResponse {
    #[serde(flatten)]
    pub result: SyncWalletResult,
}

/// Import recent public transaction history for a wallet address.
#[utoipa::path(
    post,
    path = "/api/v1/wallets/{id}/sync",
    tag = "Wallets",
    params(("id" = String, Path, description = "Wallet ID")),
    responses(
        (status = 200, description = "Sync complete", body = WalletSyncResponse),
        (status = 400, description = "Bad request", body = crate::error::ErrorBody),
        (status = 404, description = "Not found", body = crate::error::ErrorBody),
    )
)]
async fn sync_wallet_handler(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<WalletSyncResponse>> {
    // Ensure wallet exists early for clearer 404.
    let _ = wallet::find_by_id(&state.pool(), &id).await?;
    let result = service::sync_wallet(&state.pool(), &id).await?;
    tracing::info!(
        wallet_id = %result.wallet_id,
        network = %result.network,
        imported = result.imported,
        "wallet history synced"
    );
    Ok(Json(WalletSyncResponse { result }))
}

#[derive(Debug, Serialize, ToSchema)]
pub struct EnsurePersonWalletResponse {
    pub linked: bool,
    pub wallet: Option<Wallet>,
    pub message: String,
}

/// Create/link a wallet from the person's primary wallet_network + wallet_address.
#[utoipa::path(
    post,
    path = "/api/v1/people/{id}/ensure-wallet",
    tag = "People",
    params(("id" = String, Path, description = "Person ID")),
    responses(
        (status = 200, description = "Wallet linked or skipped", body = EnsurePersonWalletResponse),
        (status = 400, description = "Bad request", body = crate::error::ErrorBody),
        (status = 404, description = "Not found", body = crate::error::ErrorBody),
    )
)]
async fn ensure_person_wallet_handler(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<EnsurePersonWalletResponse>> {
    let wallet = service::ensure_wallet_for_person(&state.pool(), &id).await?;
    let linked = wallet.is_some();
    Ok(Json(EnsurePersonWalletResponse {
        linked,
        wallet,
        message: if linked {
            "Wallet linked from person address".into()
        } else {
            "No wallet_network/wallet_address on person — skipped".into()
        },
    }))
}

/// Validate network + address when creating/updating wallets (used by entity hooks if needed).
#[allow(dead_code)]
pub async fn prepare_wallet_fields(network: &str, address: &str) -> AppResult<(String, String)> {
    let network = wallet_networks::validated(network)?;
    let address = address.trim().to_string();
    wallet_networks::validate_address_shape(&network, &address)?;
    Ok((network, address))
}

#[allow(dead_code)]
pub fn bad_request(message: impl Into<String>) -> AppError {
    AppError::BadRequest(message.into())
}
