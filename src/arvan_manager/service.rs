use std::collections::{HashMap, HashSet};

use serde::Serialize;
use sqlx::{Row, SqlitePool};
use utoipa::ToSchema;

use crate::arvan_wizard::client::{ipv6_address, ArvanClient, ArvanServer};
use crate::arvan_wizard::preview::resolve_auth;
use crate::error::{AppError, AppResult};
use crate::server_status;

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct ArvanManagerAccount {
    pub id: String,
    pub account_email: String,
    pub account_name: Option<String>,
    pub is_active: bool,
    pub linked_server_count: i64,
}

#[derive(Debug, Clone, Serialize, ToSchema)]
pub struct LiveArvanServer {
    pub id: String,
    pub label: String,
    pub status: String,
    pub region: String,
    pub server_type: Option<String>,
    pub ipv4: Option<String>,
    pub ipv6: Option<String>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub server_name: Option<String>,
}

#[derive(Debug, Clone)]
pub struct AccountContext {
    pub account: ArvanManagerAccount,
    pub client: ArvanClient,
}

pub async fn list_managed_accounts(pool: &SqlitePool) -> AppResult<Vec<ArvanManagerAccount>> {
    let rows = sqlx::query(
        "SELECT aa.id, aa.account_email, aa.account_name, aa.is_active,
                (SELECT COUNT(*) FROM servers s WHERE s.arvan_account_id = aa.id) AS linked_server_count
         FROM arvan_accounts aa
         WHERE aa.api_key IS NOT NULL
           AND TRIM(aa.api_key) != ''
         ORDER BY aa.account_email COLLATE NOCASE",
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .iter()
        .map(|row| ArvanManagerAccount {
            id: row.get("id"),
            account_email: row.get("account_email"),
            account_name: row.get("account_name"),
            is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")),
            linked_server_count: row.get("linked_server_count"),
        })
        .collect())
}

pub async fn load_account_context(
    pool: &SqlitePool,
    account_id: &str,
) -> AppResult<AccountContext> {
    let row = sqlx::query(
        "SELECT aa.id, aa.account_email, aa.account_name, aa.is_active,
                (SELECT COUNT(*) FROM servers s WHERE s.arvan_account_id = aa.id) AS linked_server_count
         FROM arvan_accounts aa
         WHERE aa.id = ?",
    )
    .bind(account_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::not_found("arvan account", account_id))?;

    let auth = resolve_auth(pool, Some(account_id), None).await?;
    let client = ArvanClient::new(auth)?;

    let account = ArvanManagerAccount {
        id: row.get("id"),
        account_email: row.get("account_email"),
        account_name: row.get("account_name"),
        is_active: crate::types::int_to_bool(row.get::<i64, _>("is_active")),
        linked_server_count: row.get("linked_server_count"),
    };

    Ok(AccountContext { account, client })
}

pub async fn list_live_servers(
    pool: &SqlitePool,
    ctx: &AccountContext,
) -> AppResult<Vec<LiveArvanServer>> {
    let servers = ctx.client.list_all_servers().await?;
    let linked_servers = load_linked_servers(pool, &ctx.account.id).await?;
    let api_ids: HashSet<String> = servers
        .iter()
        .map(|server| server.arvan_server_id.clone())
        .collect();

    let mut live: Vec<LiveArvanServer> = servers
        .iter()
        .map(|server| map_live_server(server, &linked_servers))
        .collect();

    for (remote_id, linked) in &linked_servers {
        if api_ids.contains(remote_id) {
            continue;
        }
        live.push(map_db_only_server(remote_id, linked));
    }

    live.sort_by(|left, right| {
        left.region
            .cmp(&right.region)
            .then_with(|| left.label.cmp(&right.label))
    });

    Ok(live)
}

#[derive(Debug, Clone)]
struct LinkedServer {
    id: String,
    name: String,
    status: String,
    region: Option<String>,
    server_type: Option<String>,
    ipv4: Option<String>,
    ipv6: Option<String>,
    os_name: Option<String>,
    os_version: Option<String>,
    cpu_cores: Option<i64>,
    ram_gb: Option<i64>,
}

async fn load_linked_servers(
    pool: &SqlitePool,
    arvan_account_id: &str,
) -> AppResult<HashMap<String, LinkedServer>> {
    let rows = sqlx::query(
        "SELECT id, name, arvan_server_id, status, region, server_type, ipv4, ipv6,
                os_name, os_version, cpu_cores, ram_gb
         FROM servers
         WHERE arvan_account_id = ?
           AND arvan_server_id IS NOT NULL
           AND TRIM(arvan_server_id) != ''
           AND status != ?",
    )
    .bind(arvan_account_id)
    .bind(server_status::DELETED)
    .fetch_all(pool)
    .await?;

    let mut map = HashMap::new();
    for row in rows {
        let remote_id: String = row.get("arvan_server_id");
        map.insert(
            remote_id,
            LinkedServer {
                id: row.get("id"),
                name: row.get("name"),
                status: row.get("status"),
                region: row.get("region"),
                server_type: row.get("server_type"),
                ipv4: row.get("ipv4"),
                ipv6: row.get("ipv6"),
                os_name: row.get("os_name"),
                os_version: row.get("os_version"),
                cpu_cores: row.get("cpu_cores"),
                ram_gb: row.get("ram_gb"),
            },
        );
    }

    Ok(map)
}

fn map_live_server(
    server: &ArvanServer,
    linked_servers: &HashMap<String, LinkedServer>,
) -> LiveArvanServer {
    let remote_id = server.arvan_server_id.clone();
    let ram_gb = server.ram_mb.map(|mb| (mb + 1023) / 1024);
    let linked = linked_servers.get(&remote_id);

    LiveArvanServer {
        id: remote_id,
        label: server.display_name.clone(),
        status: server_status::from_arvan(&server.status),
        region: server.region.clone(),
        server_type: server.server_type.clone(),
        ipv4: server.ipv4.clone(),
        ipv6: ipv6_address(server.ipv6.as_deref()),
        os_name: server.os_name.clone(),
        os_version: server.os_version.clone(),
        cpu_cores: server.cpu_cores,
        ram_gb,
        server_id: linked.map(|value| value.id.clone()),
        server_name: linked.map(|value| value.name.clone()),
    }
}

fn map_db_only_server(remote_id: &str, linked: &LinkedServer) -> LiveArvanServer {
    LiveArvanServer {
        id: remote_id.to_string(),
        label: linked.name.clone(),
        status: linked.status.clone(),
        region: linked
            .region
            .clone()
            .unwrap_or_else(|| "unknown".to_string()),
        server_type: linked.server_type.clone(),
        ipv4: linked.ipv4.clone(),
        ipv6: ipv6_address(linked.ipv6.as_deref()),
        os_name: linked.os_name.clone(),
        os_version: linked.os_version.clone(),
        cpu_cores: linked.cpu_cores,
        ram_gb: linked.ram_gb,
        server_id: Some(linked.id.clone()),
        server_name: Some(linked.name.clone()),
    }
}
