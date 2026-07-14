CREATE TABLE project_domains (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    domain_id TEXT NOT NULL REFERENCES domains(id) ON DELETE CASCADE,
    role TEXT,
    assigned_at TEXT DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (project_id, domain_id)
);

CREATE TABLE project_dns_records (
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    dns_record_id TEXT NOT NULL REFERENCES dns_records(id) ON DELETE CASCADE,
    role TEXT,
    assigned_at TEXT DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (project_id, dns_record_id)
);

CREATE INDEX idx_project_domains_project_id ON project_domains(project_id);
CREATE INDEX idx_project_dns_records_project_id ON project_dns_records(project_id);