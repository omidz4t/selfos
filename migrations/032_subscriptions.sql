-- Personal recurring subscriptions (SaaS, media, tools, etc.).
-- Local finance tracking only — not cloud provider Azure "subscriptions".

CREATE TABLE subscriptions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    billing_cycle TEXT NOT NULL DEFAULT 'monthly',
    status TEXT NOT NULL DEFAULT 'active',
    start_date TEXT,
    next_billing_date TEXT,
    end_date TEXT,
    auto_renew INTEGER NOT NULL DEFAULT 1,
    category TEXT,
    website_id TEXT REFERENCES websites(id) ON DELETE SET NULL,
    website_account_id TEXT REFERENCES website_accounts(id) ON DELETE SET NULL,
    url TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_subscriptions_status ON subscriptions(status);
CREATE INDEX idx_subscriptions_next_billing_date ON subscriptions(next_billing_date);
CREATE INDEX idx_subscriptions_website_id ON subscriptions(website_id);
CREATE INDEX idx_subscriptions_category ON subscriptions(category);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('subscriptions', 'sub', 'Subscription');
