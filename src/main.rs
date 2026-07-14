//! SelfOS standalone server entrypoint.
//!
//! - Interactive TTY → ratatui dashboard (quit with `q`)
//! - Headless / CI / pipes → classic log-to-stderr mode
//!
//! Disable TUI: `--no-tui` or `SELFOS_NO_TUI=1`  
//! Start with API off (TUI still runs): `--no-api` or `SELFOS_NO_API=1`

use std::io::IsTerminal;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use selfos_backend::{build_app, config::Config, connect, state::AppState, tui};
use tokio::signal;
use tokio::sync::oneshot;
use tracing_subscriber::fmt::writer::MakeWriterExt;

fn wants_tui(args: &[String]) -> bool {
    if args.iter().any(|a| a == "--no-tui" || a == "--headless") {
        return false;
    }
    if std::env::var("SELFOS_NO_TUI")
        .map(|v| matches!(v.as_str(), "1" | "true" | "yes"))
        .unwrap_or(false)
    {
        return false;
    }
    std::io::stdout().is_terminal()
}

fn wants_api(args: &[String]) -> bool {
    if args.iter().any(|a| a == "--no-api") {
        return false;
    }
    if std::env::var("SELFOS_NO_API")
        .map(|v| matches!(v.as_str(), "1" | "true" | "yes"))
        .unwrap_or(false)
    {
        return false;
    }
    true
}

fn print_usage() {
    eprintln!(
        "\
SelfOS backend — personal infrastructure API

Usage:
  selfos-backend [OPTIONS]

Options:
  --no-tui, --headless   Log to stderr instead of the ratatui dashboard
  --no-api               Start with HTTP API stopped (TUI: press a / Space to start)
  -h, --help             Show this help

Environment:
  HOST              Bind host (default 127.0.0.1 — local only)
                    Set HOST=0.0.0.0 only if you want LAN access (TUI warns)
  PORT              Bind port (default 3000; make uses 8070)
  DATABASE_URL      SQLite URL (default sqlite:selfos.db)
  SELFOS_NO_TUI=1   Same as --no-tui
  SELFOS_NO_API=1   Same as --no-api

Interactive keys (TUI): q quit · a API · m MCP · f frontend · s SSH · Space toggle
"
    );
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args: Vec<String> = std::env::args().collect();
    if args.iter().any(|a| a == "-h" || a == "--help") {
        print_usage();
        return Ok(());
    }

    let use_tui = wants_tui(&args);
    let api_initially_on = wants_api(&args);
    // Headless always needs the API (no TUI to turn it on).
    let api_initially_on = api_initially_on || !use_tui;
    let log_buffer = tui::LogBuffer::new(500);

    if use_tui {
        // Logs go to the in-memory ring (shown in the TUI), not raw stderr.
        tracing_subscriber::fmt()
            .with_env_filter(
                tracing_subscriber::EnvFilter::try_from_default_env()
                    .unwrap_or_else(|_| "selfos_backend=info,tower_http=info".into()),
            )
            .with_ansi(false)
            .with_writer(log_buffer.clone())
            .init();
    } else {
        tracing_subscriber::fmt()
            .with_env_filter(
                tracing_subscriber::EnvFilter::try_from_default_env()
                    .unwrap_or_else(|_| "selfos_backend=info,tower_http=info".into()),
            )
            .with_writer(std::io::stderr.with_max_level(tracing::Level::INFO))
            .init();
    }

    let config = Config::from_env();
    if config.is_network_exposed() {
        tracing::warn!(
            host = %config.host,
            "NETWORK EXPOSED: HOST is not loopback — API is reachable beyond this machine. Prefer HOST=127.0.0.1 for local-only."
        );
        if !use_tui {
            eprintln!(
                "\n*** WARNING: SelfOS is listening on HOST={} (not local-only). ***\n\
                 *** Other devices on the network may reach this API.          ***\n\
                 *** Use HOST=127.0.0.1 (default) to keep data on this machine.***\n",
                config.host
            );
        }
    } else {
        tracing::info!(host = %config.host, "local-only bind (loopback)");
    }

    let pool = connect(&config.database_url).await?;
    let state = AppState::new(pool, config.database_url.clone()).await?;

    let quit_flag = Arc::new(AtomicBool::new(false));
    let api_control = tui::ApiServeControl::new(api_initially_on);
    let (server_err_tx, server_err_rx) = oneshot::channel::<String>();

    let host = config.host.clone();
    let port = config.port;
    let state_for_serve = state.clone();
    let quit_for_serve = Arc::clone(&quit_flag);
    let api_for_serve = api_control.clone();
    let use_tui_serve = use_tui;

    let serve_handle = tokio::spawn(async move {
        let mut server_err_tx = Some(server_err_tx);
        loop {
            if quit_for_serve.load(Ordering::Relaxed) {
                break;
            }

            if !api_for_serve.is_enabled() {
                // Idle until user enables API (TUI) or process quits.
                tokio::time::sleep(std::time::Duration::from_millis(100)).await;
                continue;
            }

            // Clear any stale stop latch from a previous disable.
            let _ = api_for_serve.take_stop_current();

            let listener = match tokio::net::TcpListener::bind((host.as_str(), port)).await {
                Ok(l) => l,
                Err(err) => {
                    tracing::error!(
                        host = %host,
                        port,
                        error = %err,
                        "API bind failed — will retry while enabled"
                    );
                    if !use_tui_serve {
                        if let Some(tx) = server_err_tx.take() {
                            let _ = tx.send(format!("bind {host}:{port}: {err}"));
                        }
                        quit_for_serve.store(true, Ordering::Relaxed);
                        break;
                    }
                    tokio::time::sleep(std::time::Duration::from_secs(1)).await;
                    continue;
                }
            };

            tracing::info!(host = %host, port, "API listening");
            let app = build_app(state_for_serve.clone());
            let quit_watch = Arc::clone(&quit_for_serve);
            let api_watch = api_for_serve.clone();
            let headless = !use_tui_serve;

            let result = axum::serve(listener, app)
                .with_graceful_shutdown(async move {
                    if headless {
                        let _ = signal::ctrl_c().await;
                        tracing::info!("shutdown signal received");
                        quit_watch.store(true, Ordering::Relaxed);
                    } else {
                        while !quit_watch.load(Ordering::Relaxed)
                            && api_watch.is_enabled()
                            && !api_watch.should_stop_current()
                        {
                            tokio::time::sleep(std::time::Duration::from_millis(50)).await;
                        }
                    }
                })
                .await;

            if let Err(err) = result {
                tracing::error!(error = %err, "API server error");
                if !use_tui_serve {
                    if let Some(tx) = server_err_tx.take() {
                        let _ = tx.send(err.to_string());
                    }
                    quit_for_serve.store(true, Ordering::Relaxed);
                    break;
                }
            }

            if quit_for_serve.load(Ordering::Relaxed) {
                break;
            }
            if !api_for_serve.is_enabled() {
                tracing::info!(port, "API stopped (disabled from TUI)");
            }
        }
    });

    if use_tui {
        if let Err(err) = tui::run_tui(
            config,
            state,
            log_buffer,
            server_err_rx,
            Arc::clone(&quit_flag),
            api_control.clone(),
        )
        .await
        {
            eprintln!("TUI error: {err}");
        }
        quit_flag.store(true, Ordering::Relaxed);
        api_control.request_stop_current();
    } else {
        let _ = serve_handle.await;
        return Ok(());
    }

    let _ = tokio::time::timeout(std::time::Duration::from_secs(5), serve_handle).await;
    Ok(())
}
