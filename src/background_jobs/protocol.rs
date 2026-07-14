use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum JobLogStream {
    Info,
    Step,
    Stdout,
    Stderr,
    Error,
}

impl JobLogStream {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Info => "info",
            Self::Step => "step",
            Self::Stdout => "stdout",
            Self::Stderr => "stderr",
            Self::Error => "error",
        }
    }

    pub fn parse(value: &str) -> Option<Self> {
        match value.trim().to_lowercase().as_str() {
            "info" => Some(Self::Info),
            "step" => Some(Self::Step),
            "stdout" => Some(Self::Stdout),
            "stderr" => Some(Self::Stderr),
            "error" => Some(Self::Error),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JobLogLine {
    pub ts: String,
    pub stream: JobLogStream,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum JobLogWsMessage {
    History { lines: Vec<JobLogLine> },
    Line { line: JobLogLine },
    Finished { status: String, has_archive: bool },
    Error { message: String },
}

impl JobLogWsMessage {
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).unwrap_or_else(|_| {
            r#"{"type":"error","message":"failed to encode websocket payload"}"#.to_string()
        })
    }
}
