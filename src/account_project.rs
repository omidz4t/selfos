//! Link servers created under provider accounts to the account's optional project.

use sqlx::SqlitePool;

use crate::entities::server_project::{self, CreateServerProject, ServerProjectListParams};
use crate::error::AppResult;

/// When a provider account has `project_id` set, attach new servers to that project.
pub async fn link_server_to_account_project(
    pool: &SqlitePool,
    project_id: Option<String>,
    server_id: &str,
) -> AppResult<()> {
    let project_id = project_id
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    let Some(project_id) = project_id else {
        return Ok(());
    };

    let existing = server_project::list(
        pool,
        &ServerProjectListParams {
            server_id: Some(server_id.to_string()),
            project_id: Some(project_id.clone()),
        },
    )
    .await?;
    if !existing.is_empty() {
        return Ok(());
    }

    server_project::create(
        pool,
        CreateServerProject {
            server_id: server_id.to_string(),
            project_id,
            role: None,
            assigned_at: None,
        },
    )
    .await?;

    Ok(())
}
