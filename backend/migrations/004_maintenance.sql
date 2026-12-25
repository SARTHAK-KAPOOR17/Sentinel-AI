-- When a regular job last succeeded. deploy/backup.sh writes "backup" here, so that
-- somebody notices if the data is no longer saved.
CREATE TABLE maintenance (
  task TEXT PRIMARY KEY,
  finished_at TIMESTAMPTZ NOT NULL
);
