use std::collections::HashMap;
use std::sync::Arc;

use bytes::Bytes;
use tokio::sync::{broadcast, mpsc, RwLock};
use uuid::Uuid;

use crate::error::{AppError, AppResult};
use sqlx::SqlitePool;

use super::protocol::{
    CreateSshSessionRequest, SshConnectConfig, SshSessionResponse, SshSessionStatus,
    WsServerMessage,
};
use super::runtime::{run_ssh_session, WriteCommand};
use super::store::{self, SshSessionRow};

const EVENT_BUFFER: usize = 512;

pub struct SshSessionHandle {
    pub meta: SshSessionRow,
    pub event_tx: broadcast::Sender<WsServerMessage>,
    command_tx: mpsc::UnboundedSender<WriteCommand>,
}

#[derive(Clone)]
pub struct SshSessionManager {
    pool: SqlitePool,
    sessions: Arc<RwLock<HashMap<String, Arc<SshSessionHandle>>>>,
}

impl SshSessionManager {
    pub async fn new(pool: SqlitePool) -> AppResult<Self> {
        store::close_stale_sessions(&pool).await?;
        Ok(Self {
            pool,
            sessions: Arc::new(RwLock::new(HashMap::new())),
        })
    }

    pub fn pool(&self) -> &SqlitePool {
        &self.pool
    }

    pub async fn create_session(
        &self,
        req: CreateSshSessionRequest,
    ) -> AppResult<SshSessionResponse> {
        let id = Uuid::new_v4().to_string();
        let config = SshConnectConfig {
            host: req.host.clone(),
            port: req.port,
            username: req.username.clone(),
            password: req.password,
            private_key: req.private_key,
            command: req.command,
        };

        store::insert_session(
            &self.pool,
            &id,
            &req.label,
            &req.host,
            req.port,
            &req.username,
        )
        .await?;

        let row = store::get_session(&self.pool, &id).await?;
        let (event_tx, _) = broadcast::channel(EVENT_BUFFER);
        let (command_tx, command_rx) = mpsc::unbounded_channel();

        let handle = Arc::new(SshSessionHandle {
            meta: row.clone(),
            event_tx: event_tx.clone(),
            command_tx,
        });

        self.sessions.write().await.insert(id.clone(), handle);

        let pool = self.pool.clone();
        let manager = self.clone();
        let session_id = id.clone();
        tokio::spawn(async move {
            run_ssh_session(session_id.clone(), config, pool, event_tx, command_rx).await;
            manager.sessions.write().await.remove(&session_id);
        });

        Ok(row_to_response(&row))
    }

    pub async fn list_sessions(&self) -> AppResult<Vec<SshSessionResponse>> {
        let rows = store::list_active_sessions(&self.pool).await?;
        Ok(rows.iter().map(row_to_response).collect())
    }

    pub async fn get_session(&self, id: &str) -> AppResult<SshSessionResponse> {
        let row = store::get_session(&self.pool, id).await?;
        Ok(row_to_response(&row))
    }

    pub async fn get_handle(&self, id: &str) -> AppResult<Arc<SshSessionHandle>> {
        if let Some(handle) = self.sessions.read().await.get(id).cloned() {
            return Ok(handle);
        }

        let row = store::get_session(&self.pool, id).await?;
        if row.closed_at.is_some()
            || matches!(
                SshSessionStatus::parse(&row.status),
                Some(SshSessionStatus::Closed)
            )
        {
            return Err(AppError::not_found("active ssh session", id));
        }

        Err(AppError::not_found("active ssh session", id))
    }

    pub async fn refresh_meta(&self, id: &str) -> AppResult<SshSessionRow> {
        let row = store::get_session(&self.pool, id).await?;
        if let Some(handle) = self.sessions.read().await.get(id) {
            // Meta is cloned at creation; attach uses fresh DB read.
            let _ = handle;
        }
        Ok(row)
    }

    pub async fn rename_session(&self, id: &str, label: &str) -> AppResult<SshSessionResponse> {
        let trimmed = label.trim();
        if trimmed.is_empty() {
            return Err(AppError::BadRequest("label is required".to_string()));
        }

        store::update_session_label(&self.pool, id, trimmed).await?;
        let row = store::get_session(&self.pool, id).await?;
        Ok(row_to_response(&row))
    }

    pub async fn disconnect_session(&self, id: &str) -> AppResult<()> {
        if let Some(handle) = self.sessions.write().await.remove(id) {
            let _ = handle.command_tx.send(WriteCommand::Shutdown);
        }

        store::update_session_status(&self.pool, id, SshSessionStatus::Closed, None).await?;
        Ok(())
    }

    pub async fn active_count(&self) -> AppResult<i64> {
        store::count_active_sessions(&self.pool).await
    }

    pub fn send_resize(&self, handle: &SshSessionHandle, cols: u32, rows: u32) {
        let _ = handle.command_tx.send(WriteCommand::Resize { cols, rows });
    }

    pub fn send_stdin(&self, handle: &SshSessionHandle, data: Bytes) {
        let _ = handle.command_tx.send(WriteCommand::Stdin(data));
    }
}

fn row_to_response(row: &SshSessionRow) -> SshSessionResponse {
    SshSessionResponse {
        id: row.id.clone(),
        label: row.label.clone(),
        host: row.host.clone(),
        port: u16::try_from(row.port.max(0)).unwrap_or(22),
        username: row.username.clone(),
        status: row.status.clone(),
        error_message: row.error_message.clone(),
        cols: u32::try_from(row.cols.max(0)).unwrap_or(80),
        rows: u32::try_from(row.rows.max(0)).unwrap_or(24),
        created_at: row.created_at.clone(),
        updated_at: row.updated_at.clone(),
    }
}
