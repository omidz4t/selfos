mod common;
mod ssh;

use std::sync::LazyLock;
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use futures_util::{SinkExt, StreamExt};
use selfos_backend::{build_app, connect, state::AppState};
use serde_json::json;
use testcontainers::core::{IntoContainerPort, WaitFor};
use testcontainers::runners::AsyncRunner;
use testcontainers::GenericImage;
use tokio::net::TcpListener;
use tokio::sync::Mutex;
use tokio_tungstenite::{connect_async, tungstenite::Message};

static SSH_TESTCONTAINER_LOCK: LazyLock<Mutex<()>> = LazyLock::new(|| Mutex::new(()));

async fn serve_test_app() -> u16 {
    let pool = connect("sqlite::memory:").await.expect("test db");
    let state = AppState::new(pool, "sqlite::memory:".to_string())
        .await
        .expect("app state");
    let app = build_app(state);
    let listener = TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind test listener");
    let port = listener.local_addr().expect("listener addr").port();

    tokio::spawn(async move {
        axum::serve(listener, app).await.expect("serve test app");
    });

    port
}

async fn start_ssh_container() -> testcontainers::ContainerAsync<GenericImage> {
    let _guard = SSH_TESTCONTAINER_LOCK.lock().await;
    GenericImage::new(ssh::SSH_IMAGE_NAME, ssh::SSH_IMAGE_TAG)
        .with_exposed_port(22.tcp())
        .with_wait_for(WaitFor::seconds(10))
        .start()
        .await
        .expect("start ssh test container")
}

fn connect_payload(host: &str, port: u16) -> String {
    json!({
        "host": host,
        "port": port,
        "username": ssh::SSH_USERNAME,
        "password": ssh::SSH_PASSWORD,
    })
    .to_string()
}

type WsStream =
    tokio_tungstenite::WebSocketStream<tokio_tungstenite::MaybeTlsStream<tokio::net::TcpStream>>;

fn append_stream_chunk(combined: &mut String, value: &serde_json::Value, needle: &str) -> bool {
    match value["type"].as_str() {
        Some("stdout") | Some("stderr") => {
            let data = value["data"].as_str().expect("stream data");
            combined.push_str(&String::from_utf8_lossy(&BASE64.decode(data).unwrap()));
            combined.contains(needle)
        }
        Some("error") => {
            panic!("ssh websocket error: {}", value["message"]);
        }
        _ => false,
    }
}

fn append_binary_frame(combined: &mut String, payload: &[u8], needle: &str) -> bool {
    // Binary PTY frames: [stream_tag, ...raw_bytes]
    let text = if payload.is_empty() {
        return false;
    } else if matches!(payload[0], 0 | 1) {
        String::from_utf8_lossy(&payload[1..])
    } else {
        String::from_utf8_lossy(payload)
    };
    combined.push_str(&text);
    combined.contains(needle)
}

async fn collect_until(ws: &mut WsStream, needle: &str, timeout: Duration) -> String {
    let deadline = tokio::time::Instant::now() + timeout;
    let mut combined = String::new();
    let mut connected = false;

    while tokio::time::Instant::now() < deadline {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        let next = tokio::time::timeout(remaining, ws.next())
            .await
            .ok()
            .flatten();

        let Some(result) = next else {
            break;
        };

        let message = result.expect("websocket frame");
        match message {
            Message::Binary(payload) => {
                if append_binary_frame(&mut combined, &payload, needle) {
                    return combined;
                }
            }
            Message::Text(text) => {
                let value: serde_json::Value = serde_json::from_str(&text).expect("server json");
                match value["type"].as_str() {
                    Some("connected") => connected = true,
                    Some("closed") | Some("exit_status") if connected => break,
                    _ => {
                        if append_stream_chunk(&mut combined, &value, needle) {
                            return combined;
                        }
                    }
                }
            }
            _ => {}
        }
    }

    combined
}

