use std::collections::HashMap;
use std::time::{Duration, Instant};

use serde::Serialize;
use tokio::sync::RwLock;
use uuid::Uuid;

use crate::error::{AppError, AppResult};

use super::identity::{
    build_authorize_url, exchange_authorization_code, generate_pkce_pair, list_subscriptions,
    tenant_from_id_token, AzureOAuthConfig, AzureSubscription,
};

const PENDING_TTL: Duration = Duration::from_secs(10 * 60);
const SESSION_TTL: Duration = Duration::from_secs(30 * 60);

#[derive(Debug, Clone)]
struct PendingOAuth {
    code_verifier: String,
    tenant_hint: String,
    created_at: Instant,
}

#[derive(Debug, Clone)]
pub struct OAuthSession {
    pub tenant_id: String,
    pub client_id: String,
    pub refresh_token: String,
    pub access_token: String,
    pub subscriptions: Vec<AzureSubscription>,
    pub created_at: Instant,
}

#[derive(Clone, Default)]
pub struct AzureOAuthStore {
    pending: std::sync::Arc<RwLock<HashMap<String, PendingOAuth>>>,
    sessions: std::sync::Arc<RwLock<HashMap<String, OAuthSession>>>,
}

#[derive(Debug, Serialize)]
pub struct AuthorizeResponse {
    pub authorize_url: String,
    pub state: String,
}

#[derive(Debug, Serialize)]
pub struct OAuthExchangeResponse {
    pub oauth_session_id: String,
    pub tenant_id: String,
    pub subscriptions: Vec<AzureSubscription>,
}

impl AzureOAuthStore {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn create_authorize_url(
        &self,
        config: &AzureOAuthConfig,
    ) -> AppResult<AuthorizeResponse> {
        self.prune_expired().await;

        let state = Uuid::new_v4().to_string();
        let (code_verifier, code_challenge) = generate_pkce_pair();
        let authorize_url = build_authorize_url(config, &state, &code_challenge);

        self.pending.write().await.insert(
            state.clone(),
            PendingOAuth {
                code_verifier,
                tenant_hint: "organizations".to_string(),
                created_at: Instant::now(),
            },
        );

        Ok(AuthorizeResponse {
            authorize_url,
            state,
        })
    }

    pub async fn exchange_code(
        &self,
        config: &AzureOAuthConfig,
        state: &str,
        code: &str,
        tenant_id: Option<&str>,
    ) -> AppResult<OAuthExchangeResponse> {
        self.prune_expired().await;

        let state = state.trim();
        let code = code.trim();
        if state.is_empty() || code.is_empty() {
            return Err(AppError::BadRequest(
                "state and code are required for OAuth exchange".to_string(),
            ));
        }

        let pending = self.pending.write().await.remove(state).ok_or_else(|| {
            AppError::BadRequest("OAuth state expired or invalid — start sign-in again".to_string())
        })?;

        let tenant = tenant_id
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or(pending.tenant_hint.as_str());

        let http = reqwest::Client::new();
        let tokens =
            exchange_authorization_code(&http, config, tenant, code, &pending.code_verifier)
                .await?;

        let refresh_token = tokens
            .refresh_token
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .ok_or_else(|| {
                AppError::BadRequest(
                    "Azure did not return a refresh token — ensure offline_access scope is granted"
                        .to_string(),
                )
            })?
            .to_string();

        let subscriptions = list_subscriptions(&http, &tokens.access_token).await?;

        let resolved_tenant = tenant_id
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string)
            .or_else(|| tokens.id_token.as_deref().and_then(tenant_from_id_token))
            .unwrap_or_else(|| "organizations".to_string());

        let oauth_session_id = Uuid::new_v4().to_string();
        self.sessions.write().await.insert(
            oauth_session_id.clone(),
            OAuthSession {
                tenant_id: resolved_tenant,
                client_id: config.client_id.clone(),
                refresh_token,
                access_token: tokens.access_token,
                subscriptions,
                created_at: Instant::now(),
            },
        );

        let session = self
            .sessions
            .read()
            .await
            .get(&oauth_session_id)
            .cloned()
            .ok_or_else(|| AppError::BadRequest("failed to persist OAuth session".to_string()))?;

        Ok(OAuthExchangeResponse {
            oauth_session_id,
            tenant_id: session.tenant_id,
            subscriptions: session.subscriptions,
        })
    }

    pub async fn take_session(&self, oauth_session_id: &str) -> AppResult<OAuthSession> {
        self.prune_expired().await;

        let session_id = oauth_session_id.trim();
        if session_id.is_empty() {
            return Err(AppError::BadRequest(
                "oauth_session_id is required".to_string(),
            ));
        }

        self.sessions
            .write()
            .await
            .remove(session_id)
            .ok_or_else(|| {
                AppError::BadRequest("OAuth session expired or invalid — sign in again".to_string())
            })
    }

    async fn prune_expired(&self) {
        let now = Instant::now();

        {
            let mut pending = self.pending.write().await;
            pending.retain(|_, value| now.duration_since(value.created_at) < PENDING_TTL);
        }

        {
            let mut sessions = self.sessions.write().await;
            sessions.retain(|_, value| now.duration_since(value.created_at) < SESSION_TTL);
        }
    }
}
