CREATE TABLE linode_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    api_token TEXT,
    account_username TEXT,
    linode_user_id TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE servers ADD COLUMN linode_account_id TEXT REFERENCES linode_accounts(id);
ALTER TABLE servers ADD COLUMN linode_instance_id TEXT;

CREATE INDEX idx_servers_linode_account_id ON servers(linode_account_id);
CREATE INDEX idx_servers_linode_instance_id ON servers(linode_instance_id);

CREATE TABLE linode_wizard_previews (
    id TEXT PRIMARY KEY,
    preview_kind TEXT NOT NULL DEFAULT 'account',
    account_name TEXT,
    linode_account_id TEXT,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_linode_wizard_previews_created_at
    ON linode_wizard_previews(created_at);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('linode_accounts', 'lac', 'Linode Account');