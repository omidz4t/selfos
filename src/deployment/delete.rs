use std::collections::HashSet;

use sqlx::SqlitePool;

use crate::background_jobs::{get_job, soft_delete_job};
use crate::entities::dns_record::{self, DnsRecord, DnsRecordListParams};
use crate::error::{AppError, AppResult};
use crate::linode_wizard::{delete_server, ServerDeleteAction, ServerDeleteResponse};
use crate::server_delete_dns::{
    delete_dns_records_from_candidates, preview_dns_deletions_for_records,
    DeleteServerDnsRecordsRequest, DeleteServerDnsRecordsResponse, ServerDnsDeleteCandidate,
};
use crate::server_status;

use super::jobs::{deployment_job_from_background, DeploymentJobSummary};

#[derive(Debug, serde::Deserialize)]
pub struct DeleteDeploymentRequest {
    #[serde(default)]
    pub dns_record_ids: Vec<String>,
}

#[derive(Debug, serde::Serialize)]
pub struct DeleteDeploymentResponse {
    pub job_id: String,
    pub server_id: String,
    pub dns: DeleteServerDnsRecordsResponse,
    pub server: ServerDeleteResponse,
}

pub async fn delete_deployment(
    pool: &SqlitePool,
    job_id: &str,
    request: DeleteDeploymentRequest,
) -> AppResult<DeleteDeploymentResponse> {
    let job = get_job(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?
        .ok_or_else(|| AppError::not_found("deployment job", job_id.to_string()))?;

    let deployment = deployment_job_from_background(job)
        .ok_or_else(|| AppError::not_found("deployment job", job_id.to_string()))?;

    let summary = deployment.summary.ok_or_else(|| {
        AppError::BadRequest(
            "Only completed deployments with a service summary can be deleted".to_string(),
        )
    })?;

    if deployment.status != super::jobs::DeploymentJobStatus::Completed {
        return Err(AppError::BadRequest(
            "Only completed deployments can be deleted from the services page".to_string(),
        ));
    }

    let server_id = summary.server_id.trim().to_string();
    if server_id.is_empty() {
        return Err(AppError::BadRequest(
            "Deployment summary is missing server_id".to_string(),
        ));
    }

    let dns = delete_linked_dns_records(pool, &summary, request.dns_record_ids).await?;
    let server = match delete_server(pool, &server_id).await {
        Ok(response) => response,
        Err(AppError::NotFound { .. }) => ServerDeleteResponse {
            server_id: server_id.clone(),
            action: ServerDeleteAction::Removed,
            status: server_status::DELETED.to_string(),
            still_deleting: false,
        },
        Err(error) => return Err(error),
    };

    soft_delete_job(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?;

    Ok(DeleteDeploymentResponse {
        job_id: job_id.to_string(),
        server_id,
        dns,
        server,
    })
}

pub async fn preview_deployment_dns_deletions(
    pool: &SqlitePool,
    job_id: &str,
) -> AppResult<Vec<ServerDnsDeleteCandidate>> {
    let summary = deployment_summary_for_job(pool, job_id).await?;
    let records = collect_deployment_dns_records(pool, &summary).await?;
    preview_dns_deletions_for_records(pool, &records).await
}

async fn deployment_summary_for_job(
    pool: &SqlitePool,
    job_id: &str,
) -> AppResult<DeploymentJobSummary> {
    let job = get_job(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?
        .ok_or_else(|| AppError::not_found("deployment job", job_id.to_string()))?;

    let deployment = deployment_job_from_background(job)
        .ok_or_else(|| AppError::not_found("deployment job", job_id.to_string()))?;

    deployment.summary.ok_or_else(|| {
        AppError::BadRequest(
            "Only completed deployments with a service summary have DNS records".to_string(),
        )
    })
}

async fn delete_linked_dns_records(
    pool: &SqlitePool,
    summary: &DeploymentJobSummary,
    dns_record_ids: Vec<String>,
) -> AppResult<DeleteServerDnsRecordsResponse> {
    let ids: Vec<String> = dns_record_ids
        .into_iter()
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty())
        .collect();

    if ids.is_empty() {
        return Ok(DeleteServerDnsRecordsResponse {
            deleted_count: 0,
            cloudflare_deleted_count: 0,
            failures: Vec::new(),
        });
    }

    let records = collect_deployment_dns_records(pool, summary).await?;
    let preview = preview_dns_deletions_for_records(pool, &records).await?;
    let response = delete_dns_records_from_candidates(
        pool,
        preview,
        DeleteServerDnsRecordsRequest {
            dns_record_ids: ids,
        },
        "this deployment",
    )
    .await?;

    if !response.failures.is_empty() {
        let first = &response.failures[0];
        return Err(AppError::BadRequest(format!(
            "DNS delete failed for {}: {}",
            first.dns_record_id, first.message
        )));
    }

    Ok(response)
}

async fn collect_deployment_dns_records(
    pool: &SqlitePool,
    summary: &DeploymentJobSummary,
) -> AppResult<Vec<DnsRecord>> {
    let mut seen = HashSet::new();
    let mut records = Vec::new();
    let server_id = summary.server_id.trim();

    if !server_id.is_empty() {
        let linked = dns_record::list(
            pool,
            &DnsRecordListParams {
                domain_id: None,
                server_id: Some(server_id.to_string()),
            },
        )
        .await?;
        for record in linked {
            if seen.insert(record.id.clone()) {
                records.push(record);
            }
        }
    }

    let ipv4 = summary
        .ipv4
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());
    let app_domain = summary
        .app_domain
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty());

    if ipv4.is_some() || app_domain.is_some() {
        let all = dns_record::list(
            pool,
            &DnsRecordListParams {
                domain_id: None,
                server_id: None,
            },
        )
        .await?;

        for record in all {
            if !deployment_dns_record_matches(summary, &record) {
                continue;
            }
            if seen.insert(record.id.clone()) {
                records.push(record);
            }
        }
    }

    Ok(records)
}

