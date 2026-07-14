use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::background_jobs::{BackgroundJobResponse, BackgroundJobStatus};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum DeploymentJobStatus {
    Pending,
    Running,
    Completed,
    Failed,
}

impl From<BackgroundJobStatus> for DeploymentJobStatus {
    fn from(status: BackgroundJobStatus) -> Self {
        match status {
            BackgroundJobStatus::Pending => Self::Pending,
            BackgroundJobStatus::Running => Self::Running,
            BackgroundJobStatus::Completed => Self::Completed,
            BackgroundJobStatus::Failed => Self::Failed,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeploymentJobSummary {
    pub app: String,
    pub server_id: String,
    pub server_label: String,
    pub ipv4: Option<String>,
    pub app_domain: Option<String>,
    pub dns_record_created: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct DeploymentJobResponse {
    pub id: String,
    pub status: DeploymentJobStatus,
    pub message: Option<String>,
    pub summary: Option<DeploymentJobSummary>,
    pub started_at: String,
    pub finished_at: Option<String>,
}

pub fn deployment_job_from_background(job: BackgroundJobResponse) -> Option<DeploymentJobResponse> {
    if job.job_type != "deployment" {
        return None;
    }

    let summary = job
        .summary
        .and_then(|value| serde_json::from_value::<DeploymentJobSummary>(value).ok());

    Some(DeploymentJobResponse {
        id: job.id,
        status: job.status.into(),
        message: job.message,
        summary,
        started_at: job.started_at,
        finished_at: job.finished_at,
    })
}

pub fn deployment_summary_to_value(summary: &DeploymentJobSummary) -> Option<Value> {
    serde_json::to_value(summary).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::background_jobs::BackgroundJobStatus;

    fn sample_background_job(job_type: &str) -> BackgroundJobResponse {
        BackgroundJobResponse {
            id: "job-1".to_string(),
            job_type: job_type.to_string(),
            status: BackgroundJobStatus::Completed,
            title: "Deploy madmail".to_string(),
            message: Some("madmail deployed on mail.example.com".to_string()),
            payload: None,
            summary: Some(serde_json::json!({
                "app": "madmail",
                "server_id": "server-1",
                "server_label": "madmail",
                "ipv4": "203.0.113.10",
                "app_domain": "mail.example.com",
                "dns_record_created": true
            })),
            started_at: "2026-01-01T00:00:00Z".to_string(),
            finished_at: Some("2026-01-01T00:10:00Z".to_string()),
            created_at: "2026-01-01T00:00:00Z".to_string(),
            updated_at: "2026-01-01T00:10:00Z".to_string(),
            has_log_archive: false,
        }
    }

    #[test]
    fn deployment_job_from_background_rejects_other_job_types() {
        let job = sample_background_job("linode_sync");
        assert!(deployment_job_from_background(job).is_none());
    }

    #[test]
    fn deployment_job_from_background_maps_summary() {
        let mapped = deployment_job_from_background(sample_background_job("deployment"))
            .expect("deployment job should map");

        assert_eq!(mapped.id, "job-1");
        assert_eq!(mapped.status, DeploymentJobStatus::Completed);
        assert_eq!(
            mapped.message.as_deref(),
            Some("madmail deployed on mail.example.com")
        );

        let summary = mapped.summary.expect("summary should parse");
        assert_eq!(summary.app, "madmail");
        assert_eq!(summary.server_id, "server-1");
        assert_eq!(summary.server_label, "madmail");
        assert_eq!(summary.ipv4.as_deref(), Some("203.0.113.10"));
        assert_eq!(summary.app_domain.as_deref(), Some("mail.example.com"));
        assert!(summary.dns_record_created);
    }

    #[test]
    fn deployment_summary_round_trips_through_json() {
        let summary = DeploymentJobSummary {
            app: "bedrud".to_string(),
            server_id: "server-2".to_string(),
            server_label: "bedrud".to_string(),
            ipv4: Some("198.51.100.4".to_string()),
            app_domain: None,
            dns_record_created: false,
        };

        let value = deployment_summary_to_value(&summary).expect("summary serializes");
        let parsed: DeploymentJobSummary =
            serde_json::from_value(value).expect("summary deserializes");

        assert_eq!(parsed.app, "bedrud");
        assert_eq!(parsed.server_id, "server-2");
        assert!(!parsed.dns_record_created);
    }
}
