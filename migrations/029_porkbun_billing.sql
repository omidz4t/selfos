ALTER TABLE porkbun_accounts ADD COLUMN account_balance_cents INTEGER;
ALTER TABLE porkbun_accounts ADD COLUMN account_balance_display TEXT;
ALTER TABLE porkbun_accounts ADD COLUMN balance_synced_at TEXT;