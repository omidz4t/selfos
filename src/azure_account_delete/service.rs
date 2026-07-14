use serde::Serialize;
use sqlx::{Row, Sqlite, SqlitePool, Transaction};

use crate::entities::azure_account;
use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize)]
pub struct DeletePreviewItem {
    pub entity_type: String,
    pub section_id: Option<String>,
    pub id: String,
    pub label: String,
    pub detail: Option<String>,
    pub action: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct DeletePreviewSummary {
    pub azure_account: usize,
    pub servers: usize,
    pub server_access: usize,
    pub server_services: usize,
    pub server_service_accounts: usize,
    pub server_systemd_units: usize,
    pub server_invoices: usize,
    pub server_activities: usize,
    pub server_projects: usize,
    pub dns_records: usize,
    pub tag_assignments: usize,
    pub total_rows: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct AzureAccountDeletePreview {
    pub account_id: String,
    pub account_label: String,
    pub cascade: bool,
    pub items: Vec<DeletePreviewItem>,
    pub summary: DeletePreviewSummary,
}

pub async fn preview_azure_account_delete(
    pool: &SqlitePool,
    account_id: &str,
    cascade: bool,
) -> AppResult<AzureAccountDeletePreview> {
    let account = azure_account::find_by_id(pool, account_id).await?;
    let account_label = account.account_email.clone();

    let server_rows =
        sqlx::query("SELECT id, name, hostname, ipv4 FROM servers WHERE azure_account_id = ?")
            .bind(account_id)
            .fetch_all(pool)
            .await?;
    let server_ids: Vec<String> = server_rows.iter().map(|row| row.get("id")).collect();

    let mut items = vec![DeletePreviewItem {
        entity_type: "Azure account".to_string(),
        section_id: Some("azure-accounts".to_string()),
        id: account.id.clone(),
        label: account_label.clone(),
        detail: account
            .account_name
            .filter(|value| !value.trim().is_empty())
            .map(|value| format!("Account {value}")),
        action: "delete".to_string(),
    }];

    let mut summary = DeletePreviewSummary {
        azure_account: 1,
        servers: server_rows.len(),
        server_access: 0,
        server_services: 0,
        server_service_accounts: 0,
        server_systemd_units: 0,
        server_invoices: 0,
        server_activities: 0,
        server_projects: 0,
        dns_records: 0,
        tag_assignments: 0,
        total_rows: 1,
    };

    let server_action = if cascade { "delete" } else { "unlink" };

    for row in &server_rows {
        let id: String = row.get("id");
        let name: String = row.get("name");
        let hostname: Option<String> = row.get("hostname");
        let ipv4: Option<String> = row.get("ipv4");
        let detail = hostname
            .filter(|value| !value.trim().is_empty())
            .or(ipv4.filter(|value| !value.trim().is_empty()));
        items.push(DeletePreviewItem {
            entity_type: "Server".to_string(),
            section_id: Some("servers".to_string()),
            id,
            label: name,
            detail,
            action: server_action.to_string(),
        });
    }

    if !server_ids.is_empty() {
        summary.server_access = count_server_children(pool, "server_access", &server_ids).await?;
        summary.server_services =
            count_server_children(pool, "server_services", &server_ids).await?;
        summary.server_service_accounts = count_server_service_accounts(pool, &server_ids).await?;
        summary.server_systemd_units =
            count_server_children(pool, "server_systemd_units", &server_ids).await?;
        summary.server_invoices =
            count_server_children(pool, "server_invoices", &server_ids).await?;
        summary.server_activities =
            count_server_children(pool, "server_activities", &server_ids).await?;
        summary.server_projects = count_server_projects(pool, &server_ids).await?;
        summary.dns_records = count_dns_records(pool, &server_ids).await?;

        if cascade {
            append_child_items(
                &mut items,
                pool,
                &server_ids,
                "server_access",
                "Server access",
                Some("server-access"),
                |row| {
                    let username: Option<String> = row.get("username");
                    let access_method: String = row.get("access_method");
                    let server_name: String = row.get("server_name");
                    let user = username
                        .filter(|value| !value.trim().is_empty())
                        .unwrap_or_else(|| "—".to_string());
                    format!("{user} · {access_method} · {server_name}")
                },
            )
            .await?;

            append_child_items(
                &mut items,
                pool,
                &server_ids,
                "server_services",
                "Server service",
                Some("server-services"),
                |row| {
                    let service_name: Option<String> = row.get("service_name");
                    let server_name: String = row.get("server_name");
                    service_name
                        .filter(|value| !value.trim().is_empty())
                        .map(|value| format!("{value} · {server_name}"))
                        .unwrap_or(server_name)
                },
            )
            .await?;

            append_server_service_account_items(&mut items, pool, &server_ids).await?;

            append_child_items(
                &mut items,
                pool,
                &server_ids,
                "server_systemd_units",
                "Systemd unit",
                Some("server-systemd-units"),
                |row| {
                    let unit_name: String = row.get("unit_name");
                    let server_name: String = row.get("server_name");
                    format!("{unit_name} · {server_name}")
                },
            )
            .await?;

            append_child_items(
                &mut items,
                pool,
                &server_ids,
                "server_invoices",
                "Server invoice",
                Some("server-invoices"),
                |row| {
                    let amount: f64 = row.get("amount");
                    let currency: String = row.get("currency");
                    let server_name: String = row.get("server_name");
                    format!("{amount} {currency} · {server_name}")
                },
            )
            .await?;

            append_child_items(
                &mut items,
                pool,
                &server_ids,
                "server_activities",
                "Server activity",
                Some("server-activities"),
                |row| {
                    let action_type: String = row.get("action_type");
                    let server_name: String = row.get("server_name");
                    format!("{action_type} · {server_name}")
                },
            )
            .await?;

            append_server_project_items(&mut items, pool, &server_ids).await?;

            if summary.dns_records > 0 {
                append_dns_unlink_items(&mut items, pool, &server_ids).await?;
            }
        }
    }

    summary.tag_assignments = if cascade {
        count_tag_assignments(pool, account_id, &server_ids).await?
    } else {
        count_tag_assignments(pool, account_id, &[]).await?
    };
    append_tag_assignment_items(&mut items, pool, account_id, &server_ids, cascade).await?;

    summary.total_rows = items.len();

    Ok(AzureAccountDeletePreview {
        account_id: account.id,
        account_label,
        cascade,
        items,
        summary,
    })
}

pub async fn delete_azure_account(
    pool: &SqlitePool,
    account_id: &str,
    cascade: bool,
) -> AppResult<AzureAccountDeletePreview> {
    let preview = preview_azure_account_delete(pool, account_id, cascade).await?;

    let mut tx = pool.begin().await?;

    let server_ids: Vec<String> =
        sqlx::query_scalar("SELECT id FROM servers WHERE azure_account_id = ?")
            .bind(account_id)
            .fetch_all(&mut *tx)
            .await?;

    delete_tag_assignments(&mut tx, account_id, &server_ids, cascade).await?;

    if cascade {
        for server_id in &server_ids {
            sqlx::query("DELETE FROM servers WHERE id = ?")
                .bind(server_id)
                .execute(&mut *tx)
                .await?;
        }
    } else {
        sqlx::query(
            "UPDATE servers
             SET azure_account_id = NULL,
                 azure_vm_id = NULL,
                 updated_at = datetime('now')
             WHERE azure_account_id = ?",
        )
        .bind(account_id)
        .execute(&mut *tx)
        .await?;
    }

    let result = sqlx::query("DELETE FROM azure_accounts WHERE id = ?")
        .bind(account_id)
        .execute(&mut *tx)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("azure_account", account_id));
    }

