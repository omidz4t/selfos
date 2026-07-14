use std::sync::Arc;

use bytes::Bytes;
use russh::client;
use russh::ChannelMsg;
use sqlx::SqlitePool;
use tokio::sync::{broadcast, mpsc};

use super::auth::{authenticate, SshClientHandler};
use super::protocol::{SshConnectConfig, SshSessionStatus, WsServerMessage};
use super::store;

pub enum WriteCommand {
    Stdin(Bytes),
    Resize { cols: u32, rows: u32 },
    Shutdown,
}

/// Queued history write so the SSH read path never waits on SQLite.
struct PersistChunk {
    stream: &'static str,
    data: Vec<u8>,
}

fn clamp_terminal_size(cols: u32, rows: u32) -> (u32, u32) {
    (cols.clamp(2, 500), rows.clamp(2, 500))
}

fn emit_event(event_tx: &broadcast::Sender<WsServerMessage>, event: WsServerMessage) {
    let _ = event_tx.send(event);
}

fn queue_persist(
    persist_tx: &mpsc::UnboundedSender<PersistChunk>,
    stream: &'static str,
    data: &[u8],
) {
    if data.is_empty() {
        return;
    }
    let _ = persist_tx.send(PersistChunk {
        stream,
        data: data.to_vec(),
    });
}

fn spawn_output_persister(
    pool: SqlitePool,
    session_id: String,
    mut persist_rx: mpsc::UnboundedReceiver<PersistChunk>,
) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        while let Some(chunk) = persist_rx.recv().await {
            if let Err(err) =
                store::append_output(&pool, &session_id, chunk.stream, &chunk.data).await
            {
                tracing::warn!(
                    session_id = %session_id,
                    stream = chunk.stream,
                    "failed to persist ssh output: {err}"
                );
            }
        }
    })
}

async fn fail_session(
    pool: &SqlitePool,
    session_id: &str,
    event_tx: &broadcast::Sender<WsServerMessage>,
    message: String,
) {
    let _ = store::update_session_status(pool, session_id, SshSessionStatus::Error, Some(&message))
        .await;
    emit_event(
        event_tx,
        WsServerMessage::Error {
            message: message.clone(),
        },
    );
    emit_event(event_tx, WsServerMessage::Closed);
}

pub async fn run_ssh_session(
    session_id: String,
    config: SshConnectConfig,
    pool: SqlitePool,
    event_tx: broadcast::Sender<WsServerMessage>,
    mut command_rx: mpsc::UnboundedReceiver<WriteCommand>,
) {
    let ssh_config = Arc::new(client::Config {
        inactivity_timeout: None,
        ..<_>::default()
    });

    let addr = (config.host.as_str(), config.port);
    let mut session = match client::connect(ssh_config, addr, SshClientHandler).await {
        Ok(session) => session,
        Err(err) => {
            fail_session(
                &pool,
                &session_id,
                &event_tx,
                format!("ssh connect failed: {err}"),
            )
            .await;
            return;
        }
    };

    if let Err(err) = authenticate(&mut session, &config).await {
        fail_session(
            &pool,
            &session_id,
            &event_tx,
            format!("ssh authentication failed: {err}"),
        )
        .await;
        return;
    }

    let channel = match session.channel_open_session().await {
        Ok(channel) => channel,
        Err(err) => {
            fail_session(
                &pool,
                &session_id,
                &event_tx,
                format!("failed to open ssh session channel: {err}"),
            )
            .await;
            return;
        }
    };

    if let Err(err) = channel
        .request_pty(false, "xterm-256color", 80, 24, 0, 0, &[])
        .await
    {
        fail_session(
            &pool,
            &session_id,
            &event_tx,
            format!("failed to request pty: {err}"),
        )
        .await;
        return;
    }

    if let Some(command) = config.command.as_deref() {
        if let Err(err) = channel.exec(true, command).await {
            fail_session(
                &pool,
                &session_id,
                &event_tx,
                format!("failed to execute remote command: {err}"),
            )
            .await;
            return;
        }
    } else if let Err(err) = channel.request_shell(true).await {
        fail_session(
            &pool,
            &session_id,
            &event_tx,
            format!("failed to start remote shell: {err}"),
        )
        .await;
        return;
    }

    if let Err(err) =
        store::update_session_status(&pool, &session_id, SshSessionStatus::Connected, None).await
    {
        tracing::warn!(session_id = %session_id, "failed to update session status: {err}");
    }
    emit_event(&event_tx, WsServerMessage::Connected);

    let (write_tx, mut write_rx) = mpsc::unbounded_channel::<WriteCommand>();
    let (persist_tx, persist_rx) = mpsc::unbounded_channel::<PersistChunk>();
    let (mut read_channel, write_channel) = channel.split();

    let persist_task = spawn_output_persister(pool.clone(), session_id.clone(), persist_rx);

    let event_tx_reader = event_tx.clone();
    let ssh_reader = tokio::spawn(async move {
        loop {
            let Some(msg) = read_channel.wait().await else {
                emit_event(&event_tx_reader, WsServerMessage::Closed);
                break;
            };

            let event = match msg {
                ChannelMsg::Data { data } => {
                    // Emit to WebSocket clients first — never block terminal I/O on SQLite.
                    queue_persist(&persist_tx, "stdout", &data);
                    WsServerMessage::Stdout {
                        data: data.to_vec(),
                    }
                }
                ChannelMsg::ExtendedData { data, .. } => {
                    queue_persist(&persist_tx, "stderr", &data);
                    WsServerMessage::Stderr {
                        data: data.to_vec(),
                    }
                }
                ChannelMsg::ExitStatus { exit_status } => {
                    emit_event(
                        &event_tx_reader,
                        WsServerMessage::ExitStatus { code: exit_status },
                    );
                    emit_event(&event_tx_reader, WsServerMessage::Closed);
                    break;
                }
                ChannelMsg::Eof | ChannelMsg::Close => {
                    emit_event(&event_tx_reader, WsServerMessage::Closed);
                    break;
                }
                _ => continue,
            };

            if event_tx_reader.send(event).is_err() {
                break;
            }
        }
        // Dropping persist_tx closes the channel so the writer can drain and exit.
        drop(persist_tx);
    });

    let write_to_ssh = tokio::spawn(async move {
        while let Some(command) = write_rx.recv().await {
            match command {
                WriteCommand::Stdin(bytes) => {
                    if write_channel.data_bytes(bytes).await.is_err() {
                        break;
                    }
                }
                WriteCommand::Resize { cols, rows } => {
                    let (cols, rows) = clamp_terminal_size(cols, rows);
                    let _ = write_channel.window_change(cols, rows, 0, 0).await;
                }
                WriteCommand::Shutdown => break,
            }
        }
        let _ = write_channel.eof().await;
    });

    let pool_forwarder = pool.clone();
    let session_id_forwarder = session_id.clone();
    let forward_commands = tokio::spawn(async move {
        while let Some(command) = command_rx.recv().await {
            let is_shutdown = matches!(command, WriteCommand::Shutdown);
            // Persist resize off the hot path so stdin is never queued behind SQLite.
            if let WriteCommand::Resize { cols, rows } = &command {
                let pool = pool_forwarder.clone();
                let session_id = session_id_forwarder.clone();
                let cols = *cols;
                let rows = *rows;
                tokio::spawn(async move {
                    let _ = store::update_session_resize(&pool, &session_id, cols, rows).await;
                });
            }
            if write_tx.send(command).is_err() {
                break;
            }
            if is_shutdown {
                break;
            }
        }
    });

    let _ = ssh_reader.await;
    write_to_ssh.abort();
    forward_commands.abort();
    // Drain remaining history writes so reconnect transcript stays complete.
    let _ = persist_task.await;

    let _ = store::update_session_status(&pool, &session_id, SshSessionStatus::Closed, None).await;
    emit_event(&event_tx, WsServerMessage::Closed);
}

#[cfg(test)]
mod tests {
    use super::clamp_terminal_size;

    #[test]
    fn clamp_terminal_size_enforces_bounds() {
        assert_eq!(clamp_terminal_size(1, 1), (2, 2));
        assert_eq!(clamp_terminal_size(80, 24), (80, 24));
        assert_eq!(clamp_terminal_size(9_999, 9_999), (500, 500));
    }
}