fn deployment_dns_record_matches(summary: &DeploymentJobSummary, record: &DnsRecord) -> bool {
    let server_id = summary.server_id.trim();
    let server_matches = record
        .server_id
        .as_deref()
        .map(str::trim)
        .is_none_or(|linked| linked.is_empty() || linked == server_id);

    if let Some(ipv4) = summary
        .ipv4
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    {
        if is_a_or_aaaa(&record.record_type)
            && record.value.trim().eq_ignore_ascii_case(ipv4)
            && server_matches
        {
            return true;
        }
    }

    if let Some(app_domain) = summary
        .app_domain
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    {
        if record_hostname_matches(record, app_domain) && server_matches {
            return true;
        }
    }

    false
}

fn is_a_or_aaaa(record_type: &str) -> bool {
    matches!(
        record_type.trim().to_ascii_uppercase().as_str(),
        "A" | "AAAA"
    )
}

fn record_hostname_matches(record: &DnsRecord, hostname: &str) -> bool {
    let target = hostname.trim().to_ascii_lowercase();
    if target.is_empty() {
        return false;
    }

    record
        .full_hostname
        .as_deref()
        .map(str::trim)
        .is_some_and(|value| value.eq_ignore_ascii_case(&target))
}

#[cfg(test)]
mod dns_collect_tests {
    use super::*;
    use crate::entities::dns_record::CreateDnsRecord;

    #[tokio::test]
    async fn collect_deployment_dns_records_matches_ipv4_and_hostname() {
        let pool = crate::db::connect("sqlite::memory:")
            .await
            .expect("test db");

        let domain = crate::entities::domain::create(
            &pool,
            crate::entities::domain::CreateDomain {
                name: "example.com".to_string(),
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
                porkbun_account_id: None,
                arvan_account_id: None,
                dns_provider: None,
                whois_privacy: None,
                status: None,
                notes: None,
            },
        )
        .await
        .expect("domain");

        let by_ip = dns_record::create(
            &pool,
            CreateDnsRecord {
                domain_id: domain.id.clone(),
                server_id: None,
                record_type: "A".to_string(),
                host: Some("mail".to_string()),
                full_hostname: Some("mail.example.com".to_string()),
                value: "203.0.113.55".to_string(),
                ttl: None,
                priority: None,
                proxied: None,
                notes: None,
            },
        )
        .await
        .expect("dns by ip");

        let summary = DeploymentJobSummary {
            app: "madmail".to_string(),
            server_id: "srv_test".to_string(),
            server_label: "madmail".to_string(),
            ipv4: Some("203.0.113.55".to_string()),
            app_domain: Some("mail.example.com".to_string()),
            dns_record_created: true,
        };

        let records = collect_deployment_dns_records(&pool, &summary)
            .await
            .expect("records");

        assert_eq!(records.len(), 1);
        assert_eq!(records[0].id, by_ip.id);
    }
}

