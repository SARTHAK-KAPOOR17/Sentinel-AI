import assert from 'node:assert/strict';
import { createServer, connect } from 'node:net';
import { after, test } from 'node:test';
import { PASSWORD, READING, pause, startBackend } from './helpers.js';

// Set in the automatic tests on GitHub. Without it, the Redis tests are skipped.
const REDIS_URL = process.env.TEST_REDIS_URL;
const skip = REDIS_URL ? false : 'TEST_REDIS_URL is not set';

const backend = await startBackend({ API_REQUESTS_PER_MINUTE: '20' });
const { createMemoryStore, createRedisStore, cached, forget } = await import('../services/cache.js');
const { query } = await import('../config/db.js');
after(() => backend.stop());

async function until(condition) {
  for (let tries = 0; tries < 100; tries += 1) {
    if (await condition()) return;
    await pause(50);
  }
  assert.fail('Waited 5 seconds in vain');
}

async function behavesLikeACache(store) {
  await store.set('greeting', 'hello', 60);
  assert.equal(await store.get('greeting'), 'hello');
  await store.delete(['greeting', 'never-set']);
  assert.equal(await store.get('greeting'), null);
  await store.set('short', 'gone soon', 1);
  await pause(1100);
  assert.equal(await store.get('short'), null);

  assert.deepEqual([await store.increment('count', 60), await store.increment('count', 60)], [1, 2]);
  assert.deepEqual([await store.claim('turn', 200), await store.claim('turn', 200)], [true, false]);
  await pause(250);
  assert.equal(await store.claim('turn', 200), true);

  const keep = { length: 3, seconds: 60 };
  await store.appendToList('list', ['x'], keep);
  assert.deepEqual(await store.readLists(['list']), [[]], 'a missing list is not started halfway');
  await store.writeList('list', ['a', 'b'], keep);
  await store.appendToList('list', ['c', 'd'], keep);
  assert.deepEqual(await store.readLists(['list', 'other']), [['b', 'c', 'd'], []]);

  const received = [];
  await store.subscribe('news', (message) => received.push(message));
  assert.equal(await store.publish('news', 'changed'), 1);
  await until(() => received.length);
  assert.deepEqual(received, ['changed']);
}

test('the built-in memory behaves like a cache', async () => {
  const store = createMemoryStore();
  await behavesLikeACache(store);
  await store.close();
});

test('Redis behaves the same', { skip }, async () => {
  const store = await createRedisStore(REDIS_URL);
  await until(store.isReady);
  await behavesLikeACache(store);
  await store.close();
});

test('after an outage, Redis starts empty because changes may have been missed', { skip }, async () => {
  // Stands between the app and Redis, so that the connection can be cut.
  const { hostname, port } = new URL(REDIS_URL);
  const sockets = new Set();
  let isCut = false;
  const cable = createServer((socket) => {
    if (isCut) return void socket.destroy();
    const redis = connect(Number(port), hostname);
    [socket, redis].forEach((end) => sockets.add(end.on('error', () => {})));
    socket.pipe(redis).pipe(socket);
  });
  await new Promise((resolve) => cable.listen(0, resolve));
  const store = await createRedisStore(`redis://localhost:${cable.address().port}`);
  await until(store.isReady);
  await store.set('api-key', 'still valid', 60);

  isCut = true;
  sockets.forEach((socket) => socket.destroy());
  await until(() => !store.isReady());
  await assert.rejects(store.get('api-key'));
  isCut = false;
  await until(store.isReady);
  await until(async () => (await store.get('api-key')) === null);
  await store.close();
  cable.close();
});

test('many requests for the same missing value load it only once', async () => {
  let loads = 0;
  const load = async () => {
    loads += 1;
    await pause(20);
    return { answer: 42 };
  };
  const answers = await Promise.all(Array.from({ length: 50 }, () => cached('slow', 60, load)));
  assert.equal(loads, 1);
  assert.ok(answers.every(({ answer }) => answer === 42));
  await forget('slow');
  await cached('slow', 60, load);
  assert.equal(loads, 2);
});

test('an open dashboard is served without reading the database', async () => {
  const token = await backend.signUp('cached');
  const { id, apiKey } = await backend.addServer(token);
  await backend.sendReadings(apiKey, [{ ...READING, cpu: 33 }]);
  const look = async () => (await backend.call('GET', '/api/dashboard', { token })).data.servers[0];
  assert.equal((await look()).cpu, 33);

  // Changed behind the app's back, so only a read from the database would show it.
  await query("UPDATE servers SET name = 'renamed' WHERE id = $1", [id]);
  await query('UPDATE telemetry SET cpu = 99 WHERE server_id = $1', [id]);
  assert.deepEqual([(await look()).name, (await look()).cpu], ['web-1', 33]);

  await pause(1050);
  await backend.sendReadings(apiKey, [{ ...READING, cpu: 44 }]);
  const { history } = await look();
  assert.deepEqual(history.map(({ cpu }) => cpu), [33, 44]);
});

test('guessing API keys is slowed down, but a real server gets through', async () => {
  const { apiKey } = await backend.addServer(await backend.signUp('guessed'));
  const statuses = [];
  for (let guess = 0; guess < 35; guess += 1) statuses.push((await backend.sendReadings(`sentinel_${guess}`, [READING])).status);
  assert.deepEqual([statuses[0], statuses.at(-1)], [401, 429]);
  assert.equal((await backend.sendReadings(apiKey, [READING])).status, 202);
});

test('each user has a limit of their own', async () => {
  const [busy, calm] = [await backend.signUp('busy'), await backend.signUp('calm')];
  const answers = await Promise.all(Array.from({ length: 21 }, () => backend.call('GET', '/api/me', { token: busy })));
  assert.equal(answers.filter(({ status }) => status === 429).length, 1);
  const refused = await backend.call('GET', '/api/me', { token: busy });
  assert.equal(refused.headers.get('retry-after'), '60');
  assert.equal((await backend.call('GET', '/api/me', { token: calm })).status, 200);
  assert.equal((await backend.call('POST', '/auth/login', { body: { email: 'busy@example.test', password: PASSWORD } })).status, 200);
});
