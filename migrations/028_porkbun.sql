CREATE TABLE porkbun_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    api_key TEXT,
    secret_api_key TEXT,
    account_name TEXT,
    project_id TEXT REFERENCES projects(id),
    webhook_endpoint_id TEXT,
    webhook_secret TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE porkbun_wizard_previews (
    id TEXT PRIMARY KEY,
    account_name TEXT NOT NULL,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_porkbun_wizard_previews_created_at
    ON porkbun_wizard_previews(created_at);

ALTER TABLE domains ADD COLUMN porkbun_account_id TEXT REFERENCES porkbun_accounts(id);
CREATE INDEX idx_domains_porkbun_account_id ON domains(porkbun_account_id);

CREATE TABLE porkbun_webhook_events (
    id TEXT PRIMARY KEY,
    porkbun_account_id TEXT NOT NULL REFERENCES porkbun_accounts(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    received_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_porkbun_webhook_events_account ON porkbun_webhook_events(porkbun_account_id);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('porkbun_accounts', 'pba', 'Porkbun Account');