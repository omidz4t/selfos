//! Terminal UI for the standalone `selfos-backend` binary (ratatui).
//!
//! Active when stdout is a TTY and neither `--no-tui` nor `SELFOS_NO_TUI=1` is set.
//! Services tab can start/stop the in-process API and companions (MCP, frontend, SSH test).

mod api_control;
mod app;
mod log_buffer;
mod services;
mod ui;

pub use api_control::ApiServeControl;
pub use app::run_tui;
pub use log_buffer::LogBuffer;
