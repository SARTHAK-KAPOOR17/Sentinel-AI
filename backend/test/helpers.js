// Starts the real app on a free port, with a temporary PostgreSQL in memory.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

export const APP_URL = 'http://dashboard.test';
export const PASSWORD = 'test-password-1';
export const READING = { ageSeconds: 0, cpu: 20, ram: 50, disk: 40 };
export const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function until(condition) {
  for (let tries = 0; tries < 200; tries += 1) {
    if (await condition()) return;
    await pause(25);
  }
  assert.fail('Waited 5 seconds in vain');
}

// Redis and its replacement in memory must do exactly the same.
export async function behavesLikeACache(store) {
  await store.set('greeting', 'hello', 60_000);
  assert.equal(await store.get('greeting'), 'hello');
  await store.delete(['greeting', 'never-set']);
  assert.equal(await store.get('greeting'), null);

  const first = await store.increment('count', 60_000);
  assert.equal(first.count, 1);
  assert.ok(first.remaining > 59_000 && first.remaining <= 60_000);
  assert.equal((await store.increment('count', 60_000)).count, 2);
  await store.decrement('count');
  assert.equal((await store.increment('count', 60_000)).count, 2);

  await store.set('short', 'gone soon', 150);
  await store.increment('brief', 150);
  await pause(200);
  assert.equal(await store.get('short'), null);
  assert.equal((await store.increment('brief', 150)).count, 1);

  const keep = { length: 3, period: 60_000 };
  await store.appendToList('list', ['x'], keep);
  assert.deepEqual(await store.readLists(['list']), [[]], 'a missing list is not started halfway');
  await store.writeList('list', ['a', 'b'], keep);
  await store.appendToList('list', ['c', 'd'], keep);
  assert.deepEqual(await store.readLists(['list', 'other']), [['b', 'c', 'd'], []]);

  const received = [];
  await store.subscribe('news', (message) => received.push(message));
  await until(async () => (await store.publish('news', 'changed')) === 1);
  await until(() => received.length);
  assert.equal(received[0], 'changed');

  await store.clear();
  assert.equal((await store.increment('count', 60_000)).count, 1);
}

export async function startBackend(settings = {}) {
  // Set before the app is loaded, because it reads its settings only once.
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: '',
    DB_HOST: '',
    REDIS_URL: '',
    PGLITE_DIR: 'memory://',
    FRONTEND_ORIGIN: APP_URL,
    GOOGLE_CLIENT_ID: '',
    GITHUB_CLIENT_ID: '',
    DEMO_LOGIN: 'false',
    API_REQUESTS_PER_MINUTE: '',
    ...settings
  });
  const { createApp } = await import('../app.js');
  const { closeDatabase, initializeDatabase } = await import('../config/db.js');
  const { closeCache, connectCache } = await import('../services/cache.js');
  const { startLiveUpdates, stopLiveUpdates } = await import('../services/liveUpdates.js');

  await initializeDatabase();
  connectCache();
  const httpServer = createServer(createApp());
  await startLiveUpdates(httpServer);
  await new Promise((resolve) => httpServer.listen(0, resolve));
  const url = `http://localhost:${httpServer.address().port}`;

  async function call(method, path, { token, body, headers } = {}) {
    const response = await fetch(`${url}${path}`, {
      method,
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body)
    });
    const text = await response.text();
    const isJson = response.headers.get('content-type')?.includes('json');
    return { status: response.status, headers: response.headers, data: isJson ? JSON.parse(text) : text };
  }

  return {
    url,
    call,
    async signUp(name) {
      const { data } = await call('POST', '/auth/signup', { body: { name, email: `${name}@example.test`, password: PASSWORD } });
      return data.token;
    },
    async addServer(token, name = 'web-1') {
      const { status, data } = await call('POST', '/api/servers', { token, body: { name } });
      if (status !== 201) throw new Error(`Adding a server failed with ${status}: ${data.message}`);
      return { id: data.server.id, apiKey: data.apiKey };
    },
    sendReadings: (apiKey, readings) =>
      call('POST', '/ingest/telemetry', { token: apiKey, body: { host: { hostname: 'test-host', os: 'TestOS' }, readings } }),
    // Opens a dashboard like the browser does, and collects its live updates.
    watch(token) {
      const socket = new WebSocket(`${url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`);
      const updates = [];
      socket.addEventListener('message', ({ data }) => {
        if (data.startsWith('0')) socket.send(`40${JSON.stringify({ token })}`);
        if (data.startsWith('42')) updates.push(JSON.parse(data.slice(2))[1]);
      });
      return { updates, close: () => socket.close() };
    },
    async stop() {
      await stopLiveUpdates();
      httpServer.closeAllConnections();
      await closeDatabase();
      await closeCache();
    }
  };
}
