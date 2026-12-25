import { readdirSync, readFileSync } from 'node:fs';
import { logger } from '../services/logger.js';

// The files in migrations/ change the tables step by step, in the order of their
// names. Never edit one that has already run somewhere: add a new file instead.
// Steps only add things, so the previous version of the app still works with the
// new tables and an update can be rolled back.
const FOLDER = new URL('../migrations/', import.meta.url);
const LOCK_ID = 726_655;

export async function migrate(connection) {
  // Changing a big table can take longer than the app's own queries may.
  await connection.query('SET LOCAL statement_timeout = 0');
  // Two backends that start together must not run the same step twice.
  await connection.query('SELECT pg_advisory_xact_lock($1)', [LOCK_ID]);
  await connection.run(
    'CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())'
  );
  const { rows } = await connection.query('SELECT name FROM schema_migrations');
  const applied = new Set(rows.map(({ name }) => name));

  for (const name of readdirSync(FOLDER).filter((file) => file.endsWith('.sql')).sort()) {
    if (applied.has(name)) continue;
    await connection.run(readFileSync(new URL(name, FOLDER), 'utf8'));
    await connection.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    logger.info({ migration: name }, 'Database updated');
  }
}
