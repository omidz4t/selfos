-- Shared access to person-owned keys (owner is person_keys.person_id).

CREATE TABLE person_key_access (
    id TEXT PRIMARY KEY,
    key_id TEXT NOT NULL REFERENCES person_keys(id) ON DELETE CASCADE,
    person_id TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE,
    access_role TEXT NOT NULL DEFAULT 'use',
    granted_at TEXT NOT NULL DEFAULT (datetime('now')),
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(key_id, person_id)
);

CREATE INDEX idx_person_key_access_key_id ON person_key_access(key_id);
CREATE INDEX idx_person_key_access_person_id ON person_key_access(person_id);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('person_key_access', 'pka', 'Person Key Access');