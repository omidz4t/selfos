//! Local companion services detection and toggle (API, MCP, frontend, SSH docker).

use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::Duration;

use reqwest::Client;

use super::api_control::ApiServeControl;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ServiceKind {
    Api,
    Frontend,
    Mcp,
    SshTest,
}

#[derive(Debug, Clone)]
pub struct ServiceRow {
    pub kind: ServiceKind,
    pub name: &'static str,
    pub port: u16,
    pub running: bool,
    pub detail: String,
    /// User-facing toggle key (None = cannot disable via TUI).
    pub toggle_key: Option<char>,
    /// If true, TUI can start/stop this service.
    pub controllable: bool,
    /// Last action / error message.
    pub note: Option<String>,
}

pub struct ServiceController {
    pub api_port: u16,
    pub frontend_port: u16,
    pub mcp_port: u16,
    pub ssh_port: u16,
    pub project_root: PathBuf,
    /// Child process if we started MCP from the TUI.
    mcp_child: Option<Child>,
    /// Child process if we started frontend from the TUI.
    frontend_child: Option<Child>,
    pub last_note: Option<String>,
}

impl ServiceController {
    pub fn from_env(api_port: u16) -> Self {
        let frontend_port = std::env::var("FRONTEND_PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8071);
        let mcp_port = std::env::var("MCP_PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(8072);
        let ssh_port = std::env::var("SSH_TEST_PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(2222);
        Self {
            api_port,
            frontend_port,
            mcp_port,
            ssh_port,
            project_root: PathBuf::from(env!("CARGO_MANIFEST_DIR")),
            mcp_child: None,
            frontend_child: None,
            last_note: None,
        }
    }

    pub async fn refresh(
        &mut self,
        http: Option<&Client>,
        api_healthy: bool,
        api_enabled: bool,
    ) -> Vec<ServiceRow> {
        // Reap exited children
        if let Some(child) = self.mcp_child.as_mut() {
            if let Ok(Some(_)) = child.try_wait() {
                self.mcp_child = None;
            }
        }
        if let Some(child) = self.frontend_child.as_mut() {
            if let Ok(Some(_)) = child.try_wait() {
                self.frontend_child = None;
            }
        }

        let mcp_url = format!("http://127.0.0.1:{}/health", self.mcp_port);
        let frontend_url = format!("http://127.0.0.1:{}/", self.frontend_port);

        let mcp_http = if let Some(c) = http {
            http_ok(c, &mcp_url).await
        } else {
            false
        };
        let frontend_http = if let Some(c) = http {
            http_ok(c, &frontend_url).await
        } else {
            false
        };

        // Also treat our managed child as running while it boots.
        let mcp_running =
            mcp_http || port_open(self.mcp_port) || self.mcp_child.is_some();
        let frontend_running =
            frontend_http || port_open(self.frontend_port) || self.frontend_child.is_some();
        let ssh_running = port_open(self.ssh_port);

        let mcp_path = self.mcp_entry();
        let mcp_available = mcp_path.exists() || which_bun_exists();
        let mcp_detail = if mcp_running {
            format!("http://127.0.0.1:{}/mcp  (local MCP tools)", self.mcp_port)
        } else if mcp_path.exists() {
            format!("stopped · press m or Space to start (:{})", self.mcp_port)
        } else {
            format!(
                "stopped · mcp/ missing at {} (open from repo)",
                self.project_root.display()
            )
        };

        let frontend_detail = if frontend_running {
            format!("http://127.0.0.1:{}", self.frontend_port)
        } else if self.frontend_dir().exists() {
            format!("stopped · press f to start (:{})", self.frontend_port)
        } else {
            "not found (need frontend/)".into()
        };

        let ssh_detail = if ssh_running {
            format!("127.0.0.1:{} root/root", self.ssh_port)
        } else {
            format!("stopped · press s for docker (:{})", self.ssh_port)
        };

        let api_running = api_enabled && (api_healthy || port_open(self.api_port));
        let api_detail = if api_running {
            format!("http://127.0.0.1:{}", self.api_port)
        } else if api_enabled {
            format!("starting on :{}…", self.api_port)
        } else {
            format!("stopped · press a or Space to start (:{})", self.api_port)
        };

        vec![
            ServiceRow {
                kind: ServiceKind::Api,
                name: "API",
                port: self.api_port,
                running: api_running,
                detail: api_detail,
                toggle_key: Some('a'),
                controllable: true,
                note: self.note_for(ServiceKind::Api).or_else(|| {
                    Some(if api_running {
                        "in-process HTTP API — press a / Space to stop (frees port)".into()
                    } else if api_enabled {
                        "API enabled — binding…".into()
                    } else {
                        "API stopped — press a / Space to start".into()
                    })
                }),
            },
            ServiceRow {
                kind: ServiceKind::Frontend,
                name: "Frontend",
                port: self.frontend_port,
                running: frontend_running,
                detail: frontend_detail,
                toggle_key: Some('f'),
                controllable: self.frontend_dir().exists() || frontend_running,
                note: self.note_for(ServiceKind::Frontend),
            },
            ServiceRow {
                kind: ServiceKind::Mcp,
                name: "MCP",
                port: self.mcp_port,
                running: mcp_running,
                detail: mcp_detail,
                toggle_key: Some('m'),
                // Always listed; controllable when we can start (repo + bun) or stop (running).
                controllable: mcp_available || mcp_running || mcp_path.exists(),
                note: self.note_for(ServiceKind::Mcp).or_else(|| {
                    Some(if mcp_running {
                        "MCP HTTP for Grok/Cursor agents — press m to stop".into()
                    } else {
                        "MCP HTTP for Grok/Cursor agents — press m to start".into()
                    })
                }),
            },
            ServiceRow {
                kind: ServiceKind::SshTest,
                name: "SSH test",
                port: self.ssh_port,
                running: ssh_running,
                detail: ssh_detail,
                toggle_key: Some('s'),
                controllable: self.ssh_compose().exists() || ssh_running,
                note: self.note_for(ServiceKind::SshTest),
            },
        ]
    }

    pub fn toggle_api(&mut self, api: &ApiServeControl) {
        let on = api.toggle();
        self.last_note = Some(if on {
            format!("API: starting on :{}…", self.api_port)
        } else {
            format!("API: stopping (releasing :{})…", self.api_port)
        });
    }

    pub fn toggle_mcp(&mut self) {
        if port_open(self.mcp_port) || self.mcp_child.is_some() {
            self.stop_mcp();
        } else {
            self.start_mcp();
        }
    }

    pub fn toggle_frontend(&mut self) {
        if port_open(self.frontend_port) || self.frontend_child.is_some() {
            self.stop_frontend();
        } else {
            self.start_frontend();
        }
    }

    pub fn toggle_ssh(&mut self) {
        if port_open(self.ssh_port) {
            self.stop_ssh();
        } else {
            self.start_ssh();
        }
    }

    pub fn shutdown_managed(&mut self) {
        // Only stop children we started — leave external make dev processes alone
        if self.mcp_child.is_some() {
            self.stop_mcp();
        }
        if self.frontend_child.is_some() {
            self.stop_frontend();
        }
    }

    fn start_mcp(&mut self) {
        let entry = self.mcp_entry();
        if !entry.exists() {
            self.last_note = Some("MCP: mcp/src/index.ts not found".into());
            return;
        }
        if port_open(self.mcp_port) {
            self.last_note = Some(format!("MCP: already listening on :{}", self.mcp_port));
            return;
        }
        let bun = which_bun();
        match Command::new(&bun)
            .args(["run", entry.to_str().unwrap_or("mcp/src/index.ts"), "--http"])
            .current_dir(&self.project_root)
            .env("SELFOS_API_URL", format!("http://127.0.0.1:{}", self.api_port))
            .env("BACKEND_PORT", self.api_port.to_string())
            .env("MCP_HOST", "127.0.0.1")
            .env("MCP_PORT", self.mcp_port.to_string())
            .env("MCP_TRANSPORT", "http")
            .env("SELFOS_MCP_ALLOW_REMOTE", "false")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
        {
            Ok(child) => {
                self.mcp_child = Some(child);
                self.last_note = Some(format!("MCP: starting on :{}…", self.mcp_port));
            }
            Err(err) => {
                self.last_note = Some(format!("MCP: failed to start ({bun}): {err}"));
            }
        }
    }

    fn stop_mcp(&mut self) {
        if let Some(mut child) = self.mcp_child.take() {
            let _ = child.kill();
            let _ = child.wait();
            self.last_note = Some("MCP: stopped (managed child)".into());
        }
        match kill_port(self.mcp_port) {
            Ok(0) => {
                if self.last_note.is_none() {
                    self.last_note = Some("MCP: nothing on port".into());
                }
            }
            Ok(n) => {
                self.last_note = Some(format!("MCP: stopped {n} process(es) on :{}", self.mcp_port));
            }
            Err(err) => {
                self.last_note = Some(format!("MCP: stop failed: {err}"));
            }
        }
    }

    fn start_frontend(&mut self) {
        let dir = self.frontend_dir();
        if !dir.exists() {
            self.last_note = Some("Frontend: frontend/ not found".into());
            return;
        }
        if port_open(self.frontend_port) {
            self.last_note = Some(format!(
                "Frontend: already on :{}",
                self.frontend_port
            ));
            return;
        }
        let bun = which_bun();
        match Command::new(&bun)
            .args(["run", "dev"])
            .current_dir(&dir)
            .env("FRONTEND_PORT", self.frontend_port.to_string())
            .env(
                "BACKEND_URL",
                format!("http://127.0.0.1:{}", self.api_port),
            )
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
        {
            Ok(child) => {
                self.frontend_child = Some(child);
                self.last_note = Some(format!(
                    "Frontend: starting on :{}…",
                    self.frontend_port
                ));
            }
            Err(err) => {
                self.last_note = Some(format!("Frontend: failed ({bun}): {err}"));
            }
        }
    }

    fn stop_frontend(&mut self) {
        if let Some(mut child) = self.frontend_child.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
        match kill_port(self.frontend_port) {
            Ok(n) if n > 0 => {
                self.last_note = Some(format!(
                    "Frontend: stopped {n} process(es) on :{}",
                    self.frontend_port
                ));
            }
            Ok(_) => {
                self.last_note = Some("Frontend: stopped".into());
            }
            Err(err) => {
                self.last_note = Some(format!("Frontend: stop failed: {err}"));
            }
        }
    }

    fn start_ssh(&mut self) {
        let compose = self.ssh_compose();
        if !compose.exists() {
            self.last_note = Some("SSH: docker-compose.yml not found".into());
            return;
        }
        let status = Command::new("docker")
            .args([
                "compose",
                "-f",
                compose.to_str().unwrap_or(""),
                "up",
                "-d",
            ])
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
        match status {
            Ok(s) if s.success() => {
                self.last_note = Some(format!("SSH: docker up on :{}", self.ssh_port));
            }
            Ok(s) => {
                self.last_note = Some(format!("SSH: docker compose exit {s}"));
            }
            Err(err) => {
                self.last_note = Some(format!("SSH: docker failed: {err}"));
            }
        }
    }

    fn stop_ssh(&mut self) {
        let compose = self.ssh_compose();
        if compose.exists() {
            let _ = Command::new("docker")
                .args([
                    "compose",
                    "-f",
                    compose.to_str().unwrap_or(""),
                    "down",
                    "--remove-orphans",
                ])
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .status();
            self.last_note = Some("SSH: docker down".into());
        } else {
            self.last_note = Some("SSH: compose file missing; cannot stop via docker".into());
        }
    }

    fn mcp_entry(&self) -> PathBuf {
        self.project_root.join("mcp/src/index.ts")
    }

    fn frontend_dir(&self) -> PathBuf {
        self.project_root.join("frontend")
    }

    fn ssh_compose(&self) -> PathBuf {
        self.project_root.join("tests/ssh/docker-compose.yml")
    }

    fn note_for(&self, kind: ServiceKind) -> Option<String> {
        self.last_note.as_ref().and_then(|n| {
            let prefix = match kind {
                ServiceKind::Mcp => "MCP:",
                ServiceKind::Frontend => "Frontend:",
                ServiceKind::SshTest => "SSH:",
                ServiceKind::Api => "API:",
            };
            if n.starts_with(prefix) {
                Some(n.clone())
            } else {
                None
            }
        })
    }
}

fn which_bun() -> String {
    // Prefer explicit path, then common install locations, then PATH.
    if let Ok(path) = std::env::var("BUN_PATH") {
        return path;
    }
    let home_bun = std::env::var_os("HOME").map(|h| {
        let mut p = PathBuf::from(h);
        p.push(".bun/bin/bun");
        p
    });
    if let Some(ref p) = home_bun {
        if p.is_file() {
            return p.to_string_lossy().into_owned();
        }
    }
    "bun".into()
}

fn which_bun_exists() -> bool {
    let bun = which_bun();
    Path::new(&bun).exists()
        || Command::new("which")
            .arg("bun")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .map(|s| s.success())
            .unwrap_or(false)
}

fn port_open(port: u16) -> bool {
    TcpStream::connect_timeout(
        &format!("127.0.0.1:{port}").parse().unwrap(),
        Duration::from_millis(150),
    )
    .is_ok()
}

async fn http_ok(client: &Client, url: &str) -> bool {
    match client.get(url).send().await {
        Ok(resp) => resp.status().is_success(),
        Err(_) => false,
    }
}

fn pids_on_port(port: u16) -> Vec<u32> {
    let output = Command::new("lsof")
        .args(["-ti", &format!(":{port}")])
        .output();
    let Ok(out) = output else {
        return Vec::new();
    };
    String::from_utf8_lossy(&out.stdout)
        .split_whitespace()
        .filter_map(|s| s.parse().ok())
        .collect()
}

fn kill_port(port: u16) -> Result<usize, String> {
    let pids = pids_on_port(port);
    if pids.is_empty() {
        return Ok(0);
    }
    let mut killed = 0usize;
    for pid in &pids {
        let status = Command::new("kill")
            .arg(pid.to_string())
            .status()
            .map_err(|e| e.to_string())?;
        if status.success() {
            killed += 1;
        }
    }
    std::thread::sleep(Duration::from_millis(200));
    // force leftovers
    for pid in pids_on_port(port) {
        let _ = Command::new("kill").args(["-9", &pid.to_string()]).status();
        killed += 1;
    }
    Ok(killed)
}
