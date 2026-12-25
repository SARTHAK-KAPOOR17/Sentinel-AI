-- The tables from before migrations existed, so this step also runs safely on
-- databases that already have them.
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password TEXT,
  google_id TEXT UNIQUE,
  github_id TEXT UNIQUE,
  provider TEXT,
  picture TEXT,
  role TEXT NOT NULL DEFAULT 'viewer',
  is_verified BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx ON users (LOWER(email));

CREATE TABLE IF NOT EXISTS servers (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  environment TEXT NOT NULL,
  api_key_hash TEXT UNIQUE NOT NULL,
  hostname TEXT,
  os TEXT,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS servers_user_idx ON servers (user_id);

-- Columns that may be empty are readings that a machine may be unable to report.
CREATE TABLE IF NOT EXISTS telemetry (
  id BIGSERIAL PRIMARY KEY,
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL,
  cpu DOUBLE PRECISION NOT NULL,
  ram DOUBLE PRECISION NOT NULL,
  disk DOUBLE PRECISION NOT NULL,
  temperature DOUBLE PRECISION,
  network DOUBLE PRECISION,
  latency DOUBLE PRECISION,
  processes INTEGER,
  uptime_hours DOUBLE PRECISION
);
CREATE INDEX IF NOT EXISTS telemetry_server_time_idx ON telemetry (server_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS telemetry_time_idx ON telemetry (recorded_at);
