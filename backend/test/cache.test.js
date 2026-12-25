import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { behavesLikeACache, PASSWORD, pause, READING, startBackend } from './helpers.js';

const backend = await startBackend({ API_REQUESTS_PER_MINUTE: '20' });
const { cached, createMemoryStore, forget } = await import('../services/cache.js');
const { default: db } = await import('../config/db.js');
after(() => backend.stop());

test('the built-in memory behaves like a cache', async () => {
  const store = createMemoryStore();
  await behavesLikeACache(store);
  await store.close();
});

test('many requests for the same missing value load it only once', async () => {
  let loads = 0;
  const load = async () => {
    loads += 1;
    await pause(20);
    return { answer: 42 };
  };
  const answers = await Promise.all(Array.from({ length: 50 }, () => cached('slow', 60_000, load)));
  assert.equal(loads, 1);
  assert.ok(answers.every(({ answer }) => answer === 42));
  await forget('slow');
  await cached('slow', 60_000, load);
  assert.equal(loads, 2);
});

async function countQueries(work) {
  const { query } = db;
  let count = 0;
  db.query = (...args) => {
    count += 1;
    return query(...args);
  };
  try {
    await work();
  } finally {
    db.query = query;
  }
  return count;
}

test('a dashboard is opened again without asking the database', async () => {
  const session = await backend.signUp('cached');
  const { apiKey } = await backend.addServer(session);
  await backend.sendReadings(apiKey, [{ ...READING, cpu: 33 }]);
  const open = async () => {
    const parts = ['/auth/me', '/api/servers', '/api/activity', '/api/alerts'];
    const answers = await Promise.all(parts.map((path) => backend.call('GET', path, { session })));
    assert.ok(answers.every(({ status }) => status === 200));
    return answers[1].data[0].cpu;
  };
  assert.equal(await open(), 33);
  assert.equal(await countQueries(open), 0);

  await pause(1050);
  await backend.sendReadings(apiKey, [{ ...READING, cpu: 44 }]);
  assert.equal(await open(), 44);
});

test('guessing API keys is slowed down, but a real server gets through', async () => {
  const { apiKey } = await backend.addServer(await backend.signUp('guessed'));
  const statuses = [];
  for (let guess = 0; guess < 32; guess += 1) statuses.push((await backend.sendReadings(`sentinel_${guess}`, [READING])).status);
  assert.deepEqual([statuses[0], statuses.at(-1)], [401, 429]);
  assert.equal((await backend.sendReadings(apiKey, [READING])).status, 202);
});

test('each user has a limit of their own', async () => {
  const [busy, calm] = [await backend.signUp('busy'), await backend.signUp('calm')];
  const answers = await Promise.all(Array.from({ length: 21 }, () => backend.call('GET', '/api/servers', { session: busy })));
  assert.equal(answers.filter(({ status }) => status === 429).length, 1);
  const refused = await backend.call('GET', '/api/servers', { session: busy });
  assert.ok(Number(refused.headers.get('retry-after')) > 50);
  assert.equal((await backend.call('GET', '/api/servers', { session: calm })).status, 200);
  assert.equal((await backend.call('POST', '/auth/login', { body: { email: 'busy@example.test', password: PASSWORD } })).status, 200);
});
