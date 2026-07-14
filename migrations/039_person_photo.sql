-- Optional profile photo for people (content-addressed blob).
ALTER TABLE people ADD COLUMN photo_blob_id TEXT REFERENCES blobs(id) ON DELETE SET NULL;

CREATE INDEX idx_people_photo_blob_id ON people(photo_blob_id);
