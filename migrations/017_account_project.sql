ALTER TABLE cloudflare_accounts
    ADD COLUMN project_id TEXT REFERENCES projects(id);

ALTER TABLE linode_accounts
    ADD COLUMN project_id TEXT REFERENCES projects(id);

ALTER TABLE hetzner_accounts
    ADD COLUMN project_id TEXT REFERENCES projects(id);

CREATE INDEX idx_cloudflare_accounts_project_id ON cloudflare_accounts(project_id);
CREATE INDEX idx_linode_accounts_project_id ON linode_accounts(project_id);
CREATE INDEX idx_hetzner_accounts_project_id ON hetzner_accounts(project_id);