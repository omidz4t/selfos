-- Optional primary crypto address on people (for tracking wallets/transactions).

ALTER TABLE people ADD COLUMN wallet_network TEXT;
ALTER TABLE people ADD COLUMN wallet_address TEXT;

CREATE INDEX idx_people_wallet_network ON people(wallet_network);
