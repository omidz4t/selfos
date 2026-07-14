use sqlx::SqlitePool;

use crate::entities::server::{self, UpdateServer};
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::LinodeClient;
use super::preview::resolve_auth;

#[derive(Debug, serde::Serialize)]
pub struct ServerShutdownResponse {
    pub server_id: String,
    pub status: String,
    pub linode_instance_id: String,
}

pub async fn shutdown_server(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<ServerShutdownResponse> {
    let server = server::find_by_id(pool, server_id).await?;

    if server.status == server_status::DELETED {
        return Err(AppError::BadRequest(
            "Deleted servers cannot be shut down".to_string(),
        ));
    }

    if server.status == server_status::SHUTDOWN {
        return Err(AppError::BadRequest(
            "Server is already shut down".to_string(),
        ));
    }

    let linode_instance_id = server
        .linode_instance_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(
                "Only Linode-linked servers can be shut down from SelfOS".to_string(),
            )
        })?;

    let linode_account_id = server
        .linode_account_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| {
            AppError::BadRequest(
                "This server is linked to Linode but has no Linode account".to_string(),
            )
        })?;

    let instance_id: i64 = linode_instance_id.parse().map_err(|_| {
        AppError::BadRequest(format!("Invalid linode_instance_id `{linode_instance_id}`"))
    })?;

    let auth = resolve_auth(pool, Some(linode_account_id), None).await?;
    let client = LinodeClient::new(auth);

    client.shutdown_instance(instance_id).await?;

    let linode_status = client
        .get_instance(instance_id)
        .await
        .map(|instance| server_status::from_linode(&instance.status))
        .unwrap_or_else(|_| server_status::SHUTDOWN.to_string());

    let next_status = if linode_status == server_status::ACTIVE {
        server_status::SHUTDOWN.to_string()
    } else {
        linode_status
    };

    let updated = server::update(
        pool,
        server_id,
        UpdateServer {
            status: Some(next_status.clone()),
            ..Default::default()
        },
    )
    .await?;

    Ok(ServerShutdownResponse {
        server_id: updated.id,
        status: updated.status,
        linode_instance_id: linode_instance_id.to_string(),
    })
}
