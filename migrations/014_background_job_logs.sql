-- Deployment / background job log archives (live logs stream via WebSocket)

ALTER TABLE background_jobs ADD COLUMN log_temp_dir TEXT;
ALTER TABLE background_jobs ADD COLUMN log_archive_path TEXT;
ALTER TABLE background_jobs ADD COLUMN log_archive_blob BLOB;