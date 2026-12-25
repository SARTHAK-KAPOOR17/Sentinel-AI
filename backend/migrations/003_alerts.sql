-- A server's own critical limits, in percent. Empty means the usual one.
ALTER TABLE servers ADD COLUMN cpu_limit SMALLINT;
ALTER TABLE servers ADD COLUMN ram_limit SMALLINT;
ALTER TABLE servers ADD COLUMN disk_limit SMALLINT;

-- Off for computers that are switched off now and then. Nobody was asked about the
-- servers that exist already, so they start with "off" and new ones with "on".
ALTER TABLE servers ADD COLUMN offline_alerts BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE servers ALTER COLUMN offline_alerts SET DEFAULT true;

ALTER TABLE users ADD COLUMN email_alerts BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE alerts (
  id BIGSERIAL PRIMARY KEY,
  server_id UUID NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
  cause TEXT NOT NULL CHECK (cause IN ('cpu', 'ram', 'disk', 'temperature', 'offline')),
  severity TEXT NOT NULL CHECK (severity IN ('warning', 'critical')),
  -- The value that opened or raised the alert. Empty for offline alerts.
  value DOUBLE PRECISION,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  -- When the emails about its start and its end were sent, if they were.
  opened_email_at TIMESTAMPTZ,
  closed_email_at TIMESTAMPTZ
);
-- At most one open alert per server and cause, even if two backends notice the
-- same problem at the same moment.
CREATE UNIQUE INDEX alerts_open_idx ON alerts (server_id, cause) WHERE closed_at IS NULL;
CREATE INDEX alerts_server_idx ON alerts (server_id, id DESC);
