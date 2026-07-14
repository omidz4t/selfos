use std::collections::HashMap;
use std::sync::Arc;

use serde::Serialize;
use tokio::sync::RwLock;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum IntrospectJobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

#[derive(Debug, Clone, Serialize)]
pub struct IntrospectJobSummary {
    pub hostname: Option<String>,
    pub os_name: Option<String>,
    pub os_version: Option<String>,
    pub cpu_cores: Option<i64>,
    pub ram_gb: Option<i64>,
    pub storage_gb: Option<i64>,
    pub systemd_units: usize,
    pub discovered_services: usize,
}

#[derive(Debug, Clone, Serialize)]
pub struct IntrospectJobResponse {
    pub id: String,
    pub server_id: String,
    pub status: IntrospectJobStatus,
    pub message: Option<String>,
    pub summary: Option<IntrospectJobSummary>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

#[derive(Debug, Clone)]
struct IntrospectJobRecord {
    server_id: String,
    status: IntrospectJobStatus,
    message: Option<String>,
    summary: Option<IntrospectJobSummary>,
    started_at: String,
    finished_at: Option<String>,
}

#[derive(Clone, Default)]
pub struct IntrospectJobManager {
    jobs: Arc<RwLock<HashMap<String, IntrospectJobRecord>>>,
}

impl IntrospectJobManager {
    pub async fn create_job(&self, server_id: &str) -> String {
        let id = Uuid::new_v4().to_string();
        let record = IntrospectJobRecord {
            server_id: server_id.to_owned(),
            status: IntrospectJobStatus::Pending,
            message: None,
            summary: None,
            started_at: chrono::Utc::now().to_rfc3339(),
            finished_at: None,
        };

        self.jobs.write().await.insert(id.clone(), record);
        id
    }

    pub async fn set_running(&self, job_id: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = IntrospectJobStatus::Running;
            job.message = Some("Connecting over SSH…".to_string());
        }
    }

    pub async fn complete(&self, job_id: &str, summary: IntrospectJobSummary, message: &str) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = IntrospectJobStatus::Completed;
            job.message = Some(message.to_string());
            job.summary = Some(summary);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn fail(&self, job_id: &str, message: String) {
        let mut guard = self.jobs.write().await;
        if let Some(job) = guard.get_mut(job_id) {
            job.status = IntrospectJobStatus::Failed;
            job.message = Some(message);
            job.finished_at = Some(chrono::Utc::now().to_rfc3339());
        }
    }

    pub async fn get(&self, job_id: &str) -> Option<IntrospectJobResponse> {
        let guard = self.jobs.read().await;
        guard.get(job_id).map(|job| IntrospectJobResponse {
            id: job_id.to_string(),
            server_id: job.server_id.clone(),
            status: job.status,
            message: job.message.clone(),
            summary: job.summary.clone(),
            started_at: job.started_at.clone(),
            finished_at: job.finished_at.clone(),
        })
    }
}
