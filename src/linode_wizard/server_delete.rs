use sqlx::SqlitePool;
use utoipa::ToSchema;

use crate::entities::server::{self, UpdateServer};
use crate::error::{AppError, AppResult};
use crate::server_status;

use super::client::{is_linode_not_found, LinodeClient};
use super::preview::resolve_auth;

#[derive(Debug, Clone, serde::Serialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum ServerDeleteAction {
    Removed,
    MarkedDeleted,
}

#[derive(Debug, serde::Serialize, ToSchema)]
pub struct ServerDeleteResponse {
    pub server_id: String,
    pub action: ServerDeleteAction,
    pub status: String,
    pub still_deleting: bool,
}

pub async fn delete_server(pool: &SqlitePool, server_id: &str) -> AppResult<ServerDeleteResponse> {
    let server = server::find_by_id(pool, server_id).await?;

    if server.status == server_status::DELETED {
        return sync_server_delete_status(pool, server_id).await;
    }

    let linode_instance_id = server
        .linode_instance_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    let Some(linode_instance_id) = linode_instance_id else {
        server::delete(pool, server_id).await?;
        return Ok(ServerDeleteResponse {
            server_id: server_id.to_string(),
            action: ServerDeleteAction::Removed,
            status: server_status::DELETED.to_string(),
            still_deleting: false,
        });
    };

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

    if !client.instance_exists(instance_id).await? {
        server::delete(pool, server_id).await?;
        return Ok(ServerDeleteResponse {
            server_id: server_id.to_string(),
            action: ServerDeleteAction::Removed,
            status: server_status::DELETED.to_string(),
            still_deleting: false,
        });
    }

    match client.delete_instance(instance_id).await {
        Ok(()) => {}
        Err(error) if is_linode_not_found(&error) => {}
        Err(error) => return Err(error),
    }

    if !client.instance_exists(instance_id).await? {
        server::delete(pool, server_id).await?;
        return Ok(ServerDeleteResponse {
            server_id: server_id.to_string(),
            action: ServerDeleteAction::Removed,
            status: server_status::DELETED.to_string(),
            still_deleting: false,
        });
    }

    let updated = server::update(
        pool,
        server_id,
        UpdateServer {
            status: Some(server_status::DELETED.to_string()),
            ..Default::default()
        },
    )
    .await?;

    Ok(ServerDeleteResponse {
        server_id: updated.id,
        action: ServerDeleteAction::MarkedDeleted,
        status: updated.status,
        still_deleting: true,
    })
}

pub async fn sync_server_delete_status(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<ServerDeleteResponse> {
    let server = server::find_by_id(pool, server_id).await?;

    if server.status != server_status::DELETED {
        return Err(AppError::BadRequest(
            "Server is not in deleted status".to_string(),
        ));
    }

    let linode_instance_id = server
        .linode_instance_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    let Some(linode_instance_id) = linode_instance_id else {
        server::delete(pool, server_id).await?;
        return Ok(ServerDeleteResponse {
            server_id: server_id.to_string(),
            action: ServerDeleteAction::Removed,
            status: server_status::DELETED.to_string(),
            still_deleting: false,
        });
    };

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

    if !client.instance_exists(instance_id).await? {
        server::delete(pool, server_id).await?;
        return Ok(ServerDeleteResponse {
            server_id: server_id.to_string(),
            action: ServerDeleteAction::Removed,
            status: server_status::DELETED.to_string(),
            still_deleting: false,
        });
    }

    Ok(ServerDeleteResponse {
        server_id: server.id,
        action: ServerDeleteAction::MarkedDeleted,
        status: server.status,
        still_deleting: true,
    })
}