    tx.commit().await?;

    Ok(preview)
}

async fn count_server_children(
    pool: &SqlitePool,
    table: &str,
    server_ids: &[String],
) -> AppResult<usize> {
    if server_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(server_ids.len());
    let sql = format!("SELECT COUNT(*) as count FROM {table} WHERE server_id IN ({placeholders})");
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_server_service_accounts(
    pool: &SqlitePool,
    server_ids: &[String],
) -> AppResult<usize> {
    if server_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT COUNT(*) as count
         FROM server_service_accounts ssa
         JOIN server_services ss ON ss.id = ssa.server_service_id
         WHERE ss.server_id IN ({placeholders})"
    );
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_server_projects(pool: &SqlitePool, server_ids: &[String]) -> AppResult<usize> {
    if server_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT COUNT(*) as count FROM server_projects WHERE server_id IN ({placeholders})"
    );
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_dns_records(pool: &SqlitePool, server_ids: &[String]) -> AppResult<usize> {
    if server_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(server_ids.len());
    let sql =
        format!("SELECT COUNT(*) as count FROM dns_records WHERE server_id IN ({placeholders})");
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_tag_assignments(
    pool: &SqlitePool,
    account_id: &str,
    server_ids: &[String],
) -> AppResult<usize> {
    let account_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tag_assignments
         WHERE taggable_type = 'azure_accounts' AND taggable_id = ?",
    )
    .bind(account_id)
    .fetch_one(pool)
    .await?;

    if server_ids.is_empty() {
        return Ok(account_count as usize);
    }

    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT COUNT(*) FROM tag_assignments
         WHERE taggable_type = 'servers' AND taggable_id IN ({placeholders})"
    );
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    let server_count = query.fetch_one(pool).await?;
    Ok((account_count + server_count) as usize)
}

