use serde::Serialize;
use sqlx::{Row, Sqlite, SqlitePool, Transaction};

use crate::entities::porkbun_account;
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
    pub porkbun_account: usize,
    pub domains: usize,
    pub dns_records: usize,
    pub domain_activities: usize,
    pub domain_invoices: usize,
    pub project_domains: usize,
    pub project_dns_records: usize,
    pub tag_assignments: usize,
    pub total_rows: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct PorkbunAccountDeletePreview {
    pub account_id: String,
    pub account_label: String,
    pub cascade: bool,
    pub items: Vec<DeletePreviewItem>,
    pub summary: DeletePreviewSummary,
}

pub async fn preview_porkbun_account_delete(
    pool: &SqlitePool,
    account_id: &str,
    cascade: bool,
) -> AppResult<PorkbunAccountDeletePreview> {
    let account = porkbun_account::find_by_id(pool, account_id).await?;
    let account_label = account.account_email.clone();

    let domain_rows = sqlx::query("SELECT id, name FROM domains WHERE porkbun_account_id = ?")
        .bind(account_id)
        .fetch_all(pool)
        .await?;
    let domain_ids: Vec<String> = domain_rows.iter().map(|row| row.get("id")).collect();

    let mut items = vec![DeletePreviewItem {
        entity_type: "Porkbun account".to_string(),
        section_id: Some("porkbun-accounts".to_string()),
        id: account.id.clone(),
        label: account_label.clone(),
        detail: account
            .account_name
            .filter(|value| !value.trim().is_empty())
            .map(|value| format!("Account {value}")),
        action: "delete".to_string(),
    }];

    let mut summary = DeletePreviewSummary {
        porkbun_account: 1,
        domains: domain_rows.len(),
        dns_records: 0,
        domain_activities: 0,
        domain_invoices: 0,
        project_domains: 0,
        project_dns_records: 0,
        tag_assignments: 0,
        total_rows: 1,
    };

    let domain_action = if cascade { "delete" } else { "unlink" };

    for row in &domain_rows {
        let id: String = row.get("id");
        let name: String = row.get("name");
        items.push(DeletePreviewItem {
            entity_type: "Domain".to_string(),
            section_id: Some("domains".to_string()),
            id,
            label: name,
            detail: None,
            action: domain_action.to_string(),
        });
    }

    if !domain_ids.is_empty() {
        summary.dns_records = count_dns_records(pool, &domain_ids).await?;
        summary.domain_activities =
            count_domain_children(pool, "domain_activities", &domain_ids).await?;
        summary.domain_invoices =
            count_domain_children(pool, "domain_invoices", &domain_ids).await?;
        summary.project_domains =
            count_domain_children(pool, "project_domains", &domain_ids).await?;
        summary.project_dns_records = count_project_dns_records(pool, &domain_ids).await?;

        if cascade {
            append_child_items(
                &mut items,
                pool,
                &domain_ids,
                "dns_records",
                "DNS record",
                Some("dns-records"),
                |row| {
                    let record_type: String = row.get("record_type");
                    let host: String = row.get("host");
                    let domain_name: String = row.get("domain_name");
                    format!("{record_type} {host} · {domain_name}")
                },
            )
            .await?;

            append_child_items(
                &mut items,
                pool,
                &domain_ids,
                "domain_activities",
                "Domain activity",
                Some("domain-activities"),
                |row| {
                    let action_type: String = row.get("action_type");
                    let domain_name: String = row.get("domain_name");
                    format!("{action_type} · {domain_name}")
                },
            )
            .await?;

            append_child_items(
                &mut items,
                pool,
                &domain_ids,
                "domain_invoices",
                "Domain invoice",
                Some("domain-invoices"),
                |row| {
                    let amount: f64 = row.get("amount");
                    let currency: String = row.get("currency");
                    let domain_name: String = row.get("domain_name");
                    format!("{amount} {currency} · {domain_name}")
                },
            )
            .await?;

            append_project_domain_items(&mut items, pool, &domain_ids).await?;
            append_project_dns_items(&mut items, pool, &domain_ids).await?;
        }
    }

    summary.tag_assignments = if cascade {
        count_tag_assignments(pool, account_id, &domain_ids).await?
    } else {
        count_tag_assignments(pool, account_id, &[]).await?
    };
    append_tag_assignment_items(&mut items, pool, account_id, &domain_ids, cascade).await?;

    summary.total_rows = items.len();

    Ok(PorkbunAccountDeletePreview {
        account_id: account.id,
        account_label,
        cascade,
        items,
        summary,
    })
}

