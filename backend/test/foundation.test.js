import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { APP_URL, READING, startBackend } from './helpers.js';

const backend = await startBackend();
const { call, signUp, addServer, sendReadings } = backend;
const { readConfig } = await import('../config/env.js');
const { query, transaction } = await import('../config/db.js');
const { migrate } = await import('../config/migrate.js');

after(() => backend.stop());

test('production refuses to start with a missing or weak secret', () => {
  const production = { NODE_ENV: 'production', DB_HOST: 'db', JWT_SECRET: 'a'.repeat(64) };
  assert.equal(readConfig(production).isProduction, true);
  assert.throws(() => readConfig({ ...production, JWT_SECRET: '' }), /JWT_SECRET must be a random value/);
  assert.throws(() => readConfig({ ...production, JWT_SECRET: 'short' }), /JWT_SECRET must be a random value/);
  assert.throws(() => readConfig({ ...production, DB_HOST: '' }), /DATABASE_URL or DB_HOST/);
  assert.throws(() => readConfig({ ...production, PORT: 'abc' }), /PORT/);
});

test('each database change runs once, and running them again changes nothing', async () => {
  const names = async () => (await query('SELECT name FROM schema_migrations ORDER BY name')).rows.map(({ name }) => name);
  const before = await names();
  assert.ok(before.includes('001_initial.sql'));
  const ran = [];
  await transaction(() => migrate({ query, run: async (sql) => ran.push(sql) }));
  assert.equal(ran.length, 1);
  assert.match(ran[0], /^CREATE TABLE IF NOT EXISTS schema_migrations/);
  assert.deepEqual(await names(), before);
});

test('a transaction that fails leaves nothing behind', async () => {
  const count = async () => Number((await query("SELECT count(*) FROM users WHERE email = 'half@example.test'")).rows[0].count);
  await assert.rejects(
    transaction(async () => {
      await query("INSERT INTO users (name, email) VALUES ('Half', 'half@example.test')");
      assert.equal(await count(), 1);
      throw new Error('stop halfway');
    }),
    /stop halfway/
  );
  assert.equal(await count(), 0);
});

test('every answer has a request ID, and a given one is kept', async () => {
  assert.match((await call('GET', '/health')).headers.get('x-request-id'), /^[\w-]{36}$/);
  assert.equal((await call('GET', '/health', { headers: { 'X-Request-Id': 'from-nginx-123' } })).headers.get('x-request-id'), 'from-nginx-123');
  const strange = await call('GET', '/health', { headers: { 'X-Request-Id': 'a b<script>' } });
  assert.match(strange.headers.get('x-request-id'), /^[\w-]{36}$/);
});

test('mistakes are explained, and unexpected errors reveal no details', async () => {
  const broken = await call('POST', '/auth/login', { body: '{"email":' });
  assert.equal(broken.status, 400);
  assert.equal(broken.data.message, 'The request is not valid JSON.');
  assert.equal((await call('GET', '/nowhere')).status, 404);

  const session = await signUp('unlucky');
  await query('ALTER TABLE servers RENAME TO servers_away');
  const failed = await call('GET', '/api/servers', { session });
  await query('ALTER TABLE servers_away RENAME TO servers');
  assert.equal(failed.status, 500);
  assert.equal(failed.data.message, 'Something went wrong on our side. Please try again.');
  assert.equal(failed.data.requestId, failed.headers.get('x-request-id'));
  assert.doesNotMatch(JSON.stringify(failed.data), /relation|servers/);
});

test('other websites cannot act in a user\'s name', async () => {
  const session = await signUp('visitor');
  const add = (origin) => call('POST', '/api/servers', { session, body: { name: 'web' }, headers: { Origin: origin } });
  assert.equal((await add('https://evil.example')).status, 403);
  assert.equal((await add('null')).status, 403);
  assert.equal((await add(APP_URL)).status, 201);
  assert.equal((await add(backend.url)).status, 201);
});

test('the health checks and the metrics answer', async () => {
  assert.deepEqual((await call('GET', '/health')).data, { success: true, version: 'development' });
  assert.deepEqual((await call('GET', '/health/ready')).data, { success: true, database: 'ok', cache: 'ok', lastBackup: null });
  const session = await signUp('measured');
  const { apiKey } = await addServer(session);
  assert.equal((await sendReadings(apiKey, [READING])).status, 202);
  assert.equal((await call('GET', `/api/servers/${randomUUID()}`, { session })).status, 404);
  const { data } = await call('GET', '/metrics');
  assert.match(data, /readings_received_total [1-9]/);
  assert.match(data, /http_request_duration_seconds_count\{method="POST",route="\/ingest\/telemetry",status="202"\} 1/);
  // Under the pattern of the address, also after an error.
  assert.match(data, /http_request_duration_seconds_count\{method="GET",route="\/api\/servers\/:id",status="404"\} 1/);
  assert.match(data, /database_query_duration_seconds_count [1-9]/);
  // The charts in monitoring/ ask for metrics that exist.
  const charts = await readFile(new URL('../../monitoring/grafana/sentinel.json', import.meta.url), 'utf8');
  const wanted = JSON.parse(charts).panels.flatMap(({ targets }) => targets.flatMap(({ expr }) => expr.match(/\b[a-z0-9]+(_[a-z0-9]+)+(?=[{[)]|$)/g)));
  const missing = [...new Set(wanted)].filter((name) => !data.includes(`\n${name}`));
  assert.deepEqual(missing, []);
});
