import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './env.js';
import { migrate } from './migrate.js';
import { logger } from '../services/logger.js';
import { queryDuration } from '../services/metrics.js';

// With DATABASE_URL or DB_HOST set we use that PostgreSQL server. Without them,
// local development uses PGlite: real PostgreSQL embedded in the Node process,
// saved on disk, so nothing extra has to be installed.
const DEFAULT_DATA_DIR = fileURLToPath(new URL('../.data/postgres', import.meta.url));

let database = null;
// The connection of the transaction that the current request is in, if any.
const openTransaction = new AsyncLocalStorage();

async function connectToPostgres({ url, host, port, name, user, password, ssl }) {
  const { default: pg } = await import('pg');
  const pool = new pg.Pool({
    ...(url ? { connectionString: url } : { host, port, database: name, user, password }),
    ...(ssl ? { ssl: true } : {}),
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    // A query that hangs must not hold its connection forever.
    statement_timeout: 20_000
  });
  // An idle connection dropping must not crash the process; the pool reconnects.
  pool.on('error', (error) => logger.error({ err: error }, 'A database connection dropped'));

  return {
    label: 'PostgreSQL server',
    query: (sql, params) => pool.query(sql, params),
    close: () => pool.end(),
    async transaction(work) {
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        const result = await work({ query: (sql, params) => connection.query(sql, params), run: (sql) => connection.query(sql) });
        await connection.query('COMMIT');
        return result;
      } catch (error) {
        await connection.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        connection.release();
      }
    }
  };
}

async function openEmbeddedPostgres(directory) {
  const { PGlite } = await import('@electric-sql/pglite');
  if (!directory.startsWith('memory://')) mkdirSync(directory, { recursive: true });
  const embedded = await PGlite.create(directory);
  return {
    label: `embedded PostgreSQL (${directory})`,
    query: (sql, params) => embedded.query(sql, params),
    close: () => embedded.close(),
    transaction: (work) =>
      embedded.transaction((connection) =>
        work({ query: (sql, params) => connection.query(sql, params), run: (sql) => connection.exec(sql) })
      )
  };
}

export async function initializeDatabase() {
  const { url, host, embeddedDir } = config.database;
  database = url || host ? await connectToPostgres(config.database) : await openEmbeddedPostgres(embeddedDir || DEFAULT_DATA_DIR);
  await database.transaction(migrate);
  logger.info({ database: database.label }, 'Database ready');
}

export async function closeDatabase() {
  await database?.close();
  database = null;
}

// Inside transaction(), every query automatically uses that transaction.
export async function query(sql, params) {
  if (!database) throw new Error('Database is not initialized');
  const stopTimer = queryDuration.startTimer();
  try {
    return await (openTransaction.getStore() || database).query(sql, params);
  } finally {
    stopTimer();
  }
}

// Runs the work completely or not at all. Called inside another transaction, it
// becomes part of that one.
export function transaction(work) {
  if (openTransaction.getStore()) return work();
  return database.transaction((connection) => openTransaction.run(connection, work));
}

export default { query, transaction };
