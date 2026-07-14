-- Persistent SSH terminal sessions (connection lives on backend until explicit disconnect).

CREATE TABLE ssh_sessions (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    host TEXT NOT NULL,
    port INTEGER NOT NULL DEFAULT 22,
    username TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'connecting',
    error_message TEXT,
    cols INTEGER NOT NULL DEFAULT 80,
    rows INTEGER NOT NULL DEFAULT 24,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    closed_at TEXT
);

CREATE TABLE ssh_session_output (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL REFERENCES ssh_sessions(id) ON DELETE CASCADE,
    stream TEXT NOT NULL DEFAULT 'stdout',
    data BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ssh_session_output_session ON ssh_session_output(session_id, id);
CREATE INDEX idx_ssh_sessions_active ON ssh_sessions(status, updated_at);