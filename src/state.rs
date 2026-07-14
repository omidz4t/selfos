use std::sync::{
    atomic::{AtomicUsize, Ordering},
    Arc, RwLock,
};

use sqlx::SqlitePool;

use crate::arvan_wizard::{preview::PreviewStore as ArvanPreviewStore, ArvanWizardJobManager};
use crate::azure_wizard::{
    preview::PreviewStore as AzurePreviewStore, AzureOAuthConfig, AzureOAuthStore,
    AzureWizardJobManager,
};
use crate::background_jobs::JobLogHub;
use crate::cloudflare_wizard::{
    preview::PreviewStore as CloudflarePreviewStore, CloudflareWizardJobManager,
};
use crate::error::AppResult;
use crate::hetzner_wizard::{
    preview::PreviewStore as HetznerPreviewStore, HetznerWizardJobManager,
};
use crate::linode_wizard::{preview::PreviewStore as LinodePreviewStore, LinodeWizardJobManager};
use crate::ovh_wizard::{preview::PreviewStore as OvhPreviewStore, OvhWizardJobManager};
use crate::porkbun_wizard::{
    preview::PreviewStore as PorkbunPreviewStore, PorkbunWizardJobManager,
};
use crate::server_introspect::IntrospectJobManager;
use crate::ssh::SshSessionManager;

/// Decrements the active WebSocket counter when dropped.
pub struct WebSocketConnectionGuard {
    counter: Arc<AtomicUsize>,
}

impl Drop for WebSocketConnectionGuard {
    fn drop(&mut self) {
        self.counter.fetch_sub(1, Ordering::Relaxed);
    }
}

/// Shared application state injected into all HTTP handlers.
#[derive(Clone)]
pub struct AppState {
    /// Replaceable so database import can hot-reload without a full process restart.
    pool: Arc<RwLock<SqlitePool>>,
    database_url: String,
    websocket_connections: Arc<AtomicUsize>,
    ssh_sessions: SshSessionManager,
    introspect_jobs: IntrospectJobManager,
    cloudflare_wizard_jobs: CloudflareWizardJobManager,
    cloudflare_wizard_previews: CloudflarePreviewStore,
    hetzner_wizard_jobs: HetznerWizardJobManager,
    hetzner_wizard_previews: HetznerPreviewStore,
    linode_wizard_jobs: LinodeWizardJobManager,
    linode_wizard_previews: LinodePreviewStore,
    ovh_wizard_jobs: OvhWizardJobManager,
    ovh_wizard_previews: OvhPreviewStore,
    arvan_wizard_jobs: ArvanWizardJobManager,
    arvan_wizard_previews: ArvanPreviewStore,
    azure_wizard_jobs: AzureWizardJobManager,
    azure_wizard_previews: AzurePreviewStore,
    azure_oauth: AzureOAuthStore,
    azure_oauth_config: Option<AzureOAuthConfig>,
    porkbun_wizard_jobs: PorkbunWizardJobManager,
    porkbun_wizard_previews: PorkbunPreviewStore,
    job_logs: JobLogHub,
}

impl AppState {
    pub async fn new(pool: SqlitePool, database_url: String) -> AppResult<Self> {
        let ssh_sessions = SshSessionManager::new(pool.clone()).await?;
        Ok(Self {
            pool: Arc::new(RwLock::new(pool)),
            database_url,
            websocket_connections: Arc::new(AtomicUsize::new(0)),
            ssh_sessions,
            introspect_jobs: IntrospectJobManager::default(),
            cloudflare_wizard_jobs: CloudflareWizardJobManager::default(),
            cloudflare_wizard_previews: CloudflarePreviewStore,
            hetzner_wizard_jobs: HetznerWizardJobManager::default(),
            hetzner_wizard_previews: HetznerPreviewStore,
            linode_wizard_jobs: LinodeWizardJobManager::default(),
            linode_wizard_previews: LinodePreviewStore,
            ovh_wizard_jobs: OvhWizardJobManager::default(),
            ovh_wizard_previews: OvhPreviewStore,
            arvan_wizard_jobs: ArvanWizardJobManager::default(),
            arvan_wizard_previews: ArvanPreviewStore,
            azure_wizard_jobs: AzureWizardJobManager::default(),
            azure_wizard_previews: AzurePreviewStore,
            azure_oauth: AzureOAuthStore::new(),
            azure_oauth_config: AzureOAuthConfig::from_env(),
            porkbun_wizard_jobs: PorkbunWizardJobManager::default(),
            porkbun_wizard_previews: PorkbunPreviewStore,
            job_logs: JobLogHub::new(),
        })
    }

