-- People payouts: money you send to people you manage (contractors, team, project work).
-- Example: pay recipient $2000 USD monthly on the 6th; link crypto txs as settlement.

CREATE TABLE payouts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    person_id TEXT NOT NULL REFERENCES people(id),
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL DEFAULT 'USD',
    frequency TEXT NOT NULL DEFAULT 'monthly',
    payment_day INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    start_date TEXT,
    next_payment_date TEXT,
    end_date TEXT,
    description TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_payouts_person_id ON payouts(person_id);
CREATE INDEX idx_payouts_project_id ON payouts(project_id);
CREATE INDEX idx_payouts_status ON payouts(status);
CREATE INDEX idx_payouts_frequency ON payouts(frequency);
CREATE INDEX idx_payouts_next_payment_date ON payouts(next_payment_date);

-- Crypto settlement: many wallet transactions can settle one payout arrangement.
ALTER TABLE wallet_transactions
    ADD COLUMN payout_id TEXT REFERENCES payouts(id) ON DELETE SET NULL;

CREATE INDEX idx_wallet_transactions_payout_id ON wallet_transactions(payout_id);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('payouts', 'pay', 'Payout');
