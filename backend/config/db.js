import dotenv from 'dotenv';
import { mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config({ quiet: true });

// With DATABASE_URL or DB_HOST set we use that PostgreSQL server. Without them,
// local development uses PGlite: real PostgreSQL embedded in the Node process,
// saved on disk, so nothing extra has to be installed.
const DEFAULT_DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.data', 'postgres');

let client = null;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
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
  )`,
  'CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique_idx ON users (LOWER(email))',
  `CREATE TABLE IF NOT EXISTS servers (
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
  )`,
  'CREATE INDEX IF NOT EXISTS servers_user_idx ON servers (user_id)',
  // Nullable metrics are ones a machine may be unable to report.
  `CREATE TABLE IF NOT EXISTS telemetry (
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
  )`,
  'CREATE INDEX IF NOT EXISTS telemetry_server_time_idx ON telemetry (server_id, recorded_at DESC)',
  'CREATE INDEX IF NOT EXISTS telemetry_time_idx ON telemetry (recorded_at)'
];

async function connectToPostgres() {
  const { default: pg } = await import('pg');
  const options = process.env.DATABASE_URL
    ? { connectionString: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME || 'sentinel_ai',
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD || undefined
      };

  if (process.env.DB_SSL === 'true') {
    options.ssl = true;
  }

  const pool = new pg.Pool({ ...options, max: 10, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
  // An idle connection dropping must not crash the process; the pool reconnects.
  pool.on('error', (error) => console.error('PostgreSQL connection error:', error.message));
  return { query: (sql, params) => pool.query(sql, params), close: () => pool.end(), label: 'PostgreSQL server' };
}

async function openEmbeddedPostgres(dataDir) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (!dataDir.startsWith('memory://')) {
    mkdirSync(dataDir, { recursive: true });
  }
  const database = await PGlite.create(dataDir);
  return {
    query: (sql, params) => database.query(sql, params),
    close: () => database.close(),
    label: `embedded PostgreSQL (${dataDir})`
  };
}

export async function initializeDatabase() {
  if (process.env.DATABASE_URL || process.env.DB_HOST) {
    client = await connectToPostgres();
  } else if (process.env.NODE_ENV === 'production') {
    throw new Error('Set DATABASE_URL or DB_HOST: production needs a PostgreSQL server.');
  } else {
    client = await openEmbeddedPostgres(process.env.PGLITE_DIR || DEFAULT_DATA_DIR);
  }

  for (const statement of SCHEMA) {
    await client.query(statement);
  }
  console.log(`Database ready: ${client.label}`);
}

export async function closeDatabase() {
  await client?.close();
  client = null;
}

export async function query(sql, params) {
  if (!client) {
    throw new Error('Database is not initialized');
  }
  return client.query(sql, params);
}

export default { query };
