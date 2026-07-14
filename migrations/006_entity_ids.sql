-- Public entity ID registry: prefix map + global Sonyflake index.

CREATE TABLE entity_id_types (
    table_name TEXT PRIMARY KEY,
    prefix TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL
);

CREATE TABLE entity_ids (
    id TEXT PRIMARY KEY,
    table_name TEXT NOT NULL REFERENCES entity_id_types(table_name),
    flake INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_entity_ids_table ON entity_ids(table_name);
CREATE INDEX idx_entity_ids_flake ON entity_ids(flake);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('providers', 'prv', 'Provider'),
    ('provider_accounts', 'pac', 'Provider Account'),
    ('cloudflare_accounts', 'cfa', 'Cloudflare Account'),
    ('projects', 'prj', 'Project'),
    ('people', 'per', 'Person'),
    ('person_keys', 'pky', 'Person Key'),
    ('websites', 'web', 'Website'),
    ('website_accounts', 'wac', 'Website Account'),
    ('servers', 'srv', 'Server'),
    ('domains', 'dom', 'Domain'),
    ('dns_records', 'dns', 'DNS Record'),
    ('domain_activities', 'dac', 'Domain Activity'),
    ('domain_invoices', 'din', 'Domain Invoice'),
    ('server_access', 'sac', 'Server Access'),
    ('server_services', 'ssv', 'Server Service'),
    ('server_service_accounts', 'ssa', 'Service Account'),
    ('server_systemd_units', 'sun', 'Systemd Unit'),
    ('server_invoices', 'sin', 'Server Invoice'),
    ('exchange_rates', 'xrt', 'Exchange Rate'),
    ('server_activities', 'sav', 'Server Activity'),
    ('tags', 'tag', 'Tag'),
    ('tag_assignments', 'tas', 'Tag Assignment');