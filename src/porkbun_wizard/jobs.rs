use std::collections::HashMap;
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum PorkbunWizardJobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct PorkbunWizardJobSummary {
    pub porkbun_account_id: String,
    pub domains_created: usize,
    pub domains_updated: usize,
    pub domains_skipped: usize,
    pub dns_created: usize,
    pub dns_skipped: usize,
    pub domains_with_dns_errors: usize,
    /// Domains whose registry NS point at Cloudflare (parked / DNS on CF).
    #[serde(default)]
    pub domains_cloudflare_ns: usize,
    /// Domains where `cloudflare_account_id` was set or confirmed during this sync.
    #[serde(default)]
    pub cloudflare_accounts_linked: usize,
    pub invoices_created: usize,
    pub invoices_updated: usize,
    pub renewal_prices_fetched: usize,
    pub renewal_price_errors: usize,
    pub balance_display: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct PorkbunWizardJobResponse {
    pub id: String,
    pub status: PorkbunWizardJobStatus,
    pub message: Option<String>,
    pub summary: Option<PorkbunWizardJobSummary>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

#[derive(Debug, Clone)]
struct PorkbunWizardJobRecord {
    status: PorkbunWizardJobStatus,
    message: Option<String>,
    summary: Option<PorkbunWizardJobSummary>,
    started_at: String,
    finished_at: Option<String>,
}

#[derive(Clone, Default)]
pub struct PorkbunWizardJobManager {
    jobs: Arc<RwLock<HashMap<String, PorkbunWizardJobRecord>>>,
}

impl PorkbunWizardJobManager {
    pub async fn create_job(&self) -> String {
        let id = Uuid::new_v4().to_string();
        let record = PorkbunWizardJobRecord {
            status: PorkbunWizardJobStatus::Pending,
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
            job.status = PorkbunWizardJobStatus::Running;
            job.message = Some(message.to_string());
        }
    }

    pub async fn complete(&self, job_id: &str, summary: PorkbunWizardJobSummary, message: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = PorkbunWizardJobStatus::Completed;
            job.message = Some(message.to_string());
            job.summary = Some(summary);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn fail(&self, job_id: &str, message: String) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = PorkbunWizardJobStatus::Failed;
            job.message = Some(message);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn get(&self, job_id: &str) -> Option<PorkbunWizardJobResponse> {
        let guard = self.jobs.read().await;
        guard.get(job_id).map(|job| PorkbunWizardJobResponse {
            id: job_id.to_string(),
            status: job.status,
            message: job.message.clone(),
            summary: job.summary.clone(),
            started_at: job.started_at.clone(),
            finished_at: job.finished_at.clone(),
        })
    }
}
