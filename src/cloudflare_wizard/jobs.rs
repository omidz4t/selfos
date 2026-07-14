use std::collections::HashMap;
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CloudflareWizardJobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct CloudflareWizardJobSummary {
    pub cloudflare_account_id: String,
    pub domains_created: usize,
    pub domains_updated: usize,
    pub domains_skipped: usize,
    pub dns_created: usize,
    pub dns_skipped: usize,
    pub zones_with_dns_errors: usize,
    pub invoices_created: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct CloudflareWizardJobResponse {
    pub id: String,
    pub status: CloudflareWizardJobStatus,
    pub message: Option<String>,
    pub summary: Option<CloudflareWizardJobSummary>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

#[derive(Debug, Clone)]
struct CloudflareWizardJobRecord {
    status: CloudflareWizardJobStatus,
    message: Option<String>,
    summary: Option<CloudflareWizardJobSummary>,
    started_at: String,
    finished_at: Option<String>,
}

#[derive(Clone, Default)]
pub struct CloudflareWizardJobManager {
    jobs: Arc<RwLock<HashMap<String, CloudflareWizardJobRecord>>>,
}

impl CloudflareWizardJobManager {
    pub async fn create_job(&self) -> String {
        let id = Uuid::new_v4().to_string();
        let record = CloudflareWizardJobRecord {
            status: CloudflareWizardJobStatus::Pending,
            message: None,
            summary: None,
            started_at: chrono::Utc::now().to_rfc3339(),
            finished_at: None,
        };

        self.jobs.write().await.insert(id.clone(), record);
        id
    }

    pub async fn set_running(&self, job_id: &str, message: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = CloudflareWizardJobStatus::Running;
            job.message = Some(message.to_string());
        }
    }

    pub async fn complete(&self, job_id: &str, summary: CloudflareWizardJobSummary, message: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = CloudflareWizardJobStatus::Completed;
            job.message = Some(message.to_string());
            job.summary = Some(summary);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn fail(&self, job_id: &str, message: String) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = CloudflareWizardJobStatus::Failed;
            job.message = Some(message);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn get(&self, job_id: &str) -> Option<CloudflareWizardJobResponse> {
        let guard = self.jobs.read().await;
        guard.get(job_id).map(|job| CloudflareWizardJobResponse {
            id: job_id.to_string(),
            status: job.status,
            message: job.message.clone(),
            summary: job.summary.clone(),
            started_at: job.started_at.clone(),
            finished_at: job.finished_at.clone(),
        })
    }
}
