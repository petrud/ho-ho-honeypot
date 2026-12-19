ALTER TABLE applied_flushes ADD COLUMN created_at TEXT;
UPDATE applied_flushes SET created_at = '1970-01-01T00:00:00.000Z' WHERE created_at IS NULL;