    pub fn ssh_sessions(&self) -> SshSessionManager {
        self.ssh_sessions.clone()
    }

    pub fn introspect_jobs(&self) -> &IntrospectJobManager {
        &self.introspect_jobs
    }

    pub fn cloudflare_wizard_jobs(&self) -> &CloudflareWizardJobManager {
        &self.cloudflare_wizard_jobs
    }

    pub fn cloudflare_wizard_previews(&self) -> &CloudflarePreviewStore {
        &self.cloudflare_wizard_previews
    }

    pub fn hetzner_wizard_jobs(&self) -> &HetznerWizardJobManager {
        &self.hetzner_wizard_jobs
    }

    pub fn hetzner_wizard_previews(&self) -> &HetznerPreviewStore {
        &self.hetzner_wizard_previews
    }

    pub fn linode_wizard_jobs(&self) -> &LinodeWizardJobManager {
        &self.linode_wizard_jobs
    }

    pub fn linode_wizard_previews(&self) -> &LinodePreviewStore {
        &self.linode_wizard_previews
    }

    pub fn ovh_wizard_jobs(&self) -> &OvhWizardJobManager {
        &self.ovh_wizard_jobs
    }

    pub fn ovh_wizard_previews(&self) -> &OvhPreviewStore {
        &self.ovh_wizard_previews
    }

    pub fn arvan_wizard_jobs(&self) -> &ArvanWizardJobManager {
        &self.arvan_wizard_jobs
    }

    pub fn arvan_wizard_previews(&self) -> &ArvanPreviewStore {
        &self.arvan_wizard_previews
    }

    pub fn azure_wizard_jobs(&self) -> &AzureWizardJobManager {
        &self.azure_wizard_jobs
    }

    pub fn azure_wizard_previews(&self) -> &AzurePreviewStore {
        &self.azure_wizard_previews
    }

    pub fn azure_oauth(&self) -> &AzureOAuthStore {
        &self.azure_oauth
    }

    pub fn azure_oauth_config(&self) -> &Option<AzureOAuthConfig> {
        &self.azure_oauth_config
    }

    pub fn porkbun_wizard_jobs(&self) -> &PorkbunWizardJobManager {
        &self.porkbun_wizard_jobs
    }

    pub fn porkbun_wizard_previews(&self) -> &PorkbunPreviewStore {
        &self.porkbun_wizard_previews
    }

    pub fn job_logs(&self) -> JobLogHub {
        self.job_logs.clone()
    }

    /// Cheap clone of the current SQLite pool (pool is internally ref-counted).
    ///
    /// Call sites that need `&SqlitePool` should pass `&state.pool()`.
    pub fn pool(&self) -> SqlitePool {
        self.pool
            .read()
            .expect("database pool lock poisoned")
            .clone()
    }

    /// Swap the live pool (used after database import). Closes the previous pool.
    pub async fn replace_pool(&self, new_pool: SqlitePool) {
        let old = {
            let mut guard = self.pool.write().expect("database pool lock poisoned");
            std::mem::replace(&mut *guard, new_pool)
        };
        old.close().await;
    }

    pub fn database_url(&self) -> &str {
        &self.database_url
    }

    pub fn websocket_connections(&self) -> usize {
        self.websocket_connections.load(Ordering::Relaxed)
    }

    pub fn track_websocket_connection(&self) -> WebSocketConnectionGuard {
        self.websocket_connections.fetch_add(1, Ordering::Relaxed);
        WebSocketConnectionGuard {
            counter: Arc::clone(&self.websocket_connections),
        }
    }
}