#[cfg(test)]
mod tests {
    use super::super::jobs::DeploymentJobSummary;
    use super::*;
    use crate::background_jobs::{complete_job, create_job, list_jobs, CreateBackgroundJob};
    use crate::entities::server::{self, CreateServer};
    use serde_json::json;

    fn completed_deployment_summary(server_id: &str) -> DeploymentJobSummary {
        DeploymentJobSummary {
            app: "bedrud".to_string(),
            server_id: server_id.to_string(),
            server_label: "bedrud".to_string(),
            ipv4: Some("203.0.113.10".to_string()),
            app_domain: Some("meet.example.com".to_string()),
            dns_record_created: true,
        }
    }

    #[tokio::test]
    async fn delete_deployment_succeeds_when_server_already_removed() {
        let pool = crate::db::connect("sqlite::memory:")
            .await
            .expect("test db");

        let server = server::create(
            &pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: "bedrud".to_string(),
                hostname: None,
                ipv4: None,
                ipv6: None,
                region: None,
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
                status: Some("active".to_string()),
                tags: None,
                notes: None,
                last_backup_at: None,
            },
        )
        .await
        .expect("server should insert");

        let job_id = create_job(
            &pool,
            CreateBackgroundJob {
                job_type: "deployment".to_string(),
                title: "Deploy bedrud".to_string(),
                payload: None,
            },
        )
        .await
        .expect("job should insert");

        complete_job(
            &pool,
            &job_id,
            "Deployed",
            Some(json!(completed_deployment_summary(&server.id))),
        )
        .await
        .expect("job should complete");

        server::delete(&pool, &server.id)
            .await
            .expect("server should hard-delete");

        let response = delete_deployment(
            &pool,
            &job_id,
            DeleteDeploymentRequest {
                dns_record_ids: Vec::new(),
            },
        )
        .await
        .expect("deployment should delete even without server row");

        assert_eq!(response.job_id, job_id);
        assert_eq!(response.server_id, server.id);
        assert!(!response.server.still_deleting);

        let jobs = list_jobs(&pool, 50).await.expect("jobs should list");
        assert!(!jobs.iter().any(|job| job.id == job_id));
    }

    #[tokio::test]
    async fn delete_deployment_soft_hides_job_from_lists() {
        let pool = crate::db::connect("sqlite::memory:")
            .await
            .expect("test db");

        let server = server::create(
            &pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: "bedrud".to_string(),
                hostname: None,
                ipv4: None,
                ipv6: None,
                region: None,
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
                status: Some("active".to_string()),
                tags: None,
                notes: None,
                last_backup_at: None,
            },
        )
        .await
        .expect("server should insert");

        let job_id = create_job(
            &pool,
            CreateBackgroundJob {
                job_type: "deployment".to_string(),
                title: "Deploy bedrud".to_string(),
                payload: None,
            },
        )
        .await
        .expect("job should insert");

        complete_job(
            &pool,
            &job_id,
            "Deployed",
            Some(json!(completed_deployment_summary(&server.id))),
        )
        .await
        .expect("job should complete");

        delete_deployment(
            &pool,
            &job_id,
            DeleteDeploymentRequest {
                dns_record_ids: Vec::new(),
            },
        )
        .await
        .expect("deployment should delete");

        let jobs = list_jobs(&pool, 50).await.expect("jobs should list");
        assert!(!jobs.iter().any(|job| job.id == job_id));

        let hidden = get_job(&pool, &job_id)
            .await
            .expect("lookup should succeed");
        assert!(hidden.is_none());
    }
}
