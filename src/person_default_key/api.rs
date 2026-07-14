use axum::{
    extract::{Path, State},
    routing::patch,
    Json, Router,
};
use serde::Deserialize;

use crate::entities::person::Person;
use crate::error::AppResult;
use crate::state::AppState;

use super::service::set_person_default_key;

#[derive(Debug, Deserialize)]
pub struct SetPersonDefaultKeyRequest {
    pub key_id: Option<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new().route(
        "/people/{person_id}/default-key",
        patch(set_default_key_handler),
    )
}

async fn set_default_key_handler(
    State(state): State<AppState>,
    Path(person_id): Path<String>,
    Json(body): Json<SetPersonDefaultKeyRequest>,
) -> AppResult<Json<Person>> {
    let pool = state.pool();
    let person = set_person_default_key(&pool, &person_id, body.key_id.as_deref()).await?;
    Ok(Json(person))
}
