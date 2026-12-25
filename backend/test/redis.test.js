// Needs a Redis server that may be emptied: TEST_REDIS_URL=redis://localhost:6379
import assert from 'node:assert/strict';
import { connect, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { behavesLikeACache, pause, READING, startBackend, until } from './helpers.js';

const REDIS_URL = process.env.TEST_REDIS_URL;

// Stands between the app and Redis, so that the connection can be cut or frozen.
function createCable() {
  const { hostname, port } = new URL(REDIS_URL);
  const sockets = new Set();
  let isCut = false;
  const server = createServer((app) => {
    if (isCut) return void app.destroy();
    const redis = connect(Number(port), hostname);
    for (const end of [app, redis]) sockets.add(end.on('error', () => {}));
    app.pipe(redis).pipe(app);
    return undefined;
  });
  return {
    server,
    cut: () => {
      isCut = true;
      sockets.forEach((socket) => socket.destroy());
    },
    freeze: () => sockets.forEach((socket) => socket.unpipe().pause()),
    repair: () => {
      isCut = false;
    }
  };
}

if (!REDIS_URL) {
  test('Redis', { skip: 'TEST_REDIS_URL is not set' });
} else {
  const cable = createCable();
  let backend;
  let store;
  let cacheState;

  before(async () => {
    await new Promise((resolve) => cable.server.listen(0, resolve));
    backend = await startBackend({ REDIS_URL: `redis://localhost:${cable.server.address().port}` });
    const { createRedisStore } = await import('../services/cache.js');
    store = createRedisStore(REDIS_URL);
    cacheState = async () => (await backend.call('GET', '/health/ready')).data.cache;
    await until(async () => store.isReady() && (await cacheState()) === 'ok');
  });
  after(async () => {
    await store.close();
    await backend.stop();
    cable.cut();
    cable.server.close();
  });

  test('Redis behaves like the built-in memory', () => behavesLikeACache(store));

  test('a dashboard opened on one backend shows what another one received', async () => {
    const session = await backend.signUp('live');
    const { apiKey } = await backend.addServer(session);
    const dashboard = backend.watch(session);
    await until(() => dashboard.updates.length);
    await backend.sendReadings(apiKey, [{ ...READING, cpu: 61 }]);
    await until(() => dashboard.updates.at(-1).servers[0]?.cpu === 61);

    const { user } = (await backend.call('GET', '/auth/me', { session })).data;
    const count = dashboard.updates.length;
    // What another backend sends after it has received a reading.
    assert.equal(await store.publish('dashboard-changes', String(user.id)), 1);
    await until(() => dashboard.updates.length > count);
    dashboard.close();
  });

  test('the app works while Redis is away, and trusts nothing old afterwards', async () => {
    const session = await backend.signUp('outage');
    const { id, apiKey } = await backend.addServer(session);
    const look = async () => (await backend.call('GET', '/api/dashboard', { session })).data.servers;
    assert.equal((await backend.sendReadings(apiKey, [{ ...READING, cpu: 71 }])).status, 202);
    assert.equal((await look())[0].cpu, 71);
    assert.ok((await store.get(`user:${(await backend.call('GET', '/auth/me', { session })).data.user.id}`)).includes('outage'));

    cable.cut();
    await until(async () => (await cacheState()) === 'unavailable');
    assert.equal((await look())[0].cpu, 71);
    const { apiKey: newKey } = (await backend.call('POST', `/api/servers/${id}/rotate-key`, { session })).data;
    assert.equal((await backend.sendReadings(newKey, [{ ...READING, cpu: 72 }])).status, 202);
    assert.equal((await backend.sendReadings(newKey, [READING])).status, 429, 'limits are still counted');
    assert.equal((await look())[0].cpu, 72);

    cable.repair();
    await until(async () => (await cacheState()) === 'ok');
    await pause(2100);
    // Redis itself still remembers the old key and does not know the last reading.
    assert.equal((await backend.sendReadings(apiKey, [READING])).status, 401);
    assert.equal((await look())[0].cpu, 72);
  });

  test('a Redis that does not answer delays the app only once', async () => {
    const session = await backend.signUp('frozen');
    cable.freeze();
    const measure = async () => {
      const start = Date.now();
      assert.equal((await backend.call('GET', '/api/dashboard', { session })).status, 200);
      return Date.now() - start;
    };
    const [first, second] = [await measure(), await measure()];
    assert.ok(first >= 450 && first < 1500, `The first answer took ${first} ms`);
    assert.ok(second < 200, `The second answer took ${second} ms`);
  });
}
