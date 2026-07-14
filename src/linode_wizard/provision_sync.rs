use sqlx::SqlitePool;

use crate::dns_server_link::link_dns_for_linode_account_servers;
use crate::entities::server;
use crate::error::{AppError, AppResult};
use crate::ip_geolocation::fill_geolocation_for_linode_account_servers;
use crate::server_status;

use super::client::LinodeClient;
use super::preview::resolve_auth;
use super::servers::sync_servers_from_instances;

#[derive(Debug, serde::Serialize)]
pub struct LinodeProvisionSyncResponse {
    pub server_id: String,
    pub status: String,
    pub linode_status: String,
    pub ipv4: Option<String>,
    pub still_provisioning: bool,
}

pub async fn sync_server_provision_status(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<LinodeProvisionSyncResponse> {
    let server = server::find_by_id(pool, server_id).await?;

    let linode_instance_id = server
        .linode_instance_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("This server is not linked to a Linode instance".to_string())
        })?;

    let linode_account_id = server
        .linode_account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest("This server is not linked to a Linode account".to_string())
        })?;

    let instance_id: i64 = linode_instance_id.parse().map_err(|_| {
        AppError::BadRequest(format!("Invalid linode_instance_id `{linode_instance_id}`"))
    })?;

    let auth = resolve_auth(pool, Some(linode_account_id), None).await?;
    let client = LinodeClient::new(auth);
    let instance = client.get_instance(instance_id).await?;
    let linode_status = instance.status.clone();

    sync_servers_from_instances(
        pool,
        linode_account_id,
        std::slice::from_ref(&instance),
        true,
    )
    .await
    .map_err(AppError::BadRequest)?;

    let _ = link_dns_for_linode_account_servers(pool, linode_account_id).await;
    let _ = fill_geolocation_for_linode_account_servers(pool, linode_account_id).await;

    let updated = server::find_by_id(pool, server_id).await?;
    let still_provisioning = updated.status == server_status::PROVISIONING;

    Ok(LinodeProvisionSyncResponse {
        server_id: updated.id,
        status: updated.status,
        linode_status,
        ipv4: updated.ipv4,
        still_provisioning,
    })
}