pub async fn delete_porkbun_account(
    pool: &SqlitePool,
    account_id: &str,
    cascade: bool,
) -> AppResult<PorkbunAccountDeletePreview> {
    let preview = preview_porkbun_account_delete(pool, account_id, cascade).await?;

    let mut tx = pool.begin().await?;

    let domain_ids: Vec<String> =
        sqlx::query_scalar("SELECT id FROM domains WHERE porkbun_account_id = ?")
            .bind(account_id)
            .fetch_all(&mut *tx)
            .await?;

    delete_tag_assignments(&mut tx, account_id, &domain_ids, cascade).await?;

    if cascade {
        for domain_id in &domain_ids {
            sqlx::query("DELETE FROM domains WHERE id = ?")
                .bind(domain_id)
                .execute(&mut *tx)
                .await?;
        }
    } else {
        sqlx::query(
            "UPDATE domains
             SET porkbun_account_id = NULL,
                 updated_at = datetime('now')
             WHERE porkbun_account_id = ?",
        )
        .bind(account_id)
        .execute(&mut *tx)
        .await?;
    }

    let result = sqlx::query("DELETE FROM porkbun_accounts WHERE id = ?")
        .bind(account_id)
        .execute(&mut *tx)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::not_found("porkbun_account", account_id));
    }

    tx.commit().await?;

    Ok(preview)
}