#[tokio::test]
async fn websocket_ssh_streams_shell_output_via_testcontainer() {
    if !ssh::docker_available() {
        eprintln!("skipping websocket ssh test: docker is not available");
        return;
    }

    let container = start_ssh_container().await;
    let ssh_port = container
        .get_host_port_ipv4(22)
        .await
        .expect("mapped ssh port");
    let api_port = serve_test_app().await;

    let ws_url = format!("ws://127.0.0.1:{api_port}/ws/ssh");
    let (mut ws, _) = connect_async(&ws_url).await.expect("websocket connect");

    ws.send(Message::Text(connect_payload("127.0.0.1", ssh_port).into()))
        .await
        .expect("send connect payload");

    loop {
        let frame = ws
            .next()
            .await
            .expect("connected frame")
            .expect("connected message");
        let connected_text = match frame {
            Message::Text(text) => text,
            other => panic!("unexpected connected frame: {other:?}"),
        };
        let connected_json: serde_json::Value =
            serde_json::from_str(&connected_text).expect("connected json");
        if connected_json["type"] == "connected" {
            break;
        }
    }

    let command = "echo SELFOS_WS_TEST\n";
    ws.send(Message::Text(
        json!({
            "type": "stdin",
            "data": BASE64.encode(command),
        })
        .to_string()
        .into(),
    ))
    .await
    .expect("send stdin");

    let output = collect_until(&mut ws, "SELFOS_WS_TEST", Duration::from_secs(15)).await;

    assert!(
        output.contains("SELFOS_WS_TEST"),
        "expected command output in websocket stream, got: {output:?}"
    );
}

#[tokio::test]
async fn websocket_ssh_resize_is_supported() {
    if !ssh::docker_available() {
        eprintln!("skipping websocket ssh resize test: docker is not available");
        return;
    }

    let container = start_ssh_container().await;
    let ssh_port = container
        .get_host_port_ipv4(22)
        .await
        .expect("mapped ssh port");
    let api_port = serve_test_app().await;

    let ws_url = format!("ws://127.0.0.1:{api_port}/ws/ssh");
    let (mut ws, _) = connect_async(&ws_url).await.expect("websocket connect");

    ws.send(Message::Text(connect_payload("127.0.0.1", ssh_port).into()))
        .await
        .expect("send connect payload");

    loop {
        let frame = ws
            .next()
            .await
            .expect("connected frame")
            .expect("connected message");
        let connected_text = match frame {
            Message::Text(text) => text,
            other => panic!("unexpected connected frame: {other:?}"),
        };
        let connected_json: serde_json::Value =
            serde_json::from_str(&connected_text).expect("connected json");
        if connected_json["type"] == "connected" {
            break;
        }
    }

    ws.send(Message::Text(
        json!({
            "type": "resize",
            "cols": 100,
            "rows": 40,
        })
        .to_string()
        .into(),
    ))
    .await
    .expect("send resize");

    ws.send(Message::Text(
        json!({
            "type": "stdin",
            "data": BASE64.encode("stty size\n"),
        })
        .to_string()
        .into(),
    ))
    .await
    .expect("send stdin");

    let output = collect_until(&mut ws, "40 100", Duration::from_secs(15)).await;

    assert!(
        !output.contains("resize not yet supported"),
        "resize should be supported, got: {output:?}"
    );
    assert!(
        output.contains("40 100"),
        "expected resized terminal dimensions in stty output, got: {output:?}"
    );
}

#[tokio::test]
async fn websocket_ssh_streams_exec_output_via_compose_server() {
    if !ssh::docker_available() {
        eprintln!("skipping compose ssh test: docker is not available");
        return;
    }

    let ssh_port = if let Some(port) = ssh::compose_ssh_port() {
        port
    } else {
        let status = std::process::Command::new("docker")
            .args(["compose", "-f", "tests/ssh/docker-compose.yml", "up", "-d"])
            .status()
            .expect("start compose ssh server");

        if !status.success() {
            panic!("failed to start tests/ssh/docker-compose.yml");
        }

        let mut ready_port = None;
        for _ in 0..30 {
            if let Some(port) = ssh::compose_ssh_port() {
                ready_port = Some(port);
                break;
            }
            tokio::time::sleep(Duration::from_secs(1)).await;
        }

        ready_port.unwrap_or_else(|| {
            panic!(
                "compose ssh server did not become ready on port {}",
                ssh::COMPOSE_PORT
            )
        })
    };

    let api_port = serve_test_app().await;
    let ws_url = format!("ws://127.0.0.1:{api_port}/ws/ssh");
    let (mut ws, _) = connect_async(&ws_url).await.expect("websocket connect");

    let connect = json!({
        "host": "127.0.0.1",
        "port": ssh_port,
        "username": ssh::SSH_USERNAME,
        "password": ssh::SSH_PASSWORD,
        "command": "echo SELFOS_COMPOSE_TEST",
    });
    ws.send(Message::Text(connect.to_string().into()))
        .await
        .expect("send connect payload");

    let output = collect_until(&mut ws, "SELFOS_COMPOSE_TEST", Duration::from_secs(15)).await;

    assert!(
        output.contains("SELFOS_COMPOSE_TEST"),
        "expected exec output from compose ssh server, got: {output:?}"
    );
}
