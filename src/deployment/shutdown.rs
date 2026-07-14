use sqlx::SqlitePool;

use crate::background_jobs::get_job;
use crate::error::{AppError, AppResult};
use crate::linode_wizard::{shutdown_server, ServerShutdownResponse};

use super::jobs::deployment_job_from_background;

#[derive(Debug, serde::Serialize)]
pub struct ShutdownDeploymentResponse {
    pub job_id: String,
    pub server: ServerShutdownResponse,
}

pub async fn shutdown_deployment(
    pool: &SqlitePool,
    job_id: &str,
) -> AppResult<ShutdownDeploymentResponse> {
    let job = get_job(pool, job_id)
        .await
        .map_err(AppError::BadRequest)?
        .ok_or_else(|| AppError::not_found("deployment job", job_id.to_string()))?;

    let deployment = deployment_job_from_background(job)
        .ok_or_else(|| AppError::not_found("deployment job", job_id.to_string()))?;

    let summary = deployment.summary.ok_or_else(|| {
        AppError::BadRequest(
            "Only completed deployments with a service summary can be shut down".to_string(),
        )
    })?;

    if deployment.status != super::jobs::DeploymentJobStatus::Completed {
        return Err(AppError::BadRequest(
            "Only completed deployments can be shut down from the services page".to_string(),
        ));
    }

    let server_id = summary.server_id.trim().to_string();
    if server_id.is_empty() {
        return Err(AppError::BadRequest(
            "Deployment summary is missing server_id".to_string(),
        ));
    }

    let server = shutdown_server(pool, &server_id).await?;

    Ok(ShutdownDeploymentResponse {
        job_id: job_id.to_string(),
        server,
    })
}

#[cfg(test)]
mod tests {
    use super::super::jobs::DeploymentJobSummary;
    use super::*;
    use crate::background_jobs::{complete_job, create_job, CreateBackgroundJob};
    use crate::entities::server::{self, CreateServer};
    use serde_json::json;

    fn completed_deployment_summary(server_id: &str) -> DeploymentJobSummary {
        DeploymentJobSummary {
            app: "madmail".to_string(),
            server_id: server_id.to_string(),
            server_label: "madmail".to_string(),
            ipv4: Some("203.0.113.10".to_string()),
            app_domain: Some("mail.example.com".to_string()),
            dns_record_created: true,
        }
    }

    #[tokio::test]
    async fn shutdown_deployment_rejects_non_linode_server() {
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
                name: "madmail".to_string(),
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
                title: "Deploy madmail".to_string(),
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

        let error = shutdown_deployment(&pool, &job_id)
            .await
            .expect_err("non-linode server should fail");

        assert!(error
            .to_string()
            .contains("Only Linode-linked servers can be shut down"));
    }

    #[tokio::test]
    async fn shutdown_deployment_rejects_pending_job_without_summary() {
        let pool = crate::db::connect("sqlite::memory:")
            .await
            .expect("test db");

        let job_id = create_job(
            &pool,
            CreateBackgroundJob {
                job_type: "deployment".to_string(),
                title: "Deploy madmail".to_string(),
                payload: None,
            },
        )
        .await
        .expect("job should insert");

        let error = shutdown_deployment(&pool, &job_id)
            .await
            .expect_err("pending job should fail");

        assert!(error
            .to_string()
            .contains("Only completed deployments with a service summary"));
    }
}
