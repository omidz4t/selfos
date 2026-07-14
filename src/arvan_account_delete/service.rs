use serde::Serialize;
use sqlx::{Row, Sqlite, SqlitePool, Transaction};

use crate::entities::arvan_account;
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
    pub arvan_account: usize,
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
pub struct ArvanAccountDeletePreview {
    pub account_id: String,
    pub account_label: String,
    pub cascade: bool,
    pub items: Vec<DeletePreviewItem>,
    pub summary: DeletePreviewSummary,
}

pub async fn preview_arvan_account_delete(
    pool: &SqlitePool,
    account_id: &str,
    cascade: bool,
) -> AppResult<ArvanAccountDeletePreview> {
    let account = arvan_account::find_by_id(pool, account_id).await?;
    let account_label = account.account_email.clone();

    let server_rows =
        sqlx::query("SELECT id, name, hostname, ipv4 FROM servers WHERE arvan_account_id = ?")
            .bind(account_id)
            .fetch_all(pool)
            .await?;
    let server_ids: Vec<String> = server_rows.iter().map(|row| row.get("id")).collect();

    let mut items = vec![DeletePreviewItem {
        entity_type: "Arvan account".to_string(),
        section_id: Some("arvan-accounts".to_string()),
        id: account.id.clone(),
        label: account_label.clone(),
        detail: account
            .account_name
            .filter(|value| !value.trim().is_empty())
            .map(|value| format!("Account {value}")),
        action: "delete".to_string(),
    }];

    let mut summary = DeletePreviewSummary {
        arvan_account: 1,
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
    }

    summary.tag_assignments = if cascade {
        count_tag_assignments(pool, account_id, &server_ids).await?
    } else {
        count_tag_assignments(pool, account_id, &[]).await?
    };

    summary.total_rows = items.len();

    Ok(ArvanAccountDeletePreview {
        account_id: account.id,
        account_label,
        cascade,
        items,
        summary,
    })
}

pub async fn delete_arvan_account(
    pool: &SqlitePool,
    account_id: &str,
    cascade: bool,
) -> AppResult<ArvanAccountDeletePreview> {
    let preview = preview_arvan_account_delete(pool, account_id, cascade).await?;

    let mut tx = pool.begin().await?;

    let server_ids: Vec<String> =
        sqlx::query_scalar("SELECT id FROM servers WHERE arvan_account_id = ?")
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
             SET arvan_account_id = NULL,
                 arvan_server_id = NULL,
                 updated_at = datetime('now')
             WHERE arvan_account_id = ?",
        )
        .bind(account_id)
        .execute(&mut *tx)
        .await?;
    }

    let result = sqlx::query("DELETE FROM arvan_accounts WHERE id = ?")
        .bind(account_id)
        .execute(&mut *tx)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("arvan_account", account_id));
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
         WHERE taggable_type = 'arvan_accounts' AND taggable_id = ?",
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

async fn delete_tag_assignments(
    tx: &mut Transaction<'_, Sqlite>,
    account_id: &str,
    server_ids: &[String],
    cascade: bool,
) -> AppResult<()> {
    sqlx::query(
        "DELETE FROM tag_assignments
         WHERE taggable_type = 'arvan_accounts' AND taggable_id = ?",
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
