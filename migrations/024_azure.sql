CREATE TABLE azure_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    tenant_id TEXT,
    client_id TEXT,
    client_secret TEXT,
    subscription_id TEXT,
    subscription_name TEXT,
    account_name TEXT,
    project_id TEXT REFERENCES projects(id),
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE servers ADD COLUMN azure_account_id TEXT REFERENCES azure_accounts(id);
ALTER TABLE servers ADD COLUMN azure_vm_id TEXT;

CREATE INDEX idx_servers_azure_account_id ON servers(azure_account_id);
CREATE INDEX idx_servers_azure_vm_id ON servers(azure_vm_id);
CREATE INDEX idx_azure_accounts_project_id ON azure_accounts(project_id);

CREATE TABLE azure_wizard_previews (
    id TEXT PRIMARY KEY,
    preview_kind TEXT NOT NULL DEFAULT 'account',
    account_name TEXT,
    azure_account_id TEXT,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_azure_wizard_previews_created_at
    ON azure_wizard_previews(created_at);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('azure_accounts', 'azc', 'Azure Account');