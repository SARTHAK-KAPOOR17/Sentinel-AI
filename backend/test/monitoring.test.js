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
  assert.deepEqual((await call('GET', '/api/servers', { session })).data, []);
  assert.deepEqual((await call('GET', '/api/activity', { session })).data.servers, {});
});

test('the newest reading counts, in whatever order they arrive, and is scored', async () => {
  const session = await signUp('reporter');
  const { id, apiKey } = await addServer(session);
  assert.equal((await call('GET', `/api/servers/${id}`, { session })).data.status, 'Pending');

  const sent = await ingest(apiKey, [
    { ...READING, ageSeconds: 0, disk: 95, latency: 12.5, processes: 210 },
    { ...READING, ageSeconds: 20, disk: 41 }
  ]);
  assert.equal(sent.status, 202);

  const { data } = await call('GET', `/api/servers/${id}`, { session });
  assert.equal(data.disk, 95);
  assert.equal(data.hostname, 'test-host');
  assert.equal(data.processes, 210);
  assert.equal(data.temperature, null);
  assert.equal(data.status, 'Critical');
  assert.equal(data.cause, 'Disk is at 95%');
  assert.equal('api_key_hash' in data, false);
  assert.deepEqual((await call('GET', '/api/servers', { session })).data, [data]);
});

test('one CPU spike does not raise an alert', async () => {
  const session = await signUp('spiky');
  const { id, apiKey } = await addServer(session);
  await ingest(apiKey, [40, 30, 20, 10, 0].map((ageSeconds) => ({ ...READING, ageSeconds, cpu: ageSeconds ? 10 : 100 })));
  const { data } = await call('GET', `/api/servers/${id}`, { session });
  assert.equal(data.cpu, 100);
  assert.equal(data.status, 'Healthy');
});

test('the what-if test adds load to the present readings, and uses the limits of the server', async () => {
  const session = await signUp('curious');
  const { id, apiKey } = await addServer(session);
  const whatIf = (query) => call('GET', `/api/servers/${id}/what-if${query}`, { session });
  assert.equal((await whatIf('')).status, 409);

  await ingest(apiKey, [{ ...READING, cpu: 40, ram: 50, disk: 30 }]);
  const { data: server } = await call('GET', `/api/servers/${id}`, { session });
  assert.equal((await whatIf('')).data.risk, server.risk);
  const { data: busy } = await whatIf('?cpu=50');
  assert.deepEqual([busy.status, busy.risk, busy.cause], ['Critical', 85, 'CPU is at 90%']);
  // Nothing uses more than everything.
  assert.equal((await whatIf('?cpu=10&ram=100')).data.cause, 'Memory is at 100%');

  await call('PATCH', `/api/servers/${id}`, { session, body: { cpuLimit: 60 } });
  assert.equal((await whatIf('?cpu=20')).data.status, 'Critical');
  for (const query of ['?cpu=-1', '?ram=101', '?cpu=lots']) assert.equal((await whatIf(query)).status, 400, query);
  const stranger = await signUp('what-if-stranger');
  assert.equal((await call('GET', `/api/servers/${id}/what-if`, { session: stranger })).status, 404);
  // Nothing of it is stored.
  assert.equal((await call('GET', `/api/servers/${id}`, { session })).data.cpu, 40);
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

  assert.deepEqual((await call('GET', '/api/servers', { session })).data, []);
  const server = `/api/servers/${id}`;
  for (const [method, url] of [['POST', '/api/servers'], ['POST', `${server}/rotate-key`], ['PATCH', server], ['DELETE', server], ['DELETE', '/api/account']]) {
    assert.equal((await call(method, url, { session, body: { name: 'web-1' } })).status, 403);
  }
  const takeover = { name: 'Taker', email: 'demo@sentinel.local', password: PASSWORD };
  assert.equal((await call('POST', '/auth/signup', { body: takeover })).status, 409);
  assert.equal((await call('POST', '/auth/login', { body: takeover })).status, 401);
});

test('visitors see the demo servers before they sign in, and only those', async () => {
  const { addDemoServer } = await import('../services/demoService.js');
  const apiKey = await addDemoServer({ name: 'cloud' });
  await ingest(apiKey, [{ ...READING, cpu: 12 }]);
  const { status, data } = await call('GET', '/api/demo');
  assert.equal(status, 200);
  assert.deepEqual(data.servers.map(({ name, cpu }) => [name, cpu]), [['cloud', 12]]);
  assert.equal(data.activity.servers[data.servers[0].id].cpu.at(-1), 12);
});
