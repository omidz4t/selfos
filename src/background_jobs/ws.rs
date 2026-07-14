use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Path, State,
    },
    response::IntoResponse,
};
use futures_util::{SinkExt, StreamExt};

use crate::background_jobs::store::get_job;
use crate::state::AppState;

use super::logs::JobLogHub;
use super::protocol::JobLogWsMessage;

pub async fn job_logs_websocket_handler(
    ws: WebSocketUpgrade,
    Path(job_id): Path<String>,
    State(state): State<AppState>,
) -> impl IntoResponse {
    ws.on_upgrade(move |socket| handle_job_logs(socket, job_id, state))
}

async fn handle_job_logs(socket: WebSocket, job_id: String, state: AppState) {
    let _connection_guard = state.track_websocket_connection();
    let hub = state.job_logs();
    let pool = state.pool();

    let job = match get_job(&pool, &job_id).await {
        Ok(Some(job)) => job,
        Ok(None) => {
            send_error(socket, "job not found").await;
            return;
        }
        Err(err) => {
            send_error(socket, &err).await;
            return;
        }
    };

    let (mut ws_sink, mut ws_stream) = socket.split();

    if let Some(logger) = hub.get(&job_id).await {
        let history = logger.history().await;
        let payload = JobLogWsMessage::History { lines: history }.to_json();
        if ws_sink.send(Message::Text(payload.into())).await.is_err() {
            return;
        }

        let mut receiver = logger.subscribe();
        loop {
            tokio::select! {
                incoming = ws_stream.next() => {
                    match incoming {
                        Some(Ok(Message::Close(_))) | None => return,
                        Some(Ok(Message::Ping(payload))) => {
                            if ws_sink.send(Message::Pong(payload)).await.is_err() {
                                return;
                            }
                        }
                        Some(Ok(_)) => {}
                        Some(Err(_)) => return,
                    }
                }
                line = receiver.recv() => {
                    match line {
                        Ok(line) => {
                            let payload = JobLogWsMessage::Line { line }.to_json();
                            if ws_sink.send(Message::Text(payload.into())).await.is_err() {
                                return;
                            }
                        }
                        Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => continue,
                        Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                    }
                }
            }
        }
    } else {
        match JobLogHub::load_history_from_db(&pool, &job_id).await {
            Ok(lines) => {
                let payload = JobLogWsMessage::History { lines }.to_json();
                let _ = ws_sink.send(Message::Text(payload.into())).await;
            }
            Err(_) => {
                let payload = JobLogWsMessage::History { lines: vec![] }.to_json();
                let _ = ws_sink.send(Message::Text(payload.into())).await;
            }
        }
    }

    let latest_job = get_job(&pool, &job_id).await.ok().flatten().unwrap_or(job);
    let finished = JobLogWsMessage::Finished {
        status: latest_job.status.as_str().to_string(),
        has_archive: latest_job.has_log_archive,
    }
    .to_json();
    let _ = ws_sink.send(Message::Text(finished.into())).await;

    while let Some(msg) = ws_stream.next().await {
        match msg {
            Ok(Message::Close(_)) | Err(_) => break,
            Ok(Message::Ping(payload)) => {
                if ws_sink.send(Message::Pong(payload)).await.is_err() {
                    break;
                }
            }
            _ => {}
        }
    }
}

async fn send_error(mut socket: WebSocket, message: &str) {
    let payload = JobLogWsMessage::Error {
        message: message.to_string(),
    }
    .to_json();
    let _ = socket.send(Message::Text(payload.into())).await;
}
