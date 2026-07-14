use axum::{
    extract::State,
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    ensure_me_person, generate_me_ssh_key, import_local_ssh_keys, GeneratedSshKey, ImportedLocalKey,
};

#[derive(Debug, Serialize)]
pub struct MePersonResponse {
    pub person_id: String,
    pub person_name: String,
}

#[derive(Debug, Serialize)]
pub struct SyncMeLocalKeysResponse {
    pub person_id: String,
    pub person_name: String,
    pub keys: Vec<ImportedLocalKey>,
}

#[derive(Debug, Deserialize)]
pub struct GenerateMeSshKeyRequest {
    #[serde(default)]
    pub key_name: Option<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/me", get(get_me_person))
        .route("/me/sync-local-keys", post(sync_me_local_keys))
        .route("/me/generate-ssh-key", post(generate_me_ssh_key_handler))
}

async fn get_me_person(State(state): State<AppState>) -> AppResult<Json<MePersonResponse>> {
    let pool = state.pool();
    let me = ensure_me_person(&pool).await?;
    Ok(Json(MePersonResponse {
        person_id: me.id,
        person_name: me.full_name,
    }))
}

async fn sync_me_local_keys(
    State(state): State<AppState>,
) -> AppResult<Json<SyncMeLocalKeysResponse>> {
    let pool = state.pool();
    let me = ensure_me_person(&pool).await?;
    let keys = import_local_ssh_keys(&pool, &me.id).await?;

    Ok(Json(SyncMeLocalKeysResponse {
        person_id: me.id,
        person_name: me.full_name,
        keys,
    }))
}

async fn generate_me_ssh_key_handler(
    State(state): State<AppState>,
    Json(body): Json<GenerateMeSshKeyRequest>,
) -> AppResult<Json<GeneratedSshKey>> {
    let pool = state.pool();
    let key = generate_me_ssh_key(
        &pool,
        body.key_name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty()),
    )
    .await?;
    Ok(Json(key))
}
