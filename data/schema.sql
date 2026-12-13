-- SAGARA drying history schema (SQLite).
-- All timestamps are Unix epoch seconds in UTC.
-- Keep this file in sync with src/lib/db.ts and scripts/mqtt-logger.mjs.

PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 5000;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS drying_sessions (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id               TEXT NOT NULL UNIQUE,
  device_id            TEXT NOT NULL,
  started_at           INTEGER,
  finished_at          INTEGER,
  target_temp          REAL NOT NULL,
  temp_min             REAL,
  temp_max             REAL,
  temp_avg             REAL,
  timer_duration_sec   INTEGER NOT NULL DEFAULT 0,
  drying_duration_sec  INTEGER NOT NULL DEFAULT 0,
  total_duration_sec   INTEGER NOT NULL DEFAULT 0,
  completion_reason    TEXT NOT NULL,
  status               TEXT NOT NULL,
  operator_uid         TEXT,
  operator_email       TEXT,
  firmware_version     TEXT,
  created_at           INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_finished_at
  ON drying_sessions(finished_at DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_history_date
  ON drying_sessions(COALESCE(finished_at, created_at) DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_status
  ON drying_sessions(status);

CREATE INDEX IF NOT EXISTS idx_sessions_history_status_date
  ON drying_sessions(status, COALESCE(finished_at, created_at) DESC);

CREATE INDEX IF NOT EXISTS idx_sessions_device
  ON drying_sessions(device_id, finished_at DESC);

CREATE TABLE IF NOT EXISTS mobile_tokens (
  token TEXT PRIMARY KEY,
  uid TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mobile_tokens_uid ON mobile_tokens(uid);

CREATE TABLE IF NOT EXISTS completion_push (
  job_id TEXT NOT NULL,
  token TEXT NOT NULL,
  uid TEXT NOT NULL,
  retry_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(job_id, token)
);
