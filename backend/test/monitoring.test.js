import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PASSWORD, READING, pause, sessionOf, startBackend } from './helpers.js';

let backend;
let call;
let signUp;
let addServer;
let ingest;

before(async () => {
  backend = await startBackend({ DEMO_LOGIN: 'true', OFFLINE_AFTER_SECONDS: '2' });
  ({ call, signUp, addServer, sendReadings: ingest } = backend);
  const { getDemoUser } = await import('../services/demoService.js');
  await getDemoUser();
});
after(() => backend.stop());

test('a new account has no servers, only real ones appear', async () => {
  const session = await signUp('empty');
  const { data } = await call('GET', '/api/dashboard', { session });
  assert.deepEqual(data.servers, []);
  assert.equal(data.summary.averageHealth, null);
});

test('readings are stored in time order and scored', async () => {
  const session = await signUp('reporter');
  const { id, apiKey } = await addServer(session);
  assert.equal((await call('GET', `/api/servers/${id}`, { session })).data.status, 'Pending');

  const sent = await ingest(apiKey, [
    { ...READING, ageSeconds: 0, disk: 95, latency: 12.5, processes: 210 },
    { ...READING, ageSeconds: 20, disk: 41 }
  ]);
  assert.equal(sent.status, 202);

  const { data } = await call('GET', `/api/servers/${id}`, { session });
  assert.deepEqual(data.history.map((reading) => reading.disk), [41, 95]);
  assert.equal(data.hostname, 'test-host');
  assert.equal(data.processes, 210);
  assert.equal(data.temperature, null);
  assert.equal(data.status, 'Critical');
  assert.equal(data.cause, 'Disk is at 95%');
  assert.equal('api_key_hash' in data, false);

  const { alerts } = (await call('GET', '/api/dashboard', { session })).data;
  assert.equal(alerts.length, 1);
});

test('one CPU spike does not raise an alert', async () => {
  const session = await signUp('spiky');
  const { id, apiKey } = await addServer(session);
  await ingest(apiKey, [40, 30, 20, 10, 0].map((ageSeconds) => ({ ...READING, ageSeconds, cpu: ageSeconds ? 10 : 100 })));
  const { data } = await call('GET', `/api/servers/${id}`, { session });
  assert.equal(data.cpu, 100);
  assert.equal(data.status, 'Healthy');
});

test('a silent server goes offline without a score', async () => {
  const session = await signUp('silent');
  const { id, apiKey } = await addServer(session);
  await ingest(apiKey, [READING]);
  assert.equal((await call('GET', `/api/servers/${id}`, { session })).data.status, 'Healthy');
  await pause(3200);
  const { data } = await call('GET', `/api/servers/${id}`, { session });
  assert.equal(data.status, 'Offline');
  assert.equal(data.risk, null);
});

test('ingestion rejects bad keys, bad data and floods', async () => {
  const session = await signUp('strict');
  const { apiKey } = await addServer(session);
  assert.equal((await ingest('sentinel_wrong', [READING])).status, 401);
  // A signed-in user's session is not a server key.
  assert.equal((await ingest(session.split('=')[1], [READING])).status, 401);
  assert.equal((await ingest(apiKey, [READING])).status, 202);
  assert.equal((await ingest(apiKey, [READING])).status, 429);

  for (const bad of [{ cpu: 101 }, { cpu: '20' }, { ram: null }, { processes: 1.5 }, { ageSeconds: -5 }]) {
    const { apiKey: freshKey } = await addServer(session);
    assert.equal((await ingest(freshKey, [{ ...READING, ...bad }])).status, 400, JSON.stringify(bad));
  }
});

test('users cannot see or change each other\'s servers', async () => {
  const [owner, stranger] = [await signUp('owner'), await signUp('stranger')];
  const { id, apiKey } = await addServer(owner);

  assert.deepEqual((await call('GET', '/api/servers', { session: stranger })).data, []);
  assert.equal((await call('GET', `/api/servers/${id}`, { session: stranger })).status, 404);
  assert.equal((await call('POST', `/api/servers/${id}/rotate-key`, { session: stranger })).status, 404);
  assert.equal((await call('DELETE', `/api/servers/${id}`, { session: stranger })).status, 404);
  assert.equal((await call('GET', '/api/servers')).status, 401);
  assert.equal((await ingest(apiKey, [READING])).status, 202);
});

test('replacing a key or deleting a server cuts off the old key', async () => {
  const session = await signUp('rotator');
  const { id, apiKey } = await addServer(session);
  const rotated = (await call('POST', `/api/servers/${id}/rotate-key`, { session })).data.apiKey;
  assert.equal((await ingest(apiKey, [READING])).status, 401);
  assert.equal((await ingest(rotated, [READING])).status, 202);

  assert.equal((await call('DELETE', `/api/servers/${id}`, { session })).status, 200);
  assert.equal((await ingest(rotated, [READING])).status, 401);
  assert.equal((await call('GET', '/api/servers/not-an-id', { session })).status, 404);
});

test('a demo visitor can look but not change anything', async () => {
  const demo = await call('POST', '/auth/demo');
  assert.equal(demo.status, 200);
  const session = sessionOf(demo);
  const owner = await signUp('demo-neighbour');
  const { id } = await addServer(owner);

  assert.deepEqual((await call('GET', '/api/dashboard', { session })).data.servers, []);
  assert.equal((await call('POST', '/api/predict', { session, body: { cpu: 95, ram: 50, disk: 40 } })).status, 200);
  for (const [method, url] of [['POST', '/api/servers'], ['POST', `/api/servers/${id}/rotate-key`], ['DELETE', `/api/servers/${id}`]]) {
    assert.equal((await call(method, url, { session, body: { name: 'web-1' } })).status, 403);
  }
  const takeover = { name: 'Taker', email: 'demo@sentinel.local', password: PASSWORD };
  assert.equal((await call('POST', '/auth/signup', { body: takeover })).status, 409);
  assert.equal((await call('POST', '/auth/login', { body: takeover })).status, 401);
});
