use std::sync::Arc;
use std::time::{Duration, Instant};

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::sync::RwLock;
use uuid::Uuid;

use crate::error::{AppError, AppResult};

pub const AZURE_MANAGEMENT_SCOPE: &str = "https://management.azure.com/.default";
pub const AZURE_DELEGATED_SCOPE: &str = "https://management.azure.com/user_impersonation";

const DEFAULT_AUTHORITY_HOST: &str = "login.microsoftonline.com";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AzureAuthKind {
    ServicePrincipal,
    UserOauth,
}

impl AzureAuthKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::ServicePrincipal => "service_principal",
            Self::UserOauth => "user_oauth",
        }
    }

    pub fn parse(value: &str) -> AppResult<Self> {
        match value.trim() {
            "service_principal" => Ok(Self::ServicePrincipal),
            "user_oauth" => Ok(Self::UserOauth),
            _ => Err(AppError::BadRequest(format!(
                "unknown Azure auth kind: {value}"
            ))),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AzureAuth {
    pub tenant_id: String,
    pub client_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_secret: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub refresh_token: Option<String>,
    pub subscription_id: String,
    #[serde(default = "default_auth_kind_enum")]
    pub auth_kind: AzureAuthKind,
}

fn default_auth_kind_enum() -> AzureAuthKind {
    AzureAuthKind::ServicePrincipal
}

impl AzureAuth {
    pub fn service_principal(
        tenant_id: String,
        client_id: String,
        client_secret: String,
        subscription_id: String,
    ) -> Self {
        Self {
            tenant_id,
            client_id,
            client_secret: Some(client_secret),
            refresh_token: None,
            subscription_id,
            auth_kind: AzureAuthKind::ServicePrincipal,
        }
    }

    pub fn user_oauth(
        tenant_id: String,
        client_id: String,
        client_secret: Option<String>,
        refresh_token: String,
        subscription_id: String,
    ) -> Self {
        Self {
            tenant_id,
            client_id,
            client_secret,
            refresh_token: Some(refresh_token),
            subscription_id,
            auth_kind: AzureAuthKind::UserOauth,
        }
    }
}

#[derive(Debug, Clone)]
pub struct AzureOAuthConfig {
    pub client_id: String,
    pub client_secret: Option<String>,
    pub redirect_uri: String,
}

impl AzureOAuthConfig {
    pub fn from_env() -> Option<Self> {
        let client_id = std::env::var("AZURE_OAUTH_CLIENT_ID")
            .ok()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())?;

        let client_secret = std::env::var("AZURE_OAUTH_CLIENT_SECRET")
            .ok()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty());

        let redirect_uri = std::env::var("AZURE_OAUTH_REDIRECT_URI")
            .ok()
            .map(|value| value.trim().to_string())
            .filter(|value| !value.is_empty())
            .unwrap_or_else(|| "http://localhost:5173/azure/oauth/callback".to_string());

        Some(Self {
            client_id,
            client_secret,
            redirect_uri,
        })
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AzureSubscription {
    pub subscription_id: String,
    pub display_name: String,
    pub state: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct OAuthTokens {
    pub access_token: String,
    #[serde(default)]
    pub expires_in: Option<u64>,
    #[serde(default)]
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub id_token: Option<String>,
}

#[derive(Debug, Clone)]
struct CachedToken {
    access_token: String,
    expires_at: Instant,
}

#[derive(Debug, Clone)]
pub struct TokenCredential {
    http: reqwest::Client,
    auth: AzureAuth,
    token_cache: Arc<RwLock<Option<CachedToken>>>,
}

impl TokenCredential {
    pub fn new(auth: AzureAuth) -> AppResult<Self> {
        validate_auth(&auth)?;
        Ok(Self {
            http: reqwest::Client::new(),
            auth,
            token_cache: Arc::new(RwLock::new(None)),
        })
    }

    pub async fn access_token(&self) -> AppResult<String> {
        {
            let guard = self.token_cache.read().await;
            if let Some(token) = guard.as_ref() {
                if token.expires_at > Instant::now() + Duration::from_secs(60) {
                    return Ok(token.access_token.clone());
                }
            }
        }

        let payload = match self.auth.auth_kind {
            AzureAuthKind::ServicePrincipal => self.request_client_credentials_token().await?,
            AzureAuthKind::UserOauth => self.request_refresh_token().await?,
        };

        let expires_in = payload.expires_in.unwrap_or(3599);
        let cached = CachedToken {
            access_token: payload.access_token.clone(),
            expires_at: Instant::now() + Duration::from_secs(expires_in.saturating_sub(30)),
        };
        *self.token_cache.write().await = Some(cached);
        Ok(payload.access_token)
    }

    async fn request_client_credentials_token(&self) -> AppResult<OAuthTokens> {
        let client_secret = self
            .auth
            .client_secret
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .ok_or_else(|| {
                AppError::BadRequest("Azure service principal is missing client_secret".to_string())
            })?;

        let token_url = token_endpoint(&self.auth.tenant_id);
        let form = vec![
            ("grant_type", "client_credentials"),
            ("client_id", self.auth.client_id.as_str()),
            ("client_secret", client_secret),
            ("scope", AZURE_MANAGEMENT_SCOPE),
        ];

        self.post_token_form(&token_url, &form).await
    }

    async fn request_refresh_token(&self) -> AppResult<OAuthTokens> {
        let refresh_token = self
            .auth
            .refresh_token
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .ok_or_else(|| {
                AppError::BadRequest("Azure OAuth account is missing refresh_token".to_string())
            })?;

        let token_url = token_endpoint(&self.auth.tenant_id);
        let scopes = delegated_scopes();
        let mut form = vec![
            ("grant_type", "refresh_token"),
            ("client_id", self.auth.client_id.as_str()),
            ("refresh_token", refresh_token),
            ("scope", scopes.as_str()),
        ];

        if let Some(client_secret) = self
            .auth
            .client_secret
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            form.push(("client_secret", client_secret));
        }

        self.post_token_form(&token_url, &form).await
    }

    async fn post_token_form(
        &self,
        token_url: &str,
        form: &[(&str, &str)],
    ) -> AppResult<OAuthTokens> {
        let response = self
            .http
            .post(token_url)
            .form(form)
            .send()
            .await
            .map_err(|error| {
                AppError::BadRequest(format!("Azure OAuth token request failed: {error}"))
            })?;

        parse_token_response(response).await
    }
}

pub fn validate_auth(auth: &AzureAuth) -> AppResult<()> {
    let tenant_id = auth.tenant_id.trim();
    let client_id = auth.client_id.trim();
    let subscription_id = auth.subscription_id.trim();

    if tenant_id.is_empty() || client_id.is_empty() || subscription_id.is_empty() {
        return Err(AppError::BadRequest(
            "tenant_id, client_id, and subscription_id are required".to_string(),
        ));
    }

    match auth.auth_kind {
        AzureAuthKind::ServicePrincipal => {
            let secret = auth
                .client_secret
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty());
            if secret.is_none() {
                return Err(AppError::BadRequest(
                    "client_secret is required for service principal auth".to_string(),
                ));
            }
        }
        AzureAuthKind::UserOauth => {
            let refresh = auth
                .refresh_token
                .as_deref()
                .map(str::trim)
                .filter(|value| !value.is_empty());
            if refresh.is_none() {
                return Err(AppError::BadRequest(
                    "refresh_token is required for user OAuth auth".to_string(),
                ));
            }
        }
    }

    Ok(())
}

pub fn normalize_auth(mut auth: AzureAuth) -> AppResult<AzureAuth> {
    auth.tenant_id = auth.tenant_id.trim().to_string();
    auth.client_id = auth.client_id.trim().to_string();
    auth.subscription_id = auth.subscription_id.trim().to_string();
    auth.client_secret = auth
        .client_secret
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    auth.refresh_token = auth
        .refresh_token
        .map(|value| value.trim().to_string())
        .filter(|value| !value.is_empty());
    validate_auth(&auth)?;
    Ok(auth)
}

pub fn build_authorize_url(config: &AzureOAuthConfig, state: &str, code_challenge: &str) -> String {
    let scopes = delegated_scopes();
    format!(
        "https://{DEFAULT_AUTHORITY_HOST}/organizations/oauth2/v2.0/authorize\
         ?client_id={}&response_type=code&redirect_uri={}&response_mode=query\
         &scope={}&state={}&code_challenge={}&code_challenge_method=S256",
        urlencoding(config.client_id.as_str()),
        urlencoding(config.redirect_uri.as_str()),
        urlencoding(&scopes),
        urlencoding(state),
        urlencoding(code_challenge),
    )
}

pub fn generate_pkce_pair() -> (String, String) {
    let verifier = URL_SAFE_NO_PAD.encode(Uuid::new_v4().as_bytes())
        + &URL_SAFE_NO_PAD.encode(Uuid::new_v4().as_bytes());
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

pub async fn exchange_authorization_code(
    http: &reqwest::Client,
    config: &AzureOAuthConfig,
    tenant_id: &str,
    code: &str,
    code_verifier: &str,
) -> AppResult<OAuthTokens> {
    let token_url = token_endpoint(tenant_id);
    let scopes = delegated_scopes();
    let mut form = vec![
        ("grant_type", "authorization_code"),
        ("client_id", config.client_id.as_str()),
        ("code", code),
        ("redirect_uri", config.redirect_uri.as_str()),
        ("code_verifier", code_verifier),
        ("scope", scopes.as_str()),
    ];

    if let Some(client_secret) = config
        .client_secret
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
    {
        form.push(("client_secret", client_secret));
    }

    let response = http
        .post(token_url)
        .form(&form)
        .send()
        .await
        .map_err(|error| {
            AppError::BadRequest(format!("Azure OAuth code exchange failed: {error}"))
        })?;

    parse_token_response(response).await
}

pub async fn list_subscriptions(
    http: &reqwest::Client,
    access_token: &str,
) -> AppResult<Vec<AzureSubscription>> {
    let url = "https://management.azure.com/subscriptions?api-version=2020-01-01";
    let response = http
        .get(url)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|error| {
            AppError::BadRequest(format!("Azure subscriptions request failed: {error}"))
        })?;

    let status = response.status();
    let body = response.text().await.map_err(|error| {
        AppError::BadRequest(format!("Azure subscriptions read failed: {error}"))
    })?;

    if !status.is_success() {
        return Err(AppError::BadRequest(format_azure_error(
            status.as_u16(),
            &body,
        )));
    }

    let payload: SubscriptionListResponse = serde_json::from_str(&body).map_err(|error| {
        AppError::BadRequest(format!("Azure subscriptions parse failed: {error}"))
    })?;

    Ok(payload
        .value
        .into_iter()
        .map(|item| AzureSubscription {
            subscription_id: item.subscription_id,
            display_name: item.display_name,
            state: item.state,
        })
        .collect())
}

#[derive(Debug, Deserialize)]
struct SubscriptionListResponse {
    #[serde(default)]
    value: Vec<SubscriptionListItem>,
}

#[derive(Debug, Deserialize)]
struct SubscriptionListItem {
    #[serde(rename = "subscriptionId")]
    subscription_id: String,
    #[serde(rename = "displayName")]
    display_name: String,
    #[serde(default)]
    state: Option<String>,
}

async fn parse_token_response(response: reqwest::Response) -> AppResult<OAuthTokens> {
    let status = response.status();
    let body = response
        .text()
        .await
        .map_err(|error| AppError::BadRequest(format!("Azure OAuth token read failed: {error}")))?;

    if !status.is_success() {
        return Err(AppError::BadRequest(format_azure_error(
            status.as_u16(),
            &body,
        )));
    }

    serde_json::from_str(&body)
        .map_err(|error| AppError::BadRequest(format!("Azure OAuth token parse failed: {error}")))
}

fn token_endpoint(tenant_id: &str) -> String {
    format!("https://{DEFAULT_AUTHORITY_HOST}/{tenant_id}/oauth2/v2.0/token")
}

fn delegated_scopes() -> String {
    format!("openid profile offline_access {AZURE_DELEGATED_SCOPE}")
}

fn urlencoding(value: &str) -> String {
    url::form_urlencoded::byte_serialize(value.as_bytes()).collect()
}

#[derive(Debug, Deserialize)]
struct AzureErrorResponse {
    error: Option<String>,
    error_description: Option<String>,
    #[serde(default)]
    _error_codes: Vec<i64>,
}

pub fn tenant_from_id_token(id_token: &str) -> Option<String> {
    let payload = id_token.split('.').nth(1)?;
    let decoded = URL_SAFE_NO_PAD.decode(payload).ok()?;
    let json: serde_json::Value = serde_json::from_slice(&decoded).ok()?;
    json.get("tid")
        .and_then(|value| value.as_str())
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .map(str::to_string)
}

fn format_azure_error(http_status: u16, body: &str) -> String {
    if let Ok(parsed) = serde_json::from_str::<AzureErrorResponse>(body) {
        if let Some(description) = parsed
            .error_description
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
        {
            let code = parsed.error.unwrap_or_default();
            if code.is_empty() {
                return format!("HTTP {http_status}: {description}");
            }
            return format!("HTTP {http_status}: {code} — {description}");
        }
    }

    let snippet: String = body.chars().take(240).collect();
    format!("Azure OAuth request failed (HTTP {http_status}): {snippet}")
}

#[cfg(test)]
mod tests {
    use super::{generate_pkce_pair, validate_auth, AzureAuth, AzureAuthKind};

    #[test]
    fn pkce_challenge_is_url_safe() {
        let (verifier, challenge) = generate_pkce_pair();
        assert!(!verifier.is_empty());
        assert!(!challenge.is_empty());
        assert!(!challenge.contains('+'));
        assert!(!challenge.contains('/'));
    }

    #[test]
    fn validate_service_principal_requires_secret() {
        let auth = AzureAuth {
            tenant_id: "tenant".to_string(),
            client_id: "client".to_string(),
            client_secret: None,
            refresh_token: None,
            subscription_id: "sub".to_string(),
            auth_kind: AzureAuthKind::ServicePrincipal,
        };
        assert!(validate_auth(&auth).is_err());
    }

    #[test]
    fn validate_user_oauth_requires_refresh_token() {
        let auth = AzureAuth {
            tenant_id: "tenant".to_string(),
            client_id: "client".to_string(),
            client_secret: None,
            refresh_token: None,
            subscription_id: "sub".to_string(),
            auth_kind: AzureAuthKind::UserOauth,
        };
        assert!(validate_auth(&auth).is_err());
    }
}
