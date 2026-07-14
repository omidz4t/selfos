-- Each person may designate one managed SSH key as their default.

ALTER TABLE people ADD COLUMN default_key_id TEXT REFERENCES person_keys(id) ON DELETE SET NULL;

CREATE INDEX idx_people_default_key_id ON people(default_key_id);

-- Backfill: first active key per person becomes the default.
UPDATE people
SET default_key_id = (
    SELECT id
    FROM person_keys
    WHERE person_keys.person_id = people.id
      AND is_active = 1
    ORDER BY created_at ASC
    LIMIT 1
)
WHERE default_key_id IS NULL
  AND EXISTS (
    SELECT 1 FROM person_keys WHERE person_keys.person_id = people.id AND is_active = 1
  );

-- Auto-assign default when the first active key is created.
CREATE TRIGGER person_keys_set_default_after_insert
AFTER INSERT ON person_keys
WHEN NEW.is_active = 1
BEGIN
    UPDATE people
    SET default_key_id = NEW.id,
        updated_at = datetime('now')
    WHERE id = NEW.person_id
      AND default_key_id IS NULL;
END;

-- Reassign default when the current default key is deleted.
CREATE TRIGGER person_keys_reassign_default_after_delete
AFTER DELETE ON person_keys
BEGIN
    UPDATE people
    SET default_key_id = (
        SELECT id
        FROM person_keys
        WHERE person_id = OLD.person_id
          AND is_active = 1
        ORDER BY created_at ASC
        LIMIT 1
    ),
    updated_at = datetime('now')
    WHERE id = OLD.person_id
      AND default_key_id = OLD.id;
END;

-- Clear default when the current default key is deactivated.
CREATE TRIGGER person_keys_clear_default_after_deactivate
AFTER UPDATE OF is_active ON person_keys
WHEN OLD.is_active = 1 AND NEW.is_active = 0 AND OLD.id = (
    SELECT default_key_id FROM people WHERE id = NEW.person_id
)
BEGIN
    UPDATE people
    SET default_key_id = (
        SELECT id
        FROM person_keys
        WHERE person_id = NEW.person_id
          AND is_active = 1
          AND id != NEW.id
        ORDER BY created_at ASC
        LIMIT 1
    ),
    updated_at = datetime('now')
    WHERE id = NEW.person_id;
END;