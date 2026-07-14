use axum::{
    extract::{Path, Query, State},
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;

use crate::error::AppResult;
use crate::state::AppState;

use crate::server_delete_dns::{
    DeleteServerDnsRecordsRequest, DeleteServerDnsRecordsResponse, DeleteServerDomainsRequest,
    DeleteServerDomainsResponse, ServerDnsDeleteCandidate, ServerDomainDeleteCandidate,
};

use super::service::{
    boot_instance, delete_instance, delete_instance_dns_records, delete_instance_domains,
    get_instance_stats, get_instance_transfer, list_live_instances, list_managed_accounts,
    load_account_context, preview_instance_dns_deletions, preview_instance_domain_deletions,
    LinodeInstanceBootResponse, LinodeInstanceDeleteResponse, LinodeInstanceStatsSeries,
    LinodeInstanceTransferSummary, LinodeManagerAccount, LiveLinodeInstance,
};

#[derive(Debug, Deserialize)]
struct InstanceDnsQuery {
    ipv4: Option<String>,
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/linode-manager/accounts", get(list_accounts))
        .route(
            "/linode-manager/accounts/{account_id}/instances",
            get(list_instances),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/stats",
            get(instance_stats),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/transfer",
            get(instance_transfer),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/boot",
            post(boot_linode_instance),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/delete",
            post(delete_linode_instance),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-dns-preview",
            get(instance_delete_dns_preview),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-dns-records",
            post(instance_delete_dns_records),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-domain-preview",
            get(instance_delete_domain_preview),
        )
        .route(
            "/linode-manager/accounts/{account_id}/instances/{instance_id}/delete-domains",
            post(instance_delete_domains),
        )
}

async fn list_accounts(
    State(state): State<AppState>,
) -> AppResult<Json<Vec<LinodeManagerAccount>>> {
    let accounts = list_managed_accounts(&state.pool()).await?;
    Ok(Json(accounts))
}

async fn list_instances(
    State(state): State<AppState>,
    Path(account_id): Path<String>,
) -> AppResult<Json<Vec<LiveLinodeInstance>>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let instances = list_live_instances(&state.pool(), &ctx).await?;
    Ok(Json(instances))
}

async fn instance_stats(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
) -> AppResult<Json<LinodeInstanceStatsSeries>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let stats = get_instance_stats(&ctx, &instance_id).await?;
    Ok(Json(stats))
}

async fn instance_transfer(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
) -> AppResult<Json<LinodeInstanceTransferSummary>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let transfer = get_instance_transfer(&ctx, &instance_id).await?;
    Ok(Json(transfer))
}

async fn boot_linode_instance(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
) -> AppResult<Json<LinodeInstanceBootResponse>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let response = boot_instance(&state.pool(), &ctx, &instance_id).await?;
    Ok(Json(response))
}

async fn delete_linode_instance(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
) -> AppResult<Json<LinodeInstanceDeleteResponse>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let response = delete_instance(&state.pool(), &ctx, &instance_id).await?;
    Ok(Json(response))
}

async fn instance_delete_dns_preview(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
    Query(query): Query<InstanceDnsQuery>,
) -> AppResult<Json<Vec<ServerDnsDeleteCandidate>>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let ipv4 = query.ipv4.as_deref();
    let candidates = preview_instance_dns_deletions(&state.pool(), &ctx, &instance_id, ipv4).await?;
    Ok(Json(candidates))
}

async fn instance_delete_dns_records(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
    Query(query): Query<InstanceDnsQuery>,
    Json(request): Json<DeleteServerDnsRecordsRequest>,
) -> AppResult<Json<DeleteServerDnsRecordsResponse>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let ipv4 = query.ipv4.as_deref();
    let response =
        delete_instance_dns_records(&state.pool(), &ctx, &instance_id, ipv4, request).await?;
    Ok(Json(response))
}

async fn instance_delete_domain_preview(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
    Query(query): Query<InstanceDnsQuery>,
) -> AppResult<Json<Vec<ServerDomainDeleteCandidate>>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let ipv4 = query.ipv4.as_deref();
    let candidates =
        preview_instance_domain_deletions(&state.pool(), &ctx, &instance_id, ipv4).await?;
    Ok(Json(candidates))
}

async fn instance_delete_domains(
    State(state): State<AppState>,
    Path((account_id, instance_id)): Path<(String, String)>,
    Query(query): Query<InstanceDnsQuery>,
    Json(request): Json<DeleteServerDomainsRequest>,
) -> AppResult<Json<DeleteServerDomainsResponse>> {
    let ctx = load_account_context(&state.pool(), &account_id).await?;
    let ipv4 = query.ipv4.as_deref();
    let response = delete_instance_domains(&state.pool(), &ctx, &instance_id, ipv4, request).await?;
    Ok(Json(response))
}
