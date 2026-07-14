CREATE TABLE files (
    id TEXT PRIMARY KEY,
    storage_path TEXT NOT NULL UNIQUE,
    original_filename TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
    size_bytes INTEGER NOT NULL,
    sha256 TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE file_references (
    id TEXT PRIMARY KEY,
    file_id TEXT NOT NULL REFERENCES files(id) ON DELETE CASCADE,
    reference_type TEXT NOT NULL,
    reference_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'attachment',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(reference_type, reference_id, role)
);

CREATE INDEX idx_files_storage_path ON files(storage_path);
CREATE INDEX idx_file_references_file_id ON file_references(file_id);
CREATE INDEX idx_file_references_reference ON file_references(reference_type, reference_id);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('files', 'fil', 'File'),
    ('file_references', 'fre', 'File Reference');

ALTER TABLE hetzner_invoices ADD COLUMN file_id TEXT REFERENCES files(id);
CREATE INDEX idx_hetzner_invoices_file_id ON hetzner_invoices(file_id);