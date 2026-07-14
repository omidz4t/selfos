use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    list_live_servers, list_managed_accounts, load_account_context, ArvanManagerAccount,
    LiveArvanServer,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/arvan-manager/accounts", get(list_accounts))
        .route(
            "/arvan-manager/accounts/{account_id}/servers",
            get(list_servers),
        )
}

async fn list_accounts(State(state): State<AppState>) -> AppResult<Json<Vec<ArvanManagerAccount>>> {
    let accounts = list_managed_accounts(&state.pool()).await?;
    Ok(Json(accounts))
}

async fn list_servers(
    State(state): State<AppState>,
    Path(account_id): Path<String>,
) -> AppResult<Json<Vec<LiveArvanServer>>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let servers = list_live_servers(&state.pool(), &ctx).await?;
    Ok(Json(servers))
}
