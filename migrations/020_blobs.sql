ALTER TABLE files RENAME TO blobs;

ALTER TABLE file_references RENAME TO blob_references;

ALTER TABLE blob_references RENAME COLUMN file_id TO blob_id;

ALTER TABLE hetzner_invoices RENAME COLUMN file_id TO blob_id;

UPDATE entity_id_types
SET table_name = 'blobs', label = 'Blob'
WHERE table_name = 'files';

UPDATE entity_id_types
SET table_name = 'blob_references', label = 'Blob Reference'
WHERE table_name = 'file_references';

DROP INDEX IF EXISTS idx_files_storage_path;
DROP INDEX IF EXISTS idx_file_references_file_id;
DROP INDEX IF EXISTS idx_file_references_reference;
DROP INDEX IF EXISTS idx_hetzner_invoices_file_id;

CREATE INDEX idx_blobs_storage_path ON blobs(storage_path);
CREATE INDEX idx_blob_references_blob_id ON blob_references(blob_id);
CREATE INDEX idx_blob_references_reference ON blob_references(reference_type, reference_id);
CREATE INDEX idx_hetzner_invoices_blob_id ON hetzner_invoices(blob_id);

UPDATE blobs
SET storage_path = REPLACE(storage_path, 'data/files/', 'data/blobs/')
WHERE storage_path LIKE 'data/files/%';