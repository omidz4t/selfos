//! In-process HTTP API on/off control for the standalone TUI.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

/// Shared flags so the TUI can pause/resume Axum without quitting the process.
#[derive(Clone, Debug)]
pub struct ApiServeControl {
    /// When false, the supervisor loop does not bind/serve.
    enabled: Arc<AtomicBool>,
    /// When true, the current `axum::serve` should exit (then supervisor re-reads `enabled`).
    stop_current: Arc<AtomicBool>,
}

impl ApiServeControl {
    pub fn new(initially_enabled: bool) -> Self {
        Self {
            enabled: Arc::new(AtomicBool::new(initially_enabled)),
            stop_current: Arc::new(AtomicBool::new(false)),
        }
    }

    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::Relaxed)
    }

    /// Request the current listener to stop (if any).
    pub fn request_stop_current(&self) {
        self.stop_current.store(true, Ordering::Relaxed);
    }

    pub fn take_stop_current(&self) -> bool {
        self.stop_current.swap(false, Ordering::Relaxed)
    }

    pub fn should_stop_current(&self) -> bool {
        self.stop_current.load(Ordering::Relaxed)
    }

    pub fn set_enabled(&self, on: bool) {
        self.enabled.store(on, Ordering::Relaxed);
        if !on {
            // Wake graceful_shutdown so the port is released.
            self.stop_current.store(true, Ordering::Relaxed);
        }
    }

    /// Toggle desired state. Returns the new enabled flag.
    pub fn toggle(&self) -> bool {
        let next = !self.is_enabled();
        self.set_enabled(next);
        next
    }
}
