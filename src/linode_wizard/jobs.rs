use std::collections::HashMap;
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum LinodeWizardJobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct LinodeWizardJobSummary {
    pub linode_account_id: Option<String>,
    pub servers_created: usize,
    pub servers_updated: usize,
    pub servers_skipped: usize,
    pub invoices_created: usize,
    pub invoices_updated: usize,
    pub invoices_skipped: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct LinodeWizardJobResponse {
    pub id: String,
    pub status: LinodeWizardJobStatus,
    pub message: Option<String>,
    pub summary: Option<LinodeWizardJobSummary>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

#[derive(Debug, Clone)]
struct LinodeWizardJobRecord {
    status: LinodeWizardJobStatus,
    message: Option<String>,
    summary: Option<LinodeWizardJobSummary>,
    started_at: String,
    finished_at: Option<String>,
}

#[derive(Clone, Default)]
pub struct LinodeWizardJobManager {
    jobs: Arc<RwLock<HashMap<String, LinodeWizardJobRecord>>>,
}

impl LinodeWizardJobManager {
    pub async fn create_job(&self) -> String {
        let id = Uuid::new_v4().to_string();
        let record = LinodeWizardJobRecord {
            status: LinodeWizardJobStatus::Pending,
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
            job.status = LinodeWizardJobStatus::Running;
            job.message = Some(message.to_string());
        }
    }

    pub async fn complete(&self, job_id: &str, summary: LinodeWizardJobSummary, message: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = LinodeWizardJobStatus::Completed;
            job.message = Some(message.to_string());
            job.summary = Some(summary);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn fail(&self, job_id: &str, message: String) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = LinodeWizardJobStatus::Failed;
            job.message = Some(message);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn get(&self, job_id: &str) -> Option<LinodeWizardJobResponse> {
        let guard = self.jobs.read().await;
        guard.get(job_id).map(|job| LinodeWizardJobResponse {
            id: job_id.to_string(),
            status: job.status,
            message: job.message.clone(),
            summary: job.summary.clone(),
            started_at: job.started_at.clone(),
            finished_at: job.finished_at.clone(),
        })
    }
}
