-- User-flagged spam / scam / non-native token noise to exclude from finance totals.
ALTER TABLE wallet_transactions ADD COLUMN ignored INTEGER NOT NULL DEFAULT 0;

CREATE INDEX idx_wallet_transactions_ignored ON wallet_transactions(ignored);
