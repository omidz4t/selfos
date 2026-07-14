CREATE TABLE cloudflare_wizard_previews (
    id TEXT PRIMARY KEY,
    account_name TEXT NOT NULL,
    auth_json TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_cloudflare_wizard_previews_created_at
    ON cloudflare_wizard_previews(created_at);