//! Ring buffer of recent log lines for the TUI.

use std::collections::VecDeque;
use std::io::{self, Write};
use std::sync::{Arc, Mutex};

const DEFAULT_CAPACITY: usize = 400;

#[derive(Clone, Default)]
pub struct LogBuffer {
    inner: Arc<Mutex<Inner>>,
}

#[derive(Default)]
struct Inner {
    lines: VecDeque<String>,
    capacity: usize,
    /// Partial line still being written.
    pending: String,
}

impl LogBuffer {
    pub fn new(capacity: usize) -> Self {
        Self {
            inner: Arc::new(Mutex::new(Inner {
                lines: VecDeque::with_capacity(capacity.min(DEFAULT_CAPACITY)),
                capacity: capacity.max(32),
                pending: String::new(),
            })),
        }
    }

    pub fn snapshot(&self) -> Vec<String> {
        let guard = self.inner.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        guard.lines.iter().cloned().collect()
    }

    pub fn make_writer(&self) -> LogWriter {
        LogWriter {
            buffer: self.clone(),
        }
    }
}

pub struct LogWriter {
    buffer: LogBuffer,
}

impl Write for LogWriter {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        let text = String::from_utf8_lossy(buf);
        let mut guard = self
            .buffer
            .inner
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        guard.pending.push_str(&text);
        while let Some(idx) = guard.pending.find('\n') {
            let mut line = guard.pending.drain(..=idx).collect::<String>();
            if line.ends_with('\n') {
                line.pop();
            }
            if line.ends_with('\r') {
                line.pop();
            }
            // Strip ANSI (common in tracing if accidentally enabled)
            let cleaned = strip_ansi(&line);
            if !cleaned.is_empty() {
                if guard.lines.len() >= guard.capacity {
                    guard.lines.pop_front();
                }
                guard.lines.push_back(cleaned);
            }
        }
        Ok(buf.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl<'a> tracing_subscriber::fmt::MakeWriter<'a> for LogBuffer {
    type Writer = LogWriter;

    fn make_writer(&'a self) -> Self::Writer {
        self.make_writer()
    }
}

fn strip_ansi(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let mut chars = input.chars().peekable();
    while let Some(ch) = chars.next() {
        if ch == '\u{1b}' {
            if chars.peek() == Some(&'[') {
                chars.next();
                for c in chars.by_ref() {
                    if c.is_ascii_alphabetic() {
                        break;
                    }
                }
            }
            continue;
        }
        out.push(ch);
    }
    out
}
