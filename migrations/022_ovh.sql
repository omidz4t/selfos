CREATE TABLE ovh_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    application_key TEXT,
    application_secret TEXT,
    consumer_key TEXT,
    endpoint TEXT NOT NULL DEFAULT 'ovh-ca',
    account_name TEXT,
    project_id TEXT REFERENCES projects(id),
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE servers ADD COLUMN ovh_account_id TEXT REFERENCES ovh_accounts(id);
ALTER TABLE servers ADD COLUMN ovh_server_id TEXT;

CREATE INDEX idx_servers_ovh_account_id ON servers(ovh_account_id);
CREATE INDEX idx_servers_ovh_server_id ON servers(ovh_server_id);
CREATE INDEX idx_ovh_accounts_project_id ON ovh_accounts(project_id);

CREATE TABLE ovh_wizard_previews (
    id TEXT PRIMARY KEY,
    preview_kind TEXT NOT NULL DEFAULT 'account',
    account_name TEXT,
    ovh_account_id TEXT,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_ovh_wizard_previews_created_at
    ON ovh_wizard_previews(created_at);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('ovh_accounts', 'oac', 'OVH Account');