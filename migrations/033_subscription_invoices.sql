-- Invoices / payment records for personal subscriptions.

CREATE TABLE subscription_invoices (
    id TEXT PRIMARY KEY,
    subscription_id TEXT NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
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

CREATE INDEX idx_subscription_invoices_subscription_id
    ON subscription_invoices(subscription_id);
CREATE INDEX idx_subscription_invoices_status
    ON subscription_invoices(status);
CREATE INDEX idx_subscription_invoices_due_date
    ON subscription_invoices(due_date);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('subscription_invoices', 'sbi', 'Subscription Invoice');
