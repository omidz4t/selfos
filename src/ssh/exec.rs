use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use bytes::Bytes;
use russh::client;
use russh::ChannelMsg;
use tokio::sync::mpsc::UnboundedSender;

use super::auth::{authenticate, SshClientHandler};
use super::protocol::SshConnectConfig;

const DEFAULT_EXEC_TIMEOUT_SECS: u64 = 60;
const DEFAULT_UPLOAD_TIMEOUT_SECS: u64 = 600;

pub type SshOutputChunk = (bool, String);

/// Run a single remote command over SSH and return combined stdout/stderr.
pub async fn ssh_exec(config: &SshConnectConfig, command: &str) -> Result<String, String> {
    ssh_exec_with_timeout(config, command, DEFAULT_EXEC_TIMEOUT_SECS).await
}

/// Run a remote command with a custom inactivity timeout (seconds).
pub async fn ssh_exec_with_timeout(
    config: &SshConnectConfig,
    command: &str,
    timeout_secs: u64,
) -> Result<String, String> {
    ssh_exec_with_timeout_streaming(config, command, timeout_secs, None).await
}

/// Like [`ssh_exec_with_timeout`], but streams stdout/stderr chunks to an optional channel.
pub async fn ssh_exec_with_timeout_streaming(
    config: &SshConnectConfig,
    command: &str,
    timeout_secs: u64,
    chunk_tx: Option<UnboundedSender<SshOutputChunk>>,
) -> Result<String, String> {
    let ssh_config = Arc::new(client::Config {
        inactivity_timeout: None,
        ..<_>::default()
    });

    let addr = (config.host.as_str(), config.port);
    let mut session = client::connect(ssh_config, addr, SshClientHandler)
        .await
        .map_err(|err| format!("ssh connect failed: {err}"))?;

    authenticate(&mut session, config).await?;

    let channel = session
        .channel_open_session()
        .await
        .map_err(|err| format!("failed to open ssh channel: {err}"))?;

    channel
        .exec(true, command)
        .await
        .map_err(|err| format!("failed to execute remote command: {err}"))?;

    let (mut read_channel, write_channel) = channel.split();
    let mut output = String::new();
    let mut exit_status: Option<u32> = None;
    let deadline = tokio::time::Instant::now() + Duration::from_secs(timeout_secs);

    loop {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        let msg = tokio::time::timeout(remaining, read_channel.wait())
            .await
            .map_err(|_| "ssh command timed out".to_string())?
            .ok_or_else(|| "ssh channel closed unexpectedly".to_string())?;

        match msg {
            ChannelMsg::Data { data } => {
                let chunk = String::from_utf8_lossy(&data).to_string();
                output.push_str(&chunk);
                if let Some(tx) = chunk_tx.as_ref() {
                    let _ = tx.send((false, chunk));
                }
            }
            ChannelMsg::ExtendedData { data, .. } => {
                let chunk = String::from_utf8_lossy(&data).to_string();
                output.push_str(&chunk);
                if let Some(tx) = chunk_tx.as_ref() {
                    let _ = tx.send((true, chunk));
                }
            }
            ChannelMsg::ExitStatus {
                exit_status: status,
            } => {
                exit_status = Some(status);
            }
            ChannelMsg::Eof | ChannelMsg::Close => break,
            _ => {}
        }
    }

    if let Some(status) = exit_status.filter(|status| *status != 0) {
        return Err(format!(
            "remote command exited with status {status}: {output}"
        ));
    }

    let _ = write_channel.close().await;
    let _ = session
        .disconnect(russh::Disconnect::ByApplication, "", "")
        .await;

    Ok(output)
}

/// Upload bytes to a remote path by streaming over SSH into `cat > path` (SCP-like).
///
/// Parent directories are created with `mkdir -p` first.
pub async fn ssh_upload_bytes(
    config: &SshConnectConfig,
    remote_path: &str,
    data: Vec<u8>,
) -> Result<(), String> {
    ssh_upload_bytes_with_timeout(config, remote_path, data, DEFAULT_UPLOAD_TIMEOUT_SECS).await
}

pub async fn ssh_upload_bytes_with_timeout(
    config: &SshConnectConfig,
    remote_path: &str,
    data: Vec<u8>,
    timeout_secs: u64,
) -> Result<(), String> {
    let remote_path = remote_path.trim();
    if remote_path.is_empty() || !remote_path.starts_with('/') {
        return Err("remote_path must be an absolute path".to_string());
    }
    if remote_path.contains('\0') || remote_path.contains('\n') {
        return Err("remote_path contains invalid characters".to_string());
    }

    let parent = Path::new(remote_path)
        .parent()
        .map(|p| p.to_string_lossy().into_owned())
        .filter(|p| !p.is_empty())
        .unwrap_or_else(|| "/".to_string());

    let ssh_config = Arc::new(client::Config {
        inactivity_timeout: None,
        window_size: 32 * 1024 * 1024,
        maximum_packet_size: 32 * 1024,
        ..<_>::default()
    });

    let addr = (config.host.as_str(), config.port);
    let mut session = client::connect(ssh_config, addr, SshClientHandler)
        .await
        .map_err(|err| format!("ssh connect failed: {err}"))?;

    authenticate(&mut session, config).await?;

    // Ensure parent directory exists.
    let mkdir_cmd = format!("mkdir -p {}", shell_single_quote(&parent));
    let mkdir_channel = session
        .channel_open_session()
        .await
        .map_err(|err| format!("failed to open ssh channel: {err}"))?;
    mkdir_channel
        .exec(true, mkdir_cmd.as_str())
        .await
        .map_err(|err| format!("failed to exec mkdir: {err}"))?;
    drain_channel_exit(mkdir_channel, timeout_secs, "mkdir").await?;

    let cat_cmd = format!("cat > {}", shell_single_quote(remote_path));
    let channel = session
        .channel_open_session()
        .await
        .map_err(|err| format!("failed to open ssh channel: {err}"))?;

    channel
        .exec(true, cat_cmd.as_str())
        .await
        .map_err(|err| format!("failed to start remote cat: {err}"))?;

    // Stream file body to remote stdin.
    let upload = async {
        channel
            .data_bytes(Bytes::from(data))
            .await
            .map_err(|err| format!("failed to stream upload data: {err}"))?;
        channel
            .eof()
            .await
            .map_err(|err| format!("failed to send EOF after upload: {err}"))?;
        drain_channel_exit(channel, timeout_secs, "upload").await
    };

    tokio::time::timeout(Duration::from_secs(timeout_secs), upload)
        .await
        .map_err(|_| "ssh upload timed out".to_string())??;

    let _ = session
        .disconnect(russh::Disconnect::ByApplication, "", "")
        .await;

    Ok(())
}

fn shell_single_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

async fn drain_channel_exit(
    mut channel: russh::Channel<client::Msg>,
    timeout_secs: u64,
    label: &str,
) -> Result<(), String> {
    let mut output = String::new();
    let mut exit_status: Option<u32> = None;
    let deadline = tokio::time::Instant::now() + Duration::from_secs(timeout_secs);

    loop {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        let msg = tokio::time::timeout(remaining, channel.wait())
            .await
            .map_err(|_| format!("ssh {label} timed out"))?
            .ok_or_else(|| format!("ssh channel closed during {label}"))?;

        match msg {
            ChannelMsg::Data { data } => {
                output.push_str(&String::from_utf8_lossy(&data));
            }
            ChannelMsg::ExtendedData { data, .. } => {
                output.push_str(&String::from_utf8_lossy(&data));
            }
            ChannelMsg::ExitStatus {
                exit_status: status,
            } => {
                exit_status = Some(status);
            }
            ChannelMsg::Eof | ChannelMsg::Close => break,
            _ => {}
        }
    }

    if let Some(status) = exit_status.filter(|status| *status != 0) {
        return Err(format!(
            "remote {label} exited with status {status}: {output}"
        ));
    }

    let _ = channel.close().await;
    Ok(())
}
