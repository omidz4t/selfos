-- Persist USD valuation and exchange rate on wallet transactions.

ALTER TABLE wallet_transactions ADD COLUMN amount_usd REAL;
ALTER TABLE wallet_transactions ADD COLUMN exchange_rate_usd REAL;
