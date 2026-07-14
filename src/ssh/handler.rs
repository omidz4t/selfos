use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, State,
    },
    response::IntoResponse,
};

use crate::state::AppState;

use super::attach::attach_ssh_websocket;

/// Attach a WebSocket client to a persisted SSH session.
pub async fn ssh_session_websocket_handler(
    ws: WebSocketUpgrade,
    Path(session_id): Path<String>,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_ssh_attach(socket, session_id, state))
}

async fn handle_ssh_attach(socket: WebSocket, session_id: String, state: AppState) {
    let _connection_guard = state.track_websocket_connection();
    attach_ssh_websocket(session_id, socket, state.ssh_sessions()).await;
}

/// Legacy direct-connect endpoint kept for compatibility; clients should use
/// `POST /api/v1/ssh-sessions` + `/ws/ssh/{id}` instead.
pub async fn ssh_websocket_handler(
    ws: WebSocketUpgrade,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_legacy_ssh_socket(socket, state))
}

async fn handle_legacy_ssh_socket(mut socket: WebSocket, state: AppState) {
    let _connection_guard = state.track_websocket_connection();

    let connect_payload = loop {
        match socket.recv().await {
            Some(Ok(Message::Text(text))) => break text,
            Some(Ok(Message::Close(_))) | None => return,
            Some(Ok(Message::Ping(_) | Message::Pong(_) | Message::Binary(_))) => continue,
            Some(Err(_)) => return,
        }
    };

    let config: super::protocol::SshConnectConfig = match serde_json::from_str(&connect_payload) {
        Ok(config) => config,
        Err(err) => {
            let _ = socket
                .send(Message::Text(
                    super::protocol::WsServerMessage::Error {
                        message: format!("invalid connect payload: {err}"),
                    }
                    .to_json()
                    .into(),
                ))
                .await;
            return;
        }
    };

    let label = format!("{}@{}:{}", config.username, config.host, config.port);
    let req = super::protocol::CreateSshSessionRequest {
        label,
        host: config.host.clone(),
        port: config.port,
        username: config.username.clone(),
        password: config.password.clone(),
        private_key: config.private_key.clone(),
        command: config.command.clone(),
    };

    let session = match state.ssh_sessions().create_session(req).await {
        Ok(session) => session,
        Err(err) => {
            let _ = socket
                .send(Message::Text(
                    super::protocol::WsServerMessage::Error {
                        message: err.to_string(),
                    }
                    .to_json()
                    .into(),
                ))
                .await;
            return;
        }
    };

    attach_ssh_websocket(session.id, socket, state.ssh_sessions()).await;
}
