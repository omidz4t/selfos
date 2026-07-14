ALTER TABLE domains ADD COLUMN arvan_account_id TEXT REFERENCES arvan_accounts(id);
CREATE INDEX idx_domains_arvan_account_id ON domains(arvan_account_id);