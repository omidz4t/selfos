-- Finance asset management: wallets (public address only) + transaction history.

CREATE TABLE wallets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    network TEXT NOT NULL,
    address TEXT NOT NULL,
    person_id TEXT REFERENCES people(id),
    is_active INTEGER NOT NULL DEFAULT 1,
    native_balance TEXT,
    native_symbol TEXT,
    last_synced_at TEXT,
    explorer_url TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(network, address)
);

CREATE INDEX idx_wallets_person_id ON wallets(person_id);
CREATE INDEX idx_wallets_network ON wallets(network);
CREATE INDEX idx_wallets_is_active ON wallets(is_active);

CREATE TABLE wallet_transactions (
    id TEXT PRIMARY KEY,
    wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
    person_id TEXT REFERENCES people(id),
    tx_hash TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'unknown',
    amount TEXT NOT NULL DEFAULT '0',
    asset_symbol TEXT NOT NULL DEFAULT 'UNKNOWN',
    asset_contract TEXT,
    from_address TEXT,
    to_address TEXT,
    fee_amount TEXT,
    status TEXT NOT NULL DEFAULT 'confirmed',
    block_height INTEGER,
    tx_timestamp TEXT,
    explorer_url TEXT,
    notes TEXT,
    raw_json TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(wallet_id, tx_hash, asset_symbol, direction, amount)
);

CREATE INDEX idx_wallet_transactions_wallet_id ON wallet_transactions(wallet_id);
CREATE INDEX idx_wallet_transactions_person_id ON wallet_transactions(person_id);
CREATE INDEX idx_wallet_transactions_tx_hash ON wallet_transactions(tx_hash);
CREATE INDEX idx_wallet_transactions_tx_timestamp ON wallet_transactions(tx_timestamp);
CREATE INDEX idx_wallet_transactions_status ON wallet_transactions(status);

INSERT INTO entity_id_types (table_name, prefix, label) VALUES
    ('wallets', 'wal', 'Wallet'),
    ('wallet_transactions', 'wtx', 'Wallet Transaction');
