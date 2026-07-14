use std::sync::Arc;

use russh::client::{self, AuthResult, Handler};
use russh::keys::key::PrivateKeyWithHashAlg;
use russh::keys::PrivateKey;
use russh::Error as RusshError;

use super::protocol::SshConnectConfig;

pub(crate) struct SshClientHandler;

impl Handler for SshClientHandler {
    type Error = RusshError;

    async fn check_server_key(
        &mut self,
        _server_public_key: &russh::keys::PublicKey,
    ) -> Result<bool, Self::Error> {
        Ok(true)
    }
}

pub(crate) async fn authenticate(
    session: &mut client::Handle<SshClientHandler>,
    config: &SshConnectConfig,
) -> Result<(), String> {
    if let Some(password) = config.password.as_deref() {
        match session
            .authenticate_password(&config.username, password)
            .await
        {
            Ok(AuthResult::Success) => return Ok(()),
            Ok(other) => return Err(format!("password auth rejected: {other:?}")),
            Err(err) => return Err(err.to_string()),
        }
    }

    if let Some(private_key) = config.private_key.as_deref() {
        let key = PrivateKey::from_openssh(private_key).map_err(|err| err.to_string())?;
        let rsa_hash = session
            .best_supported_rsa_hash()
            .await
            .map_err(|err| err.to_string())?
            .flatten();
        let key = PrivateKeyWithHashAlg::new(Arc::new(key), rsa_hash);
        match session.authenticate_publickey(&config.username, key).await {
            Ok(AuthResult::Success) => return Ok(()),
            Ok(other) => return Err(format!("public key auth rejected: {other:?}")),
            Err(err) => return Err(err.to_string()),
        }
    }

    Err("no ssh credentials provided (password or private_key required)".to_string())
}
