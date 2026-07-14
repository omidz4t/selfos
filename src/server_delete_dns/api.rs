use axum::{
    extract::{Path, State},
    routing::{get, post},
    Json, Router,
};

use crate::error::AppResult;
use crate::state::AppState;

use super::service::{
    delete_server_dns_records, delete_server_domains, preview_server_dns_deletions,
    preview_server_domain_deletions, DeleteServerDnsRecordsRequest, DeleteServerDnsRecordsResponse,
    DeleteServerDomainsRequest, DeleteServerDomainsResponse, ServerDnsDeleteCandidate,
    ServerDomainDeleteCandidate,
};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            "/servers/{id}/delete-dns-preview",
            get(preview_server_dns_delete),
        )
        .route(
            "/servers/{id}/delete-dns-records",
            post(delete_server_dns_delete),
        )
        .route(
            "/servers/{id}/delete-domain-preview",
            get(preview_server_domain_delete),
        )
        .route(
            "/servers/{id}/delete-domains",
            post(delete_server_domain_delete),
        )
}

async fn preview_server_dns_delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<ServerDnsDeleteCandidate>>> {
    let candidates = preview_server_dns_deletions(&state.pool(), &id).await?;
    Ok(Json(candidates))
}

async fn delete_server_dns_delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(request): Json<DeleteServerDnsRecordsRequest>,
) -> AppResult<Json<DeleteServerDnsRecordsResponse>> {
    let response = delete_server_dns_records(&state.pool(), &id, request).await?;
    Ok(Json(response))
}

async fn preview_server_domain_delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> AppResult<Json<Vec<ServerDomainDeleteCandidate>>> {
    let candidates = preview_server_domain_deletions(&state.pool(), &id).await?;
    Ok(Json(candidates))
}

async fn delete_server_domain_delete(
    State(state): State<AppState>,
    Path(id): Path<String>,
    Json(request): Json<DeleteServerDomainsRequest>,
) -> AppResult<Json<DeleteServerDomainsResponse>> {
    let response = delete_server_domains(&state.pool(), &id, request).await?;
    Ok(Json(response))
}
