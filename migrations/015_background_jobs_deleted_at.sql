-- Soft-delete for background jobs (e.g. removed deployments)

ALTER TABLE background_jobs ADD COLUMN deleted_at TEXT;

CREATE INDEX idx_background_jobs_deleted_at ON background_jobs(deleted_at);