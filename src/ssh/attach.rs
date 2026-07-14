use axum::extract::ws::{Message, WebSocket};
use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use bytes::Bytes;
use futures_util::{SinkExt, StreamExt};
use tokio::sync::broadcast;

use super::manager::{SshSessionHandle, SshSessionManager};
use super::protocol::{HistoryChunk, WsClientMessage, WsServerMessage};
use super::store;

async fn send_ws_message(
    ws_sink: &mut futures_util::stream::SplitSink<WebSocket, Message>,
    msg: WsServerMessage,
) -> bool {
    // Prefer compact binary frames for PTY output (no JSON/base64 on the hot path).
    if let Some(frame) = msg.to_binary_frame() {
        return ws_sink.send(Message::Binary(frame.into())).await.is_ok();
    }
    ws_sink
        .send(Message::Text(msg.to_json().into()))
        .await
        .is_ok()
}

pub async fn attach_ssh_websocket(
    session_id: String,
    websocket: WebSocket,
    manager: SshSessionManager,
) {
    let pool = manager.pool().clone();
    let row = match store::get_session(&pool, &session_id).await {
        Ok(row) => row,
        Err(_) => return,
    };

    let handle = match manager.get_handle(&session_id).await {
        Ok(handle) => handle,
        Err(_) => {
            let (mut ws_sink, _) = websocket.split();
            let message = row
                .error_message
                .clone()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or_else(|| {
                    "ssh session is not active on this server (restart or disconnect)".to_string()
                });
            let _ = send_ws_message(&mut ws_sink, WsServerMessage::Error { message }).await;
            let _ = send_ws_message(&mut ws_sink, WsServerMessage::Closed).await;
            return;
        }
    };

    bridge_attached_websocket(session_id, websocket, manager, handle, row).await;
}

async fn bridge_attached_websocket(
    session_id: String,
    websocket: WebSocket,
    manager: SshSessionManager,
    handle: std::sync::Arc<SshSessionHandle>,
    row: store::SshSessionRow,
) {
    let (mut ws_sink, mut ws_stream) = websocket.split();
    let pool = manager.pool().clone();

    let session_msg = WsServerMessage::Session {
        id: row.id.clone(),
        status: row.status.clone(),
        label: row.label.clone(),
        host: row.host.clone(),
        port: u16::try_from(row.port.max(0)).unwrap_or(22),
        username: row.username.clone(),
        error_message: row.error_message.clone(),
    };
    if !send_ws_message(&mut ws_sink, session_msg).await {
        return;
    }

    let history = match store::load_output_history(&pool, &session_id).await {
        Ok(chunks) => chunks,
        Err(err) => {
            tracing::warn!(session_id = %session_id, "failed to load ssh history: {err}");
            Vec::new()
        }
    };

    if !history.is_empty() {
        let chunks = history
            .into_iter()
            .map(|chunk| HistoryChunk {
                stream: chunk.stream,
                data: BASE64.encode(chunk.data),
            })
            .collect();
        if !send_ws_message(&mut ws_sink, WsServerMessage::History { chunks }).await {
            return;
        }
    }

    let mut event_rx = handle.event_tx.subscribe();

    let mut ws_to_ssh = tokio::spawn(async move {
        while let Some(result) = ws_stream.next().await {
            let message = match result {
                Ok(message) => message,
                Err(_) => break,
            };

            match message {
                Message::Text(text) => {
                    let parsed: WsClientMessage = match serde_json::from_str(&text) {
                        Ok(parsed) => parsed,
                        Err(_) => continue,
                    };

                    match parsed {
                        WsClientMessage::Stdin { data } => {
                            let bytes = match BASE64.decode(data) {
                                Ok(bytes) => Bytes::from(bytes),
                                Err(_) => continue,
                            };
                            manager.send_stdin(&handle, bytes);
                        }
                        WsClientMessage::Resize { cols, rows } => {
                            manager.send_resize(&handle, cols, rows);
                        }
                        WsClientMessage::Close => break,
                    }
                }
                Message::Binary(data) => {
                    manager.send_stdin(&handle, Bytes::from(data.to_vec()));
                }
                Message::Close(_) => break,
                Message::Ping(_) | Message::Pong(_) => {}
            }
        }
    });

    loop {
        tokio::select! {
            event = event_rx.recv() => {
                match event {
                    Ok(msg) => {
                        let is_terminal = matches!(
                            msg,
                            WsServerMessage::Closed | WsServerMessage::ExitStatus { .. }
                        );
                        if !send_ws_message(&mut ws_sink, msg).await {
                            break;
                        }
                        if is_terminal {
                            break;
                        }
                    }
                    Err(broadcast::error::RecvError::Lagged(_)) => continue,
                    Err(broadcast::error::RecvError::Closed) => break,
                }
            }
            _ = &mut ws_to_ssh => break,
        }
    }

    ws_to_ssh.abort();
}
