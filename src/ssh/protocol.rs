use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::{Deserialize, Serialize};

/// Binary WebSocket frame: first byte is the stream, remainder is raw PTY bytes.
pub const WS_BINARY_STDOUT: u8 = 0;
pub const WS_BINARY_STDERR: u8 = 1;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SshSessionStatus {
    Connecting,
    Connected,
    Error,
    Closed,
}

impl SshSessionStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Connecting => "connecting",
            Self::Connected => "connected",
            Self::Error => "error",
            Self::Closed => "closed",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value {
            "connecting" => Some(Self::Connecting),
            "connected" => Some(Self::Connected),
            "error" => Some(Self::Error),
            "closed" => Some(Self::Closed),
            _ => None,
        }
    }
}

/// SSH connection parameters sent by the WebSocket client.
#[derive(Debug, Clone, Deserialize)]
pub struct SshConnectConfig {
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    pub username: String,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
    #[serde(default)]
    pub command: Option<String>,
}

fn default_ssh_port() -> u16 {
    22
}

/// Messages from WebSocket client after the initial connect payload.
#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum WsClientMessage {
    Stdin { data: String },
    Resize { cols: u32, rows: u32 },
    Close,
}

#[derive(Debug, Clone, Serialize)]
pub struct HistoryChunk {
    pub stream: String,
    pub data: String,
}

/// Messages streamed from the server to the WebSocket client.
///
/// High-frequency PTY output (`Stdout` / `Stderr`) carries **raw bytes**.
/// The attach layer prefers binary WebSocket frames; JSON encoding base64-encodes
/// the payload only when a text fallback is needed.
#[derive(Debug, Clone)]
pub enum WsServerMessage {
    Session {
        id: String,
        status: String,
        label: String,
        host: String,
        port: u16,
        username: String,
        error_message: Option<String>,
    },
    History {
        chunks: Vec<HistoryChunk>,
    },
    Connected,
    Stdout {
        data: Vec<u8>,
    },
    Stderr {
        data: Vec<u8>,
    },
    ExitStatus {
        code: u32,
    },
    Error {
        message: String,
    },
    Closed,
}

#[derive(Debug, Clone, Serialize)]
pub struct SshSessionResponse {
    pub id: String,
    pub label: String,
    pub host: String,
    pub port: u16,
    pub username: String,
    pub status: String,
    pub error_message: Option<String>,
    pub cols: u32,
    pub rows: u32,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Deserialize)]
pub struct UpdateSshSessionRequest {
    pub label: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateSshSessionRequest {
    pub label: String,
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    pub username: String,
    #[serde(default)]
    pub password: Option<String>,
    #[serde(default)]
    pub private_key: Option<String>,
    #[serde(default)]
    pub command: Option<String>,
}

#[derive(Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum WsServerMessageJson<'a> {
    Session {
        id: &'a str,
        status: &'a str,
        label: &'a str,
        host: &'a str,
        port: u16,
        username: &'a str,
        #[serde(skip_serializing_if = "Option::is_none")]
        error_message: Option<&'a str>,
    },
    History {
        chunks: &'a [HistoryChunk],
    },
    Connected,
    Stdout {
        data: String,
    },
    Stderr {
        data: String,
    },
    ExitStatus {
        code: u32,
    },
    Error {
        message: &'a str,
    },
    Closed,
}

impl WsServerMessage {
    pub fn to_json(&self) -> String {
        let payload = match self {
            Self::Session {
                id,
                status,
                label,
                host,
                port,
                username,
                error_message,
            } => WsServerMessageJson::Session {
                id,
                status,
                label,
                host,
                port: *port,
                username,
                error_message: error_message.as_deref(),
            },
            Self::History { chunks } => WsServerMessageJson::History { chunks },
            Self::Connected => WsServerMessageJson::Connected,
            Self::Stdout { data } => WsServerMessageJson::Stdout {
                data: BASE64.encode(data),
            },
            Self::Stderr { data } => WsServerMessageJson::Stderr {
                data: BASE64.encode(data),
            },
            Self::ExitStatus { code } => WsServerMessageJson::ExitStatus { code: *code },
            Self::Error { message } => WsServerMessageJson::Error { message },
            Self::Closed => WsServerMessageJson::Closed,
        };

        serde_json::to_string(&payload).unwrap_or_else(|_| {
            "{\"type\":\"error\",\"message\":\"failed to encode server message\"}".to_string()
        })
    }

    /// Binary frame for PTY output: `[stream_tag, ...raw_bytes]`.
    pub fn to_binary_frame(&self) -> Option<Vec<u8>> {
        match self {
            Self::Stdout { data } => {
                let mut frame = Vec::with_capacity(1 + data.len());
                frame.push(WS_BINARY_STDOUT);
                frame.extend_from_slice(data);
                Some(frame)
            }
            Self::Stderr { data } => {
                let mut frame = Vec::with_capacity(1 + data.len());
                frame.push(WS_BINARY_STDERR);
                frame.extend_from_slice(data);
                Some(frame)
            }
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ssh_session_status_roundtrip() {
        for (value, status) in [
            ("connecting", SshSessionStatus::Connecting),
            ("connected", SshSessionStatus::Connected),
            ("error", SshSessionStatus::Error),
            ("closed", SshSessionStatus::Closed),
        ] {
            assert_eq!(SshSessionStatus::parse(value), Some(status));
            assert_eq!(status.as_str(), value);
        }
        assert_eq!(SshSessionStatus::parse("unknown"), None);
    }

    #[test]
    fn ssh_connect_config_defaults_port_to_22() {
        let json = r#"{"host":"127.0.0.1","username":"root"}"#;
        let config: SshConnectConfig = serde_json::from_str(json).unwrap();
        assert_eq!(config.port, 22);
    }

    #[test]
    fn ws_server_message_encodes_session_json() {
        let message = WsServerMessage::Session {
            id: "abc".into(),
            status: "connected".into(),
            label: "prod".into(),
            host: "10.0.0.1".into(),
            port: 22,
            username: "root".into(),
            error_message: None,
        };
        let json = message.to_json();
        assert!(json.contains(r#""type":"session""#));
        assert!(json.contains(r#""id":"abc""#));
    }
}
