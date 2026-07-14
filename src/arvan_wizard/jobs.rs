use std::collections::HashMap;
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ArvanWizardJobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct ArvanWizardJobSummary {
    pub arvan_account_id: Option<String>,
    pub servers_created: usize,
    pub servers_updated: usize,
    pub servers_skipped: usize,
    pub domains_created: usize,
    pub domains_updated: usize,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cdn_domain_count: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub monthly_estimate_display: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct ArvanWizardJobResponse {
    pub id: String,
    pub status: ArvanWizardJobStatus,
    pub message: Option<String>,
    pub summary: Option<ArvanWizardJobSummary>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

#[derive(Debug, Clone)]
struct ArvanWizardJobRecord {
    status: ArvanWizardJobStatus,
    message: Option<String>,
    summary: Option<ArvanWizardJobSummary>,
    started_at: String,
    finished_at: Option<String>,
}

#[derive(Clone, Default)]
pub struct ArvanWizardJobManager {
    jobs: Arc<RwLock<HashMap<String, ArvanWizardJobRecord>>>,
}

impl ArvanWizardJobManager {
    pub async fn create_job(&self) -> String {
        let id = Uuid::new_v4().to_string();
        let record = ArvanWizardJobRecord {
            status: ArvanWizardJobStatus::Pending,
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
            job.status = ArvanWizardJobStatus::Running;
            job.message = Some(message.to_string());
        }
    }

    pub async fn complete(&self, job_id: &str, summary: ArvanWizardJobSummary, message: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = ArvanWizardJobStatus::Completed;
            job.message = Some(message.to_string());
            job.summary = Some(summary);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn fail(&self, job_id: &str, message: String) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = ArvanWizardJobStatus::Failed;
            job.message = Some(message);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn get(&self, job_id: &str) -> Option<ArvanWizardJobResponse> {
        let guard = self.jobs.read().await;
        guard.get(job_id).map(|job| ArvanWizardJobResponse {
            id: job_id.to_string(),
            status: job.status,
            message: job.message.clone(),
            summary: job.summary.clone(),
            started_at: job.started_at.clone(),
            finished_at: job.finished_at.clone(),
        })
    }
}