async fn count_dns_records(pool: &SqlitePool, domain_ids: &[String]) -> AppResult<usize> {
    if domain_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(domain_ids.len());
    let sql =
        format!("SELECT COUNT(*) as count FROM dns_records WHERE domain_id IN ({placeholders})");
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_domain_children(
    pool: &SqlitePool,
    table: &str,
    domain_ids: &[String],
) -> AppResult<usize> {
    if domain_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(domain_ids.len());
    let sql = format!("SELECT COUNT(*) as count FROM {table} WHERE domain_id IN ({placeholders})");
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_project_dns_records(pool: &SqlitePool, domain_ids: &[String]) -> AppResult<usize> {
    if domain_ids.is_empty() {
        return Ok(0);
    }
    let placeholders = placeholders(domain_ids.len());
    let sql = format!(
        "SELECT COUNT(*) as count
         FROM project_dns_records pdr
         JOIN dns_records dr ON dr.id = pdr.dns_record_id
         WHERE dr.domain_id IN ({placeholders})"
    );
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    Ok(query.fetch_one(pool).await? as usize)
}

async fn count_tag_assignments(
    pool: &SqlitePool,
    account_id: &str,
    domain_ids: &[String],
) -> AppResult<usize> {
    let account_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM tag_assignments
         WHERE taggable_type = 'porkbun_accounts' AND taggable_id = ?",
    )
    .bind(account_id)
    .fetch_one(pool)
    .await?;

    if domain_ids.is_empty() {
        return Ok(account_count as usize);
    }

    let placeholders = placeholders(domain_ids.len());
    let sql = format!(
        "SELECT COUNT(*) FROM tag_assignments
         WHERE taggable_type = 'domains' AND taggable_id IN ({placeholders})"
    );
    let mut query = sqlx::query_scalar::<_, i64>(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    let domain_count = query.fetch_one(pool).await?;
    Ok((account_count + domain_count) as usize)
}

async fn append_child_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    domain_ids: &[String],
    table: &str,
    entity_type: &str,
    section_id: Option<&str>,
    label_for: impl Fn(&sqlx::sqlite::SqliteRow) -> String,
) -> AppResult<()> {
    if domain_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(domain_ids.len());
    let sql = match table {
        "dns_records" => format!(
            "SELECT dr.id, dr.record_type, dr.host, d.name as domain_name
             FROM dns_records dr
             JOIN domains d ON d.id = dr.domain_id
             WHERE dr.domain_id IN ({placeholders})
             ORDER BY d.name, dr.host, dr.record_type"
        ),
        "domain_activities" => format!(
            "SELECT da.id, da.action_type, d.name as domain_name
             FROM domain_activities da
             JOIN domains d ON d.id = da.domain_id
             WHERE da.domain_id IN ({placeholders})
             ORDER BY d.name, da.created_at DESC"
        ),
        "domain_invoices" => format!(
            "SELECT di.id, di.amount, di.currency, d.name as domain_name
             FROM domain_invoices di
             JOIN domains d ON d.id = di.domain_id
             WHERE di.domain_id IN ({placeholders})
             ORDER BY d.name, di.due_date DESC"
        ),
        _ => return Ok(()),
    };

    let mut query = sqlx::query(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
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

async fn append_project_domain_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    domain_ids: &[String],
) -> AppResult<()> {
    if domain_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(domain_ids.len());
    let sql = format!(
        "SELECT pd.project_id, pd.domain_id, p.name as project_name, d.name as domain_name
         FROM project_domains pd
         JOIN projects p ON p.id = pd.project_id
         JOIN domains d ON d.id = pd.domain_id
         WHERE pd.domain_id IN ({placeholders})
         ORDER BY p.name, d.name"
    );
    let mut query = sqlx::query(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let project_id: String = row.get("project_id");
        let domain_id: String = row.get("domain_id");
        let project_name: String = row.get("project_name");
        let domain_name: String = row.get("domain_name");
        items.push(DeletePreviewItem {
            entity_type: "Project link".to_string(),
            section_id: Some("projects".to_string()),
            id: format!("{project_id}:{domain_id}"),
            label: project_name,
            detail: Some(format!("domain {domain_name}")),
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn append_project_dns_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    domain_ids: &[String],
) -> AppResult<()> {
    if domain_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(domain_ids.len());
    let sql = format!(
        "SELECT pdr.project_id, pdr.dns_record_id, p.name as project_name,
                dr.record_type, dr.host, d.name as domain_name
         FROM project_dns_records pdr
         JOIN projects p ON p.id = pdr.project_id
         JOIN dns_records dr ON dr.id = pdr.dns_record_id
         JOIN domains d ON d.id = dr.domain_id
         WHERE dr.domain_id IN ({placeholders})
         ORDER BY p.name, d.name, dr.host"
    );
    let mut query = sqlx::query(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let project_id: String = row.get("project_id");
        let dns_record_id: String = row.get("dns_record_id");
        let project_name: String = row.get("project_name");
        let record_type: String = row.get("record_type");
        let host: String = row.get("host");
        let domain_name: String = row.get("domain_name");
        items.push(DeletePreviewItem {
            entity_type: "Project DNS link".to_string(),
            section_id: Some("projects".to_string()),
            id: format!("{project_id}:{dns_record_id}"),
            label: project_name,
            detail: Some(format!("{record_type} {host} · {domain_name}")),
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn append_tag_assignment_items(
    items: &mut Vec<DeletePreviewItem>,
    pool: &SqlitePool,
    account_id: &str,
    domain_ids: &[String],
    include_domain_tags: bool,
) -> AppResult<()> {
    let account_rows = sqlx::query(
        "SELECT ta.id, t.name as tag_name
         FROM tag_assignments ta
         JOIN tags t ON t.id = ta.tag_id
         WHERE ta.taggable_type = 'porkbun_accounts' AND ta.taggable_id = ?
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
            detail: Some("on Porkbun account".to_string()),
            action: "delete".to_string(),
        });
    }

    if !include_domain_tags || domain_ids.is_empty() {
        return Ok(());
    }

    let placeholders = placeholders(domain_ids.len());
    let sql = format!(
        "SELECT ta.id, t.name as tag_name, d.name as domain_name
         FROM tag_assignments ta
         JOIN tags t ON t.id = ta.tag_id
         JOIN domains d ON d.id = ta.taggable_id
         WHERE ta.taggable_type = 'domains' AND ta.taggable_id IN ({placeholders})
         ORDER BY d.name, t.name"
    );
    let mut query = sqlx::query(&sql);
    for domain_id in domain_ids {
        query = query.bind(domain_id);
    }
    let rows = query.fetch_all(pool).await?;

    for row in rows {
        let id: String = row.get("id");
        let tag_name: String = row.get("tag_name");
        let domain_name: String = row.get("domain_name");
        items.push(DeletePreviewItem {
            entity_type: "Tag assignment".to_string(),
            section_id: Some("tags".to_string()),
            id,
            label: tag_name,
            detail: Some(format!("on {domain_name}")),
            action: "delete".to_string(),
        });
    }

    Ok(())
}

async fn delete_tag_assignments(
    tx: &mut Transaction<'_, Sqlite>,
    account_id: &str,
    domain_ids: &[String],
    cascade: bool,
) -> AppResult<()> {
    sqlx::query(
        "DELETE FROM tag_assignments
         WHERE taggable_type = 'porkbun_accounts' AND taggable_id = ?",
    )
    .bind(account_id)
    .execute(&mut **tx)
    .await?;

    if cascade && !domain_ids.is_empty() {
        let placeholders = placeholders(domain_ids.len());
        let sql = format!(
            "DELETE FROM tag_assignments
             WHERE taggable_type = 'domains' AND taggable_id IN ({placeholders})"
        );
        let mut query = sqlx::query(&sql);
        for domain_id in domain_ids {
            query = query.bind(domain_id);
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
        dns_record::{self, CreateDnsRecord},
        domain::{self, CreateDomain},
        porkbun_account::{self, CreatePorkbunAccount},
    };

    async fn seed_account_with_domain(pool: &SqlitePool) -> (String, String) {
        let account = porkbun_account::create(
            pool,
            CreatePorkbunAccount {
                account_email: "ops@example.com".into(),
                api_key: Some("pb-key".into()),
                secret_api_key: Some("pb-secret".into()),
                account_name: Some("ops".into()),
                project_id: None,
                webhook_endpoint_id: None,
                webhook_secret: None,
                account_balance_cents: None,
                account_balance_display: None,
                balance_synced_at: None,
                is_active: Some(true),
                notes: None,
            },
        )
        .await
        .unwrap();

        let domain = domain::create(
            pool,
            CreateDomain {
                name: "example.com".into(),
                owner_person_id: None,
                purchased_for_person_id: None,
                purchased_from_website_id: None,
                managed_by_website_id: None,
                registrar: None,
                registrar_account: None,
                registrar_provider_account_id: None,
                purchase_date: None,
                purchase_price: None,
                purchase_currency: None,
                renewal_price: None,
                renewal_currency: None,
                expiry_date: None,
                auto_renew: None,
                registration_years: None,
                nameservers: None,
                cloudflare_account_id: None,
                cloudflare_zone_id: None,
                porkbun_account_id: Some(account.id.clone()),
                arvan_account_id: None,
                dns_provider: None,
                whois_privacy: None,
                status: None,
                notes: None,
            },
        )
        .await
        .unwrap();

        dns_record::create(
            pool,
            CreateDnsRecord {
                domain_id: domain.id.clone(),
                server_id: None,
                record_type: "A".into(),
                host: Some("www".into()),
                full_hostname: Some("www.example.com".into()),
                value: "1.2.3.4".into(),
                ttl: Some(3600),
                priority: None,
                proxied: Some(false),
                notes: None,
            },
        )
        .await
        .unwrap();

        (account.id, domain.id)
    }

    #[tokio::test]
    async fn cascade_preview_lists_related_rows() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let (account_id, _) = seed_account_with_domain(&pool).await;

        let preview = preview_porkbun_account_delete(&pool, &account_id, true)
            .await
            .unwrap();

        assert!(preview.cascade);
        assert!(preview.summary.domains >= 1);
        assert!(preview.summary.dns_records >= 1);
        assert!(preview
            .items
            .iter()
            .any(|item| item.entity_type == "Domain"));
        assert!(preview
            .items
            .iter()
            .any(|item| item.entity_type == "DNS record"));
    }

    #[tokio::test]
    async fn unlink_delete_keeps_domain_rows() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let (account_id, domain_id) = seed_account_with_domain(&pool).await;

        delete_porkbun_account(&pool, &account_id, false)
            .await
            .unwrap();

        let remaining_domain = domain::find_by_id(&pool, &domain_id).await.unwrap();
        assert!(remaining_domain.porkbun_account_id.is_none());
        assert!(porkbun_account::find_by_id(&pool, &account_id)
            .await
            .is_err());
    }

    #[tokio::test]
    async fn cascade_delete_removes_domain_tree() {
        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let (account_id, domain_id) = seed_account_with_domain(&pool).await;

        delete_porkbun_account(&pool, &account_id, true)
            .await
            .unwrap();

        assert!(domain::find_by_id(&pool, &domain_id).await.is_err());
        assert!(porkbun_account::find_by_id(&pool, &account_id)
            .await
            .is_err());
    }
}
