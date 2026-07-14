use sqlx::SqlitePool;

use crate::dns_server_link::link_dns_for_hetzner_account_servers;
use crate::entities::server;
use crate::error::{AppError, AppResult};
use crate::ip_geolocation::fill_geolocation_for_hetzner_account_servers;
use crate::server_status;

use super::client::HetznerClient;
use super::preview::resolve_auth;
use super::servers::sync_servers_from_list;

#[derive(Debug, serde::Serialize)]
pub struct HetznerProvisionSyncResponse {
    pub server_id: String,
    pub status: String,
    pub hetzner_status: String,
    pub ipv4: Option<String>,
    pub still_provisioning: bool,
}

pub async fn sync_server_provision_status(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<HetznerProvisionSyncResponse> {
    let server = server::find_by_id(pool, server_id).await?;

    let hetzner_server_id = server
        .hetzner_server_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("This server is not linked to a Hetzner instance".to_string())
        })?;

    let hetzner_account_id = server
        .hetzner_account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("This server is not linked to a Hetzner account".to_string())
        })?;

    let instance_id: i64 = hetzner_server_id.parse().map_err(|_| {
        AppError::BadRequest(format!("Invalid hetzner_server_id `{hetzner_server_id}`"))
    })?;

    let auth = resolve_auth(pool, Some(hetzner_account_id), None).await?;
    let client = HetznerClient::new(auth);
    let hetzner_server = client.get_server(instance_id).await?;
    let hetzner_status = hetzner_server.status.clone();
    let pricing = client.pricing().await.ok();

    sync_servers_from_list(
        pool,
        hetzner_account_id,
        std::slice::from_ref(&hetzner_server),
        pricing.as_ref(),
        true,
    )
    .await
    .map_err(AppError::BadRequest)?;

    let _ = link_dns_for_hetzner_account_servers(pool, hetzner_account_id).await;
    let _ = fill_geolocation_for_hetzner_account_servers(pool, hetzner_account_id).await;

    let updated = server::find_by_id(pool, server_id).await?;
    let still_provisioning = updated.status == server_status::PROVISIONING;

    Ok(HetznerProvisionSyncResponse {
        server_id: updated.id,
        status: updated.status,
        hetzner_status,
        ipv4: updated.ipv4,
        still_provisioning,
    })
}
