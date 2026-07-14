//! TUI application loop: drive ratatui while Axum serves in the background.

use std::io::{self, stdout};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use crossterm::event::{self, Event, KeyCode, KeyEventKind, KeyModifiers};
use crossterm::execute;
use crossterm::terminal::{
    disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen,
};
use ratatui::backend::CrosstermBackend;
use ratatui::Terminal;
use tokio::sync::oneshot;

use crate::config::Config;
use crate::state::AppState;

use super::api_control::ApiServeControl;
use super::log_buffer::LogBuffer;
use super::services::{ServiceController, ServiceRow};
use super::ui;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Tab {
    Services,
    Logs,
    Help,
}

pub struct TuiState {
    pub host: String,
    pub port: u16,
    pub database_url: String,
    pub listen_url: String,
    pub embed_frontend: bool,
    /// True when HOST is 0.0.0.0 / non-loopback — not fully local.
    pub network_exposed: bool,
    pub healthy: bool,
    pub health_message: Option<String>,
    pub websocket_connections: usize,
    pub uptime_secs: u64,
    pub log_lines: Vec<String>,
    pub tab: Tab,
    pub server_error: Option<String>,
    pub services: Vec<ServiceRow>,
    pub service_note: Option<String>,
    pub selected_service: usize,
}

