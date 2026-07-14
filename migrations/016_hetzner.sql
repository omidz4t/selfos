CREATE TABLE hetzner_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    api_token TEXT,
    account_name TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE servers ADD COLUMN hetzner_account_id TEXT REFERENCES hetzner_accounts(id);
ALTER TABLE servers ADD COLUMN hetzner_server_id TEXT;

CREATE INDEX idx_servers_hetzner_account_id ON servers(hetzner_account_id);
CREATE INDEX idx_servers_hetzner_server_id ON servers(hetzner_server_id);

CREATE TABLE hetzner_wizard_previews (
    id TEXT PRIMARY KEY,
    preview_kind TEXT NOT NULL DEFAULT 'account',
    account_name TEXT,
    hetzner_account_id TEXT,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_hetzner_wizard_previews_created_at
    ON hetzner_wizard_previews(created_at);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('hetzner_accounts', 'hac', 'Hetzner Account');