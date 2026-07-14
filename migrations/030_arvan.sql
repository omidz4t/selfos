CREATE TABLE arvan_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    api_key TEXT,
    account_name TEXT,
    project_id TEXT REFERENCES projects(id),
    account_balance_rials INTEGER,
    account_balance_display TEXT,
    balance_synced_at TEXT,
    monthly_estimate_rials INTEGER,
    monthly_estimate_display TEXT,
    cdn_domain_count INTEGER,
    instances_used INTEGER,
    cores_used INTEGER,
    ram_used_mb INTEGER,
    billing_synced_at TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE servers ADD COLUMN arvan_account_id TEXT REFERENCES arvan_accounts(id);
ALTER TABLE servers ADD COLUMN arvan_server_id TEXT;

CREATE INDEX idx_servers_arvan_account_id ON servers(arvan_account_id);
CREATE INDEX idx_servers_arvan_server_id ON servers(arvan_server_id);
CREATE INDEX idx_arvan_accounts_project_id ON arvan_accounts(project_id);

CREATE TABLE arvan_wizard_previews (
    id TEXT PRIMARY KEY,
    preview_kind TEXT NOT NULL DEFAULT 'account',
    account_name TEXT,
    arvan_account_id TEXT,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_arvan_wizard_previews_created_at
    ON arvan_wizard_previews(created_at);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('arvan_accounts', 'arc', 'Arvan Account');