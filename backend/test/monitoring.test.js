import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

// Runs the real server against a throwaway in-memory PostgreSQL.
const BACKEND_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5099;
const BASE = `http://localhost:${PORT}`;
const READING = { ageSeconds: 0, cpu: 20, ram: 50, disk: 40 };
let backend;

async function call(method, url, { token, body } = {}) {
  const response = await fetch(`${BASE}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  return { status: response.status, data: await response.json() };
}

async function signUp(name) {
  const { data } = await call('POST', '/auth/signup', {
    body: { name, email: `${name}@example.test`, password: 'test-password-1' }
  });
  return data.token;
}

async function addServer(token, name = 'web-1') {
  const { status, data } = await call('POST', '/api/servers', { token, body: { name } });
  assert.equal(status, 201);
  return { id: data.server.id, apiKey: data.apiKey };
}

const ingest = (apiKey, readings) => call('POST', '/ingest/telemetry', {
  token: apiKey,
  body: { host: { hostname: 'test-host', os: 'TestOS' }, readings }
});

before(async () => {
  backend = spawn(process.execPath, ['server.js'], {
    cwd: BACKEND_DIR,
    env: {
      ...process.env,
      PORT: String(PORT),
      NODE_ENV: 'test',
      DATABASE_URL: '',
      DB_HOST: '',
      PGLITE_DIR: 'memory://',
      DEMO_LOGIN: 'true',
      OFFLINE_AFTER_SECONDS: '2'
    },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise((resolve, reject) => {
    backend.stdout.on('data', (chunk) => String(chunk).includes('API running') && resolve());
    backend.on('exit', () => reject(new Error('Backend stopped during startup')));
  });
});

after(() => backend.kill());

test('a new account has no servers, only real ones appear', async () => {
  const token = await signUp('empty');
  const { data } = await call('GET', '/api/dashboard', { token });
  assert.deepEqual(data.servers, []);
  assert.equal(data.summary.averageHealth, null);
});

test('readings are stored in time order and scored', async () => {
  const token = await signUp('reporter');
  const { id, apiKey } = await addServer(token);
  assert.equal((await call('GET', `/api/servers/${id}`, { token })).data.status, 'Pending');

  const sent = await ingest(apiKey, [
    { ...READING, ageSeconds: 0, disk: 95, latency: 12.5, processes: 210 },
    { ...READING, ageSeconds: 20, disk: 41 }
  ]);
  assert.equal(sent.status, 202);

  const { data } = await call('GET', `/api/servers/${id}`, { token });
  assert.deepEqual(data.history.map((reading) => reading.disk), [41, 95]);
  assert.equal(data.hostname, 'test-host');
  assert.equal(data.processes, 210);
  assert.equal(data.temperature, null);
  assert.equal(data.status, 'Critical');
  assert.equal(data.cause, 'Disk is at 95%');
  assert.equal('api_key_hash' in data, false);

  const alerts = (await call('GET', '/api/alerts', { token })).data;
  assert.equal(alerts.length, 1);
});

test('one CPU spike does not raise an alert', async () => {
  const token = await signUp('spiky');
  const { id, apiKey } = await addServer(token);
  await ingest(apiKey, [40, 30, 20, 10, 0].map((ageSeconds) => ({ ...READING, ageSeconds, cpu: ageSeconds ? 10 : 100 })));
  const { data } = await call('GET', `/api/servers/${id}`, { token });
  assert.equal(data.cpu, 100);
  assert.equal(data.status, 'Healthy');
});

test('a silent server goes offline without a score', async () => {
  const token = await signUp('silent');
  const { id, apiKey } = await addServer(token);
  await ingest(apiKey, [READING]);
  assert.equal((await call('GET', `/api/servers/${id}`, { token })).data.status, 'Healthy');
  await new Promise((resolve) => setTimeout(resolve, 3200));
  const { data } = await call('GET', `/api/servers/${id}`, { token });
  assert.equal(data.status, 'Offline');
  assert.equal(data.risk, null);
});

test('ingestion rejects bad keys, bad data and floods', async () => {
  const token = await signUp('strict');
  const { apiKey } = await addServer(token);
  assert.equal((await ingest('sentinel_wrong', [READING])).status, 401);
  // A signed-in user's token is not a server key.
  assert.equal((await ingest(token, [READING])).status, 401);
  assert.equal((await ingest(apiKey, [READING])).status, 202);
  assert.equal((await ingest(apiKey, [READING])).status, 429);

  for (const bad of [{ cpu: 101 }, { cpu: '20' }, { ram: null }, { processes: 1.5 }, { ageSeconds: -5 }]) {
    await new Promise((resolve) => setTimeout(resolve, 1050));
    assert.equal((await ingest(apiKey, [{ ...READING, ...bad }])).status, 400, JSON.stringify(bad));
  }
});

test('users cannot see or change each other\'s servers', async () => {
  const [owner, stranger] = [await signUp('owner'), await signUp('stranger')];
  const { id, apiKey } = await addServer(owner);

  assert.deepEqual((await call('GET', '/api/servers', { token: stranger })).data, []);
  assert.equal((await call('GET', `/api/servers/${id}`, { token: stranger })).status, 404);
  assert.equal((await call('POST', `/api/servers/${id}/rotate-key`, { token: stranger })).status, 404);
  assert.equal((await call('DELETE', `/api/servers/${id}`, { token: stranger })).status, 404);
  assert.equal((await call('GET', '/api/servers')).status, 401);
  assert.equal((await ingest(apiKey, [READING])).status, 202);
});

test('replacing a key or deleting a server cuts off the old key', async () => {
  const token = await signUp('rotator');
  const { id, apiKey } = await addServer(token);
  const rotated = (await call('POST', `/api/servers/${id}/rotate-key`, { token })).data.apiKey;
  assert.equal((await ingest(apiKey, [READING])).status, 401);
  assert.equal((await ingest(rotated, [READING])).status, 202);

  assert.equal((await call('DELETE', `/api/servers/${id}`, { token })).status, 200);
  assert.equal((await ingest(rotated, [READING])).status, 401);
  assert.equal((await call('GET', '/api/servers/not-an-id', { token })).status, 404);
});

test('a demo visitor can look but not change anything', async () => {
  const { status, data } = await call('POST', '/auth/demo');
  assert.equal(status, 200);
  const { token } = data;
  const owner = await signUp('demo-neighbour');
  const { id } = await addServer(owner);

  assert.deepEqual((await call('GET', '/api/dashboard', { token })).data.servers, []);
  assert.equal((await call('POST', '/api/predict', { token, body: { cpu: 95, ram: 50, disk: 40 } })).status, 200);
  for (const [method, url] of [['POST', '/api/servers'], ['POST', `/api/servers/${id}/rotate-key`], ['DELETE', `/api/servers/${id}`]]) {
    assert.equal((await call(method, url, { token, body: { name: 'web-1' } })).status, 403);
  }
  const takeover = { name: 'Taker', email: 'demo@sentinel.local', password: 'test-password-1' };
  assert.equal((await call('POST', '/auth/signup', { body: takeover })).status, 409);
  assert.equal((await call('POST', '/auth/login', { body: takeover })).status, 401);
});