async fn append_child_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    server_ids: &[String],
    table: &str,
    entity_type: &str,
    section_id: Option<&str>,
    label_for: impl Fn(&sqlx::sqlite::SqliteRow) -> String,
) -> AppResult<()> {
    if server_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(server_ids.len());
    let sql = match table {
        "server_access" => format!(
            "SELECT sa.id, sa.username, sa.access_method, s.name as server_name
             FROM server_access sa
             JOIN servers s ON s.id = sa.server_id
             WHERE sa.server_id IN ({placeholders})
             ORDER BY s.name, sa.username"
        ),
        "server_services" => format!(
            "SELECT ss.id, ss.service_name, s.name as server_name
             FROM server_services ss
             JOIN servers s ON s.id = ss.server_id
             WHERE ss.server_id IN ({placeholders})
             ORDER BY s.name, ss.service_name"
        ),
        "server_systemd_units" => format!(
            "SELECT su.id, su.unit_name, s.name as server_name
             FROM server_systemd_units su
             JOIN servers s ON s.id = su.server_id
             WHERE su.server_id IN ({placeholders})
             ORDER BY s.name, su.unit_name"
        ),
        "server_invoices" => format!(
            "SELECT si.id, si.amount, si.currency, s.name as server_name
             FROM server_invoices si
             JOIN servers s ON s.id = si.server_id
             WHERE si.server_id IN ({placeholders})
             ORDER BY s.name, si.due_date DESC"
        ),
        "server_activities" => format!(
            "SELECT sa.id, sa.action_type, s.name as server_name
             FROM server_activities sa
             JOIN servers s ON s.id = sa.server_id
             WHERE sa.server_id IN ({placeholders})
             ORDER BY s.name, sa.created_at DESC"
        ),
        _ => return Ok(()),
    };

    let mut query = sqlx::query(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let id: String = row.get("id");
        let label = label_for(&row);
        items.push(DeletePreviewItem {
            entity_type: entity_type.to_string(),
            section_id: section_id.map(str::to_string),
            id,
            label,
            detail: None,
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn append_server_service_account_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    server_ids: &[String],
) -> AppResult<()> {
    if server_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT ssa.id, ssa.account_name, ss.service_name, s.name as server_name
         FROM server_service_accounts ssa
         JOIN server_services ss ON ss.id = ssa.server_service_id
         JOIN servers s ON s.id = ss.server_id
         WHERE ss.server_id IN ({placeholders})
         ORDER BY s.name, ss.service_name, ssa.account_name"
    );
    let mut query = sqlx::query(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let id: String = row.get("id");
        let account_name: String = row.get("account_name");
        let service_name: Option<String> = row.get("service_name");
        let server_name: String = row.get("server_name");
        let detail = service_name
            .filter(|value| !value.trim().is_empty())
            .map(|value| format!("{value} · {server_name}"))
            .or(Some(server_name));
        items.push(DeletePreviewItem {
            entity_type: "Service account".to_string(),
            section_id: Some("server-service-accounts".to_string()),
            id,
            label: account_name,
            detail,
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn append_server_project_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    server_ids: &[String],
) -> AppResult<()> {
    if server_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT sp.server_id, sp.project_id, p.name as project_name, s.name as server_name
         FROM server_projects sp
         JOIN projects p ON p.id = sp.project_id
         JOIN servers s ON s.id = sp.server_id
         WHERE sp.server_id IN ({placeholders})
         ORDER BY p.name, s.name"
    );
    let mut query = sqlx::query(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let server_id: String = row.get("server_id");
        let project_id: String = row.get("project_id");
        let project_name: String = row.get("project_name");
        let server_name: String = row.get("server_name");
        items.push(DeletePreviewItem {
            entity_type: "Project link".to_string(),
            section_id: Some("projects".to_string()),
            id: format!("{project_id}:{server_id}"),
            label: project_name,
            detail: Some(format!("server {server_name}")),
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn append_dns_unlink_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    server_ids: &[String],
) -> AppResult<()> {
    if server_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT dr.id, dr.record_type, dr.host, d.name as domain_name, s.name as server_name
         FROM dns_records dr
         JOIN domains d ON d.id = dr.domain_id
         JOIN servers s ON s.id = dr.server_id
         WHERE dr.server_id IN ({placeholders})
         ORDER BY s.name, d.name, dr.host"
    );
    let mut query = sqlx::query(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let id: String = row.get("id");
        let record_type: String = row.get("record_type");
        let host: String = row.get("host");
        let domain_name: String = row.get("domain_name");
        let server_name: String = row.get("server_name");
        items.push(DeletePreviewItem {
            entity_type: "DNS record".to_string(),
            section_id: Some("dns-records".to_string()),
            id,
            label: format!("{record_type} {host} · {domain_name}"),
            detail: Some(format!("unlink from {server_name}")),
            action: "unlink".to_string(),
        });
    }

    Ok(())
}

async fn append_tag_assignment_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    account_id: &str,
    server_ids: &[String],
    include_server_tags: bool,
) -> AppResult<()> {
    let account_rows = sqlx::query(
        "SELECT ta.id, t.name as tag_name
         FROM tag_assignments ta
         JOIN tags t ON t.id = ta.tag_id
         WHERE ta.taggable_type = 'azure_accounts' AND ta.taggable_id = ?
         ORDER BY t.name",
    )
    .bind(account_id)
    .fetch_all(pool)
    .await?;

    for row in account_rows {
        let id: String = row.get("id");
        let tag_name: String = row.get("tag_name");
        items.push(DeletePreviewItem {
            entity_type: "Tag assignment".to_string(),
            section_id: Some("tags".to_string()),
            id,
            label: tag_name,
            detail: Some("on Azure Account".to_string()),
            action: "delete".to_string(),
        });
    }

    if !include_server_tags || server_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(server_ids.len());
    let sql = format!(
        "SELECT ta.id, t.name as tag_name, s.name as server_name
         FROM tag_assignments ta
         JOIN tags t ON t.id = ta.tag_id
         JOIN servers s ON s.id = ta.taggable_id
         WHERE ta.taggable_type = 'servers' AND ta.taggable_id IN ({placeholders})
         ORDER BY s.name, t.name"
    );
    let mut query = sqlx::query(&sql);
    for server_id in server_ids {
        query = query.bind(server_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let id: String = row.get("id");
        let tag_name: String = row.get("tag_name");
        let server_name: String = row.get("server_name");
        items.push(DeletePreviewItem {
            entity_type: "Tag assignment".to_string(),
            section_id: Some("tags".to_string()),
            id,
            label: tag_name,
            detail: Some(format!("on {server_name}")),
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn delete_tag_assignments(
    tx: &mut Transaction<'_, Sqlite>,
    account_id: &str,
    server_ids: &[String],
    cascade: bool,
) -> AppResult<()> {
    sqlx::query(
        "DELETE FROM tag_assignments
         WHERE taggable_type = 'azure_accounts' AND taggable_id = ?",
    )
    .bind(account_id)
    .execute(&mut **tx)
    .await?;

    if cascade && !server_ids.is_empty() {
        let placeholders = placeholders(server_ids.len());
        let sql = format!(
            "DELETE FROM tag_assignments
             WHERE taggable_type = 'servers' AND taggable_id IN ({placeholders})"
        );
        let mut query = sqlx::query(&sql);
        for server_id in server_ids {
            query = query.bind(server_id);
        }
        query.execute(&mut **tx).await?;
    }

    Ok(())
}

fn placeholders(count: usize) -> String {
    std::iter::repeat_n("?", count)
        .collect::<Vec<_>>()
        .join(", ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::entities::{
        azure_account::{self, CreateAzureAccount},
        server::{self, CreateServer},
    };

    async fn seed_account_with_server(pool: &SqlitePool) -> (String, String) {
        let account = azure_account::create(
            pool,
            CreateAzureAccount {
                account_email: "sub-123@azure.selfos".into(),
                tenant_id: Some("tenant-test".into()),
                client_id: Some("client-test".into()),
                client_secret: Some("secret-test".into()),
                refresh_token: None,
                auth_kind: None,
                subscription_id: Some("sub-123".into()),
                subscription_name: Some("Test Subscription".into()),
                account_name: Some("ops".into()),
                project_id: None,
                is_active: Some(true),
                notes: None,
            },
        )
        .await
        .unwrap();

        let server = server::create(
            pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: Some(account.id.clone()),
                azure_vm_id: Some("/subscriptions/sub/resourcegroups/rg/providers/microsoft.compute/virtualmachines/vm1".into()),
                arvan_account_id: None,
                arvan_server_id: None,
                name: "web-1".into(),
                hostname: Some("web-1.example.com".into()),
                ipv4: Some("1.2.3.4".into()),
                ipv6: None,
                region: Some("us-east".into()),
                country_code: None,
                latitude: None,
                longitude: None,
                server_type: None,
                cpu_cores: None,
                ram_gb: None,
                storage_gb: None,
                bandwidth_gb: None,
                os_name: None,
                os_version: None,
                init_system: None,
                ssh_user: None,
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: None,
                purchase_date: None,
                renewal_date: None,
                billing_period: None,
                monthly_cost: None,
                currency: None,
                status: None,
                tags: None,
                notes: None,
                last_backup_at: None,
            },
        )
        .await
        .unwrap();

        (account.id, server.id)
    }

    #[tokio::test]
    async fn cascade_preview_lists_related_rows() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let (account_id, _) = seed_account_with_server(&pool).await;

        let preview = preview_azure_account_delete(&pool, &account_id, true)
            .await
            .unwrap();

        assert!(preview.cascade);
        assert!(preview.summary.servers >= 1);
        assert!(preview
            .items
            .iter()
            .any(|item| item.entity_type == "Server"));
    }

    #[tokio::test]
    async fn unlink_delete_keeps_server_rows() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let (account_id, server_id) = seed_account_with_server(&pool).await;

        delete_azure_account(&pool, &account_id, false)
            .await
            .unwrap();

        let remaining_server = server::find_by_id(&pool, &server_id).await.unwrap();
        assert!(remaining_server.azure_account_id.is_none());
        assert!(remaining_server.azure_vm_id.is_none());
        assert!(azure_account::find_by_id(&pool, &account_id).await.is_err());
    }

    #[tokio::test]
    async fn cascade_delete_removes_server_tree() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let (account_id, server_id) = seed_account_with_server(&pool).await;

        delete_azure_account(&pool, &account_id, true)
            .await
            .unwrap();

        assert!(server::find_by_id(&pool, &server_id).await.is_err());
        assert!(azure_account::find_by_id(&pool, &account_id).await.is_err());
    }
}
