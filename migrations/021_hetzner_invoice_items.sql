CREATE TABLE hetzner_invoice_items (
    id TEXT PRIMARY KEY,
    hetzner_invoice_id TEXT NOT NULL REFERENCES hetzner_invoices(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    product_code TEXT NOT NULL,
    description TEXT,
    unit TEXT,
    quantity INTEGER,
    unit_price_excl_vat REAL,
    total_excl_vat REAL NOT NULL,
    server_id TEXT REFERENCES servers(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (hetzner_invoice_id, position)
);

CREATE INDEX idx_hetzner_invoice_items_invoice_id ON hetzner_invoice_items(hetzner_invoice_id);
CREATE INDEX idx_hetzner_invoice_items_server_id ON hetzner_invoice_items(server_id);

INSERT INTO entity_id_types (table_name, prefix, label)
VALUES ('hetzner_invoice_items', 'hii', 'Hetzner Invoice Item');