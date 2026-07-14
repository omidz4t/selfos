-- Subscriptions and invoices belong to a person (default: Me).

ALTER TABLE subscriptions ADD COLUMN person_id TEXT REFERENCES people(id);
ALTER TABLE subscription_invoices ADD COLUMN person_id TEXT REFERENCES people(id);
ALTER TABLE domain_invoices ADD COLUMN person_id TEXT REFERENCES people(id);
ALTER TABLE server_invoices ADD COLUMN person_id TEXT REFERENCES people(id);

-- Backfill existing rows to the default Me person when present.
UPDATE subscriptions
SET person_id = (
    SELECT id FROM people
    WHERE notes = 'selfos:me' OR LOWER(full_name) = 'me'
    ORDER BY created_at
    LIMIT 1
)
WHERE person_id IS NULL;

UPDATE subscription_invoices
SET person_id = (
    SELECT id FROM people
    WHERE notes = 'selfos:me' OR LOWER(full_name) = 'me'
    ORDER BY created_at
    LIMIT 1
)
WHERE person_id IS NULL;

UPDATE domain_invoices
SET person_id = (
    SELECT id FROM people
    WHERE notes = 'selfos:me' OR LOWER(full_name) = 'me'
    ORDER BY created_at
    LIMIT 1
)
WHERE person_id IS NULL;

UPDATE server_invoices
SET person_id = (
    SELECT id FROM people
    WHERE notes = 'selfos:me' OR LOWER(full_name) = 'me'
    ORDER BY created_at
    LIMIT 1
)
WHERE person_id IS NULL;

CREATE INDEX idx_subscriptions_person_id ON subscriptions(person_id);
CREATE INDEX idx_subscription_invoices_person_id ON subscription_invoices(person_id);
CREATE INDEX idx_domain_invoices_person_id ON domain_invoices(person_id);
CREATE INDEX idx_server_invoices_person_id ON server_invoices(person_id);