/// Run the standalone TUI until the user quits; then signal the HTTP server to stop.
pub async fn run_tui(
    config: Config,
    state: AppState,
    log_buffer: LogBuffer,
    mut server_error_rx: oneshot::Receiver<String>,
    shutdown_flag: Arc<AtomicBool>,
    api_control: ApiServeControl,
) -> io::Result<()> {
    enable_raw_mode()?;
    let mut stdout = stdout();
    execute!(stdout, EnterAlternateScreen)?;
    let backend = CrosstermBackend::new(stdout);
    let mut terminal = Terminal::new(backend)?;
    terminal.clear()?;

    let started = Instant::now();
    let mut last_health = Instant::now() - Duration::from_secs(10);
    let mut services = ServiceController::from_env(config.port);
    let network_exposed = config.is_network_exposed();
    if network_exposed {
        tracing::warn!(
            host = %config.host,
            "NETWORK EXPOSED: listening on non-loopback host — not local-only (prefer HOST=127.0.0.1)"
        );
    }

    let mut app = TuiState {
        host: config.host.clone(),
        port: config.port,
        database_url: config.database_url.clone(),
        listen_url: format!("http://{}:{}", display_host(&config.host), config.port),
        embed_frontend: cfg!(feature = "embed-frontend"),
        network_exposed,
        healthy: false,
        health_message: None,
        websocket_connections: 0,
        uptime_secs: 0,
        log_lines: Vec::new(),
        tab: Tab::Services,
        server_error: None,
        services: Vec::new(),
        service_note: None,
        selected_service: 0,
    };

    let health_url = format!("http://127.0.0.1:{}/health", config.port);
    let http = reqwest::Client::builder()
        .timeout(Duration::from_secs(2))
        .build()
        .ok();

    // Immediate first paint: always populate services (API / Frontend / MCP / SSH).
    app.services = services
        .refresh(http.as_ref(), false, api_control.is_enabled())
        .await;

    let tick = Duration::from_millis(200);
    loop {
        if shutdown_flag.load(Ordering::Relaxed) {
            break;
        }

        match server_error_rx.try_recv() {
            Ok(err) => {
                app.server_error = Some(err);
            }
            Err(oneshot::error::TryRecvError::Closed) => {}
            Err(oneshot::error::TryRecvError::Empty) => {}
        }

        app.uptime_secs = started.elapsed().as_secs();
        app.websocket_connections = state.websocket_connections();
        app.log_lines = log_buffer.snapshot();
        app.service_note = services.last_note.clone();

        if last_health.elapsed() >= Duration::from_secs(2) {
            last_health = Instant::now();
            if api_control.is_enabled() {
                if let Some(client) = &http {
                    match client.get(&health_url).send().await {
                        Ok(resp) if resp.status().is_success() => {
                            app.healthy = true;
                            app.health_message = None;
                        }
                        Ok(resp) => {
                            app.healthy = false;
                            app.health_message = Some(format!("HTTP {}", resp.status()));
                        }
                        Err(err) => {
                            app.healthy = false;
                            app.health_message = Some(err.to_string());
                        }
                    }
                }
            } else {
                app.healthy = false;
                app.health_message = Some("API disabled".into());
            }
            // Always refresh service list (even without HTTP client — port probes).
            app.services = services
                .refresh(http.as_ref(), app.healthy, api_control.is_enabled())
                .await;
        }

        if app.selected_service >= app.services.len() && !app.services.is_empty() {
            app.selected_service = app.services.len() - 1;
        }

        terminal.draw(|frame| ui::draw(frame, &app))?;

        if event::poll(tick)? {
            if let Event::Key(key) = event::read()? {
                if key.kind != KeyEventKind::Press {
                    continue;
                }
                match key.code {
                    KeyCode::Char('q') => break,
                    KeyCode::Char('c') if key.modifiers.contains(KeyModifiers::CONTROL) => break,
                    KeyCode::Char('r') => {
                        last_health = Instant::now() - Duration::from_secs(10);
                    }
                    KeyCode::Char('a') => {
                        services.toggle_api(&api_control);
                        last_health = Instant::now() - Duration::from_secs(10);
                        app.tab = Tab::Services;
                    }
                    KeyCode::Char('s') => {
                        services.toggle_ssh();
                        last_health = Instant::now() - Duration::from_secs(10);
                        app.tab = Tab::Services;
                    }
                    KeyCode::Char('m') => {
                        services.toggle_mcp();
                        last_health = Instant::now() - Duration::from_secs(10);
                        app.tab = Tab::Services;
                    }
                    KeyCode::Char('f') => {
                        services.toggle_frontend();
                        last_health = Instant::now() - Duration::from_secs(10);
                        app.tab = Tab::Services;
                    }
                    KeyCode::Char(' ') | KeyCode::Enter => {
                        if let Some(row) = app.services.get(app.selected_service) {
                            match row.kind {
                                super::services::ServiceKind::Mcp => services.toggle_mcp(),
                                super::services::ServiceKind::Frontend => {
                                    services.toggle_frontend()
                                }
                                super::services::ServiceKind::SshTest => services.toggle_ssh(),
                                super::services::ServiceKind::Api => {
                                    services.toggle_api(&api_control);
                                }
                            }
                            last_health = Instant::now() - Duration::from_secs(10);
                        }
                        app.tab = Tab::Services;
                    }
                    KeyCode::Down | KeyCode::Char('j') => {
                        if !app.services.is_empty() {
                            app.selected_service =
                                (app.selected_service + 1) % app.services.len();
                        }
                        app.tab = Tab::Services;
                    }
                    KeyCode::Up | KeyCode::Char('k') => {
                        if !app.services.is_empty() {
                            app.selected_service = if app.selected_service == 0 {
                                app.services.len() - 1
                            } else {
                                app.selected_service - 1
                            };
                        }
                        app.tab = Tab::Services;
                    }
                    KeyCode::Char('1') => app.tab = Tab::Services,
                    KeyCode::Char('l') | KeyCode::Char('2') => app.tab = Tab::Logs,
                    KeyCode::Char('?') | KeyCode::Char('h') | KeyCode::Char('3') => {
                        app.tab = Tab::Help
                    }
                    KeyCode::Tab => {
                        app.tab = match app.tab {
                            Tab::Services => Tab::Logs,
                            Tab::Logs => Tab::Help,
                            Tab::Help => Tab::Services,
                        };
                    }
                    KeyCode::BackTab => {
                        app.tab = match app.tab {
                            Tab::Services => Tab::Help,
                            Tab::Logs => Tab::Services,
                            Tab::Help => Tab::Logs,
                        };
                    }
                    KeyCode::Esc if app.tab == Tab::Help => app.tab = Tab::Services,
                    _ => {}
                }
            }
        }
    }

    services.shutdown_managed();

    disable_raw_mode()?;
    execute!(terminal.backend_mut(), LeaveAlternateScreen)?;
    terminal.show_cursor()?;
    Ok(())
}

fn display_host(host: &str) -> &str {
    if host == "0.0.0.0" || host == "::" {
        "127.0.0.1"
    } else {
        host
    }
}
