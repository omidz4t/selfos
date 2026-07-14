-- User-assigned category for wallet transactions (expense/income labels).

ALTER TABLE wallet_transactions ADD COLUMN category TEXT;

CREATE INDEX idx_wallet_transactions_category ON wallet_transactions(category);
