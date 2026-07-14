use std::collections::HashMap;

use sqlx::SqlitePool;

use crate::entities::arvan_account::{self, UpdateArvanAccount};

use super::client::{format_rials, ArvanClient, ArvanServer};

#[derive(Debug, Clone, Default)]
pub struct BillingSyncSummary {
    pub balance_display: Option<String>,
    pub monthly_estimate_rials: i64,
    pub monthly_estimate_display: String,
    pub cdn_domain_count: Option<usize>,
    pub instances_used: i64,
    pub cores_used: i64,
    pub ram_used_mb: i64,
}

pub async fn sync_account_billing(
    pool: &SqlitePool,
    arvan_account_id: &str,
    client: &ArvanClient,
    servers: &[ArvanServer],
) -> Result<BillingSyncSummary, String> {
    let mut summary = BillingSyncSummary::default();
    let mut update = UpdateArvanAccount::default();
    let synced_at = chrono::Utc::now().to_rfc3339();

    if let Some(wallet) = client.try_fetch_wallet().await {
        summary.balance_display = Some(wallet.display.clone());
        update.account_balance_rials = Some(wallet.balance_rials);
        update.account_balance_display = Some(wallet.display);
        update.balance_synced_at = Some(synced_at.clone());
    }

    match client.list_cdn_domains().await {
        Ok(count) => {
            summary.cdn_domain_count = Some(count);
            update.cdn_domain_count = Some(count as i64);
        }
        Err(error) => {
            tracing::debug!(
                arvan_account_id,
                error = %error,
                "Arvan CDN domain count unavailable"
            );
        }
    }

    let quota = client.fetch_account_quota().await.unwrap_or_default();
    let mut total_instances = quota.instances_used;
    let mut total_cores = quota.cores_used;
    let mut total_ram_mb = quota.ram_used_mb;

    if total_instances == 0 {
        total_instances = servers.len() as i64;
    }
    if total_cores == 0 {
        total_cores = servers
            .iter()
            .map(|server| server.cpu_cores.unwrap_or(0))
            .sum();
    }
    if total_ram_mb == 0 {
        total_ram_mb = servers
            .iter()
            .map(|server| server.ram_mb.unwrap_or(0))
            .sum();
    }

    summary.instances_used = total_instances;
    summary.cores_used = total_cores;
    summary.ram_used_mb = total_ram_mb;
    update.instances_used = Some(total_instances);
    update.cores_used = Some(total_cores);
    update.ram_used_mb = Some(total_ram_mb);

    let monthly_estimate = compute_monthly_estimate(client, servers).await;
    summary.monthly_estimate_rials = monthly_estimate;
    summary.monthly_estimate_display = format_rials(monthly_estimate);
    update.monthly_estimate_rials = Some(monthly_estimate);
    update.monthly_estimate_display = Some(summary.monthly_estimate_display.clone());
    update.billing_synced_at = Some(synced_at);

    arvan_account::update(pool, arvan_account_id, update)
        .await
        .map_err(|error| error.to_string())?;

    Ok(summary)
}

async fn compute_monthly_estimate(client: &ArvanClient, servers: &[ArvanServer]) -> i64 {
    let mut price_by_region: HashMap<String, HashMap<String, i64>> = HashMap::new();
    let mut total = 0_i64;

    for server in servers {
        let flavor_id = server
            .flavor_id
            .as_deref()
            .or(server.server_type.as_deref());
        let Some(flavor_id) = flavor_id.map(str::trim).filter(|value| !value.is_empty()) else {
            continue;
        };

        let region_prices = if let Some(prices) = price_by_region.get(&server.region) {
            prices
        } else {
            let sizes = client.list_sizes(&server.region).await.unwrap_or_default();
            let mut map = HashMap::new();
            for size in sizes {
                map.insert(size.id.clone(), size.price_per_month);
                map.insert(size.name.clone(), size.price_per_month);
            }
            price_by_region.insert(server.region.clone(), map);
            price_by_region.get(&server.region).expect("region prices")
        };

        if let Some(price) = region_prices.get(flavor_id) {
            total += *price;
        }
    }

    total
}
