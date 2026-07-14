use axum::{
    extract::{Path, State},
    routing::get,
    Json, Router,
};
use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    create_live_record, create_live_record_for_server, delete_live_record,
    list_live_records_enriched, list_managed_domains, load_domain_context, update_live_record,
    CreateLiveDnsRecordResult, DnsManagerDomain, LiveDnsRecord, LiveRecordInput,
};

#[derive(Debug, Deserialize)]
pub struct UpsertDnsRecordRequest {
    pub record_type: String,
    pub host: String,
    pub content: String,
    pub ttl: i64,
    #[serde(default)]
    pub proxied: Option<bool>,
    #[serde(default)]
    pub priority: Option<i64>,
    #[serde(default)]
    pub server_id: Option<String>,
}

fn live_record_input_from_request(req: &UpsertDnsRecordRequest) -> LiveRecordInput {
    LiveRecordInput {
        record_type: req.record_type.clone(),
        host: req.host.clone(),
        content: req.content.clone(),
        ttl: req.ttl,
        proxied: req.proxied,
        priority: req.priority,
    }
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/cloudflare-dns/domains", get(list_domains))
        .route(
            "/cloudflare-dns/domains/{domain_id}/records",
            get(list_records).post(create_record),
        )
        .route(
            "/cloudflare-dns/domains/{domain_id}/records/{record_id}",
            axum::routing::patch(update_record).delete(delete_record),
        )
}

async fn list_domains(State(state): State<AppState>) -> AppResult<Json<Vec<DnsManagerDomain>>> {
    let domains = list_managed_domains(&state.pool()).await?;
    Ok(Json(domains))
}

async fn list_records(
    State(state): State<AppState>,
    Path(domain_id): Path<String>,
) -> AppResult<Json<Vec<LiveDnsRecord>>> {
    let ctx = load_domain_context(&state.pool(), &domain_id).await?;
    let records = list_live_records_enriched(&state.pool(), &ctx).await?;
    Ok(Json(records))
}

async fn create_record(
    State(state): State<AppState>,
    Path(domain_id): Path<String>,
    Json(req): Json<UpsertDnsRecordRequest>,
) -> AppResult<Json<CreateLiveDnsRecordResult>> {
    let ctx = load_domain_context(&state.pool(), &domain_id).await?;
    if let Some(server_id) = req
        .server_id
        .as_ref()
        .map(|value| value.trim())
        .filter(|value| !value.is_empty())
    {
        let result = create_live_record_for_server(
            &state.pool(),
            &ctx,
            server_id,
            live_record_input_from_request(&req),
        )
        .await?;
        return Ok(Json(result));
    }

    let record = create_live_record(&ctx, live_record_input_from_request(&req)).await?;
    Ok(Json(CreateLiveDnsRecordResult {
        record,
        selfos_record_id: None,
    }))
}

async fn update_record(
    State(state): State<AppState>,
    Path((domain_id, record_id)): Path<(String, String)>,
    Json(req): Json<UpsertDnsRecordRequest>,
) -> AppResult<Json<LiveDnsRecord>> {
    let ctx = load_domain_context(&state.pool(), &domain_id).await?;
    let record = update_live_record(&ctx, &record_id, live_record_input_from_request(&req)).await?;
    Ok(Json(record))
}

async fn delete_record(
    State(state): State<AppState>,
    Path((domain_id, record_id)): Path<(String, String)>,
) -> AppResult<Json<serde_json::Value>> {
    let ctx = load_domain_context(&state.pool(), &domain_id).await?;
    delete_live_record(&ctx, &record_id).await?;
    Ok(Json(serde_json::json!({ "deleted": true })))
}
