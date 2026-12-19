CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  timestamp TEXT NOT NULL,
  tier TEXT,
  ua_family TEXT,
  floor INTEGER,
  visitor_hash TEXT NOT NULL,
  user_initiated INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL,
  path TEXT,
  jumped INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS events_timestamp ON events (timestamp);
CREATE INDEX IF NOT EXISTS events_source ON events (source);

CREATE TABLE IF NOT EXISTS aggregates (
  name TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS ua_stats (
  ua_family TEXT PRIMARY KEY,
  visits INTEGER NOT NULL DEFAULT 0,
  deepest_floor INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS daily_uniques (
  day TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  metric TEXT NOT NULL,
  PRIMARY KEY (day, visitor_hash, metric)
);

CREATE TABLE IF NOT EXISTS applied_flushes (
  id TEXT PRIMARY KEY
);
