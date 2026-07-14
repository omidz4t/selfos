ALTER TABLE azure_accounts ADD COLUMN refresh_token TEXT;
ALTER TABLE azure_accounts ADD COLUMN auth_kind TEXT NOT NULL DEFAULT 'service_principal';