-- Personal Life Management App - SQLite Schema
-- Adapted from PostgreSQL schema (2026-06-18)

PRAGMA foreign_keys = ON;

CREATE TABLE providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    website TEXT,
    api_base_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE provider_accounts (
    id TEXT PRIMARY KEY,
    provider_id TEXT REFERENCES providers(id),
    account_email TEXT NOT NULL,
    account_name TEXT,
    api_key TEXT,
    api_secret TEXT,
    totp_secret TEXT,
    totp_enabled INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(provider_id, account_email)
);

CREATE TABLE cloudflare_accounts (
    id TEXT PRIMARY KEY,
    account_email TEXT NOT NULL UNIQUE,
    api_token TEXT,
    api_key TEXT,
    account_id TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    start_date TEXT,
    end_date TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE people (
    id TEXT PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    role TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE person_keys (
    id TEXT PRIMARY KEY,
    person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    key_name TEXT,
    key_type TEXT,
    key_value TEXT,
    fingerprint TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE websites (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    site_type TEXT NOT NULL,
    url TEXT,
    is_cloudflare INTEGER NOT NULL DEFAULT 0,
    api_base_url TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE website_accounts (
    id TEXT PRIMARY KEY,
    website_id TEXT NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
    account_name TEXT NOT NULL,
    username TEXT,
    password_hash TEXT,
    api_key TEXT,
    api_secret TEXT,
    totp_secret TEXT,
    role TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE servers (
    id TEXT PRIMARY KEY,
    provider_account_id TEXT REFERENCES provider_accounts(id),
    name TEXT NOT NULL,
    hostname TEXT,
    ipv4 TEXT,
    ipv6 TEXT,
    region TEXT,
    country_code TEXT,
    latitude REAL,
    longitude REAL,
    server_type TEXT,
    cpu_cores INTEGER,
    ram_gb INTEGER,
    storage_gb INTEGER,
    bandwidth_gb INTEGER,
    os_name TEXT,
    os_version TEXT,
    init_system TEXT NOT NULL DEFAULT 'systemd',
    ssh_user TEXT NOT NULL DEFAULT 'root',
    ssh_port INTEGER NOT NULL DEFAULT 22,
    ssh_key_path TEXT,
    ssh_password_hash TEXT,
    purchase_date TEXT,
    renewal_date TEXT,
    billing_period TEXT NOT NULL DEFAULT 'monthly',
    monthly_cost REAL,
    currency TEXT NOT NULL DEFAULT 'USD',
    status TEXT NOT NULL DEFAULT 'active',
    tags TEXT,
    notes TEXT,
    last_backup_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE domains (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    owner_person_id TEXT REFERENCES people(id),
    purchased_for_person_id TEXT REFERENCES people(id),
    purchased_from_website_id TEXT REFERENCES websites(id),
    managed_by_website_id TEXT REFERENCES websites(id),
    registrar TEXT,
    registrar_account TEXT,
    registrar_provider_account_id TEXT REFERENCES provider_accounts(id),
    purchase_date TEXT,
    purchase_price REAL,
    purchase_currency TEXT NOT NULL DEFAULT 'USD',
    renewal_price REAL,
    renewal_currency TEXT NOT NULL DEFAULT 'USD',
    expiry_date TEXT,
    auto_renew INTEGER NOT NULL DEFAULT 1,
    registration_years INTEGER NOT NULL DEFAULT 1,
    nameservers TEXT,
    cloudflare_account_id TEXT REFERENCES cloudflare_accounts(id),
    cloudflare_zone_id TEXT,
    dns_provider TEXT NOT NULL DEFAULT 'Cloudflare',
    whois_privacy INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE dns_records (
    id TEXT PRIMARY KEY,
    domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    server_id TEXT REFERENCES servers(id) ON DELETE SET NULL,
    record_type TEXT NOT NULL,
    host TEXT NOT NULL DEFAULT '@',
    full_hostname TEXT,
    value TEXT NOT NULL,
    ttl INTEGER NOT NULL DEFAULT 3600,
    priority INTEGER,
    proxied INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE domain_activities (
    id TEXT PRIMARY KEY,
    domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL,
    description TEXT,
    metadata TEXT,
    performed_by TEXT NOT NULL DEFAULT 'me',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE domain_invoices (
    id TEXT PRIMARY KEY,
    domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    period_start TEXT,
    period_end TEXT,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    due_date TEXT,
    paid_date TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    description TEXT,
    invoice_number TEXT,
    invoice_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE server_projects (
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    role TEXT,
    assigned_at TEXT DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (server_id, project_id)
);

CREATE TABLE project_people (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    role TEXT,
    notes TEXT,
    assigned_at TEXT DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (project_id, person_id)
);

CREATE TABLE server_access (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    key_id TEXT REFERENCES person_keys(id),
    username TEXT,
    password_hash TEXT,
    access_method TEXT NOT NULL DEFAULT 'ssh_key',
    access_type TEXT,
    granted_at TEXT NOT NULL DEFAULT (datetime('now')),
    expires_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(server_id, person_id, access_method)
);

CREATE TABLE server_services (
    id TEXT PRIMARY KEY,
    server_id TEXT REFERENCES servers(id) ON DELETE CASCADE,
    service_name TEXT,
    version TEXT,
    port_start INTEGER,
    port_end INTEGER,
    web_ui_url TEXT,
    is_web INTEGER NOT NULL DEFAULT 0,
    is_running INTEGER NOT NULL DEFAULT 1,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE server_service_accounts (
    id TEXT PRIMARY KEY,
    server_service_id TEXT NOT NULL REFERENCES server_services(id) ON DELETE CASCADE,
    account_name TEXT NOT NULL,
    username TEXT,
    password_hash TEXT,
    totp_secret TEXT,
    access_url TEXT,
    role_in_service TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE server_systemd_units (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    unit_name TEXT NOT NULL,
    unit_type TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 0,
    description TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(server_id, unit_name)
);

CREATE TABLE server_invoices (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    period_start TEXT,
    period_end TEXT,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    due_date TEXT,
    paid_date TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    description TEXT,
    invoice_number TEXT,
    invoice_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE exchange_rates (
    id TEXT PRIMARY KEY,
    from_currency TEXT NOT NULL,
    to_currency TEXT NOT NULL,
    rate REAL NOT NULL,
    rate_date TEXT NOT NULL,
    source TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(from_currency, to_currency, rate_date)
);

CREATE TABLE server_activities (
    id TEXT PRIMARY KEY,
    server_id TEXT NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    action_type TEXT NOT NULL,
    description TEXT,
    metadata TEXT,
    performed_by TEXT NOT NULL DEFAULT 'me',
    ip_address TEXT,
    user_agent TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE tags (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    color TEXT,
    description TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE tag_assignments (
    id TEXT PRIMARY KEY,
    tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
    taggable_type TEXT NOT NULL,
    taggable_id TEXT NOT NULL,
    assigned_by TEXT NOT NULL DEFAULT 'me',
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(tag_id, taggable_type, taggable_id)
);

CREATE INDEX idx_websites_type ON websites(site_type);
CREATE INDEX idx_website_accounts_website_id ON website_accounts(website_id);
CREATE INDEX idx_domains_purchased_from ON domains(purchased_from_website_id);
CREATE INDEX idx_domains_managed_by ON domains(managed_by_website_id);
CREATE INDEX idx_domains_purchased_for ON domains(purchased_for_person_id);
CREATE INDEX idx_domain_invoices_domain_id ON domain_invoices(domain_id);
CREATE INDEX idx_domain_invoices_status ON domain_invoices(status);
CREATE INDEX idx_servers_status ON servers(status);
CREATE INDEX idx_server_service_accounts_service_id ON server_service_accounts(server_service_id);
CREATE INDEX idx_project_people_project_id ON project_people(project_id);
CREATE INDEX idx_domains_expiry_date ON domains(expiry_date);
CREATE INDEX idx_dns_records_server_id ON dns_records(server_id);
CREATE INDEX idx_tag_assignments_taggable ON tag_assignments(taggable_type, taggable_id);