//! Sync structured line items from imported Hetzner invoice PDFs.

use sqlx::{Row, SqlitePool};

use crate::entities::hetzner_invoice_item::{
    self, CreateHetznerInvoiceItem, HetznerInvoiceItem, UpdateHetznerInvoiceItem,
};
use crate::error::AppResult;

use super::invoice_pdf::{HetznerInvoiceExtract, InvoiceItem};

#[derive(Debug, Clone)]
struct AccountServer {
    id: String,
    server_type: String,
    name: String,
}

pub async fn sync_invoice_items(
    pool: &SqlitePool,
    invoice_id: &str,
    hetzner_account_id: &str,
    extracted: &HetznerInvoiceExtract,
) -> AppResult<Vec<HetznerInvoiceItem>> {
    let servers = load_account_servers(pool, hetzner_account_id).await?;
    let existing = hetzner_invoice_item::list(
        pool,
        &crate::entities::hetzner_invoice_item::HetznerInvoiceItemListParams {
            hetzner_invoice_id: Some(invoice_id.to_string()),
            server_id: None,
        },
    )
    .await?;

    let existing_by_position: std::collections::HashMap<i64, HetznerInvoiceItem> = existing
        .into_iter()
        .map(|item| (item.position, item))
        .collect();

    let mut primary_server_id: Option<String> = None;
    let mut synced = Vec::with_capacity(extracted.items.len());

    for item in &extracted.items {
        let existing_item = existing_by_position.get(&item.position);
        let preserved_server_id = existing_item
            .and_then(|value| value.server_id.clone())
            .filter(|value| !value.trim().is_empty());

        let server_id = preserved_server_id
            .or_else(|| {
                let matched = match_server_for_item(item, &servers);
                if matched.is_some() && is_primary_server_item(item) {
                    primary_server_id = matched.clone();
                }
                matched
            })
            .or_else(|| {
                if is_addon_item(item) {
                    primary_server_id.clone()
                } else {
                    None
                }
            });

        let synced_item = if let Some(existing_item) = existing_item {
            hetzner_invoice_item::update(
                pool,
                &existing_item.id,
                UpdateHetznerInvoiceItem {
                    hetzner_invoice_id: Some(invoice_id.to_string()),
                    position: Some(item.position),
                    product_code: Some(item.product_code.clone()),
                    description: Some(item.description.clone()),
                    unit: Some(item.unit.clone()),
                    quantity: Some(item.quantity),
                    unit_price_excl_vat: Some(item.unit_price_excl_vat),
                    total_excl_vat: Some(item.total_excl_vat),
                    server_id,
                },
            )
            .await?
        } else {
            hetzner_invoice_item::create(
                pool,
                CreateHetznerInvoiceItem {
                    hetzner_invoice_id: invoice_id.to_string(),
                    position: item.position,
                    product_code: item.product_code.clone(),
                    description: Some(item.description.clone()),
                    unit: Some(item.unit.clone()),
                    quantity: Some(item.quantity),
                    unit_price_excl_vat: Some(item.unit_price_excl_vat),
                    total_excl_vat: item.total_excl_vat,
                    server_id,
                },
            )
            .await?
        };

        synced.push(synced_item);
    }

    Ok(synced)
}

pub async fn sync_invoice_items_from_record(
    pool: &SqlitePool,
    invoice_id: &str,
    hetzner_account_id: &str,
    extracted_data: &str,
) -> AppResult<Vec<HetznerInvoiceItem>> {
    let extracted: HetznerInvoiceExtract = serde_json::from_str(extracted_data)
        .map_err(|error| crate::error::AppError::BadRequest(error.to_string()))?;
    sync_invoice_items(pool, invoice_id, hetzner_account_id, &extracted).await
}

async fn load_account_servers(
    pool: &SqlitePool,
    hetzner_account_id: &str,
) -> AppResult<Vec<AccountServer>> {
    let rows = sqlx::query(
        "SELECT id, server_type, name
         FROM servers
         WHERE hetzner_account_id = ?",
    )
    .bind(hetzner_account_id)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|row| AccountServer {
            id: row.get("id"),
            server_type: row
                .get::<Option<String>, _>("server_type")
                .unwrap_or_default(),
            name: row.get("name"),
        })
        .collect())
}

fn is_primary_server_item(item: &InvoiceItem) -> bool {
    let product = item.product_code.to_lowercase();
    product.contains("dedicated server") || product.contains("cloud server")
}

fn is_addon_item(item: &InvoiceItem) -> bool {
    !is_primary_server_item(item)
}

fn match_server_for_item(item: &InvoiceItem, servers: &[AccountServer]) -> Option<String> {
    if servers.is_empty() {
        return None;
    }

    let product = item.product_code.to_lowercase();
    let description = item.description.to_lowercase();

    for server in servers {
        let server_type = server.server_type.trim().to_lowercase();
        if server_type.is_empty() {
            continue;
        }

        if product.contains(&server_type) || description.contains(&server_type) {
            return Some(server.id.clone());
        }
    }

    for server in servers {
        let name = server.name.trim().to_lowercase();
        if !name.is_empty() && (product.contains(&name) || description.contains(&name)) {
            return Some(server.id.clone());
        }
    }

    if is_primary_server_item(item) && servers.len() == 1 {
        return Some(servers[0].id.clone());
    }

    None
}

#[cfg(test)]
mod tests {
    use super::{is_addon_item, is_primary_server_item, match_server_for_item};
    use crate::hetzner_wizard::invoice_pdf::InvoiceItem;

    fn sample_item(product_code: &str) -> InvoiceItem {
        InvoiceItem {
            position: 1,
            product_code: product_code.to_string(),
            description: "Dedicated Server (12/2025)".to_string(),
            unit: "Months".to_string(),
            quantity: 1,
            unit_price_excl_vat: 62.3,
            total_excl_vat: 62.3,
        }
    }

    #[test]
    fn primary_server_item_detection() {
        assert!(is_primary_server_item(&sample_item(
            "AX52 Dedicated Server"
        )));
        assert!(!is_primary_server_item(&sample_item("Primary IPv4")));
    }

    #[test]
    fn addon_item_detection() {
        assert!(is_addon_item(&sample_item("Additional subnet /29")));
        assert!(!is_addon_item(&sample_item("AX52 Dedicated Server")));
    }

    #[test]
    fn match_server_by_type_in_product_code() {
        let servers = vec![super::AccountServer {
            id: "srv_test".to_string(),
            server_type: "ax52".to_string(),
            name: "prod-1".to_string(),
        }];

        let matched = match_server_for_item(&sample_item("AX52 Dedicated Server"), &servers);
        assert_eq!(matched.as_deref(), Some("srv_test"));
    }
}
