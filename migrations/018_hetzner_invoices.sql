CREATE TABLE hetzner_invoices (
    id TEXT PRIMARY KEY,
    hetzner_account_id TEXT NOT NULL REFERENCES hetzner_accounts(id) ON DELETE CASCADE,
    invoice_number TEXT NOT NULL,
    invoice_date TEXT,
    customer_id TEXT,
    currency TEXT NOT NULL DEFAULT 'EUR',
    subtotal_excl_vat REAL,
    tax_rate REAL,
    tax_amount REAL,
    tax_code TEXT,
    total_incl_vat REAL NOT NULL,
    payment_note TEXT,
    source_filename TEXT,
    pdf_path TEXT,
    extracted_data TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'imported',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (hetzner_account_id, invoice_number)
);

CREATE INDEX idx_hetzner_invoices_account_id ON hetzner_invoices(hetzner_account_id);
CREATE INDEX idx_hetzner_invoices_invoice_number ON hetzner_invoices(invoice_number);

INSERT INTO entity_id_types (table_name, prefix, label)
VALUES ('hetzner_invoices', 'hin', 'Hetzner Invoice');