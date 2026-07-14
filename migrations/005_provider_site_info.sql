-- Website metadata fetched server-side from the provider homepage.
ALTER TABLE providers ADD COLUMN site_title TEXT;
ALTER TABLE providers ADD COLUMN site_description TEXT;