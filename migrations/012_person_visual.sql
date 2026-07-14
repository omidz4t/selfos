-- Optional emoji or Tabler icon slug for people cards and relation links.
ALTER TABLE people ADD COLUMN emoji TEXT;
ALTER TABLE people ADD COLUMN icon TEXT;