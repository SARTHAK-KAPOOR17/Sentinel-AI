// Starts the real app on a free port, with a temporary PostgreSQL in memory.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { createInterface } from 'node:readline';

export const APP_URL = 'http://dashboard.test';
export const PASSWORD = 'test-password-1';
export const READING = { ageSeconds: 0, cpu: 20, ram: 50, disk: 40 };
// As many readings as an alert needs. They are all newer than those of a second ago.
export const sixOf = (values) => [0.5, 0.4, 0.3, 0.2, 0.1, 0].map((ageSeconds) => ({ ...READING, ...values, ageSeconds }));
// The session cookie that an answer sets, or undefined.
export function sessionOf({ headers }) {
  const cookie = headers.getSetCookie().find((text) => text.startsWith('sentinel_session='));
  return cookie?.split(';')[0];
}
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

// Accepts emails like a real mail server, and keeps them for the test.
export async function startMailServer() {
  const mails = [];
  let isAway = false;
  const server = createTcpServer((socket) => {
    if (isAway) return void socket.end('421 Try again later\r\n');
    let lines = null;
    socket.write('220 test\r\n');
    createInterface({ input: socket }).on('line', (line) => {
      if (line === 'QUIT') return void socket.end('221 Bye\r\n');
      if (line === 'DATA') {
        lines = [];
        return void socket.write('354 Go ahead\r\n');
      }
      if (lines && line !== '.') return void lines.push(line);
      if (lines) {
        const decoded = lines.join('\n').replace(/=\n/g, '').replace(/=([0-9A-F]{2})/g, (_code, hex) => String.fromCharCode(parseInt(hex, 16)));
        mails.push(decoded);
        lines = null;
      }
      return void socket.write('250 OK\r\n');
    });
  });
  await new Promise((resolve) => server.listen(0, resolve));
  return {
    port: String(server.address().port),
    // The next email to this address, and the secret of the link in it.
    async next(to) {
      const isFor = (mail) => mail.includes(`To: ${to}\n`);
      await until(() => mails.some(isFor));
      const [text] = mails.splice(mails.findIndex(isFor), 1);
      return { text, secret: text.match(/#([\w-]{43})/)?.[1] };
    },
    countFor: (to) => mails.filter((mail) => mail.includes(`To: ${to}\n`)).length,
    setAway(value) {
      isAway = value;
    },
    stop: () => server.close()
  };
}

export async function startBackend(settings = {}) {
  // Set before the app is loaded, because it reads its settings only once.
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: '',
    DB_HOST: '',
    REDIS_URL: '',
    SMTP_HOST: '',
    SMTP_USER: '',
    SMTP_PASSWORD: '',
    MAIL_FROM: '',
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

  async function call(method, path, { session, body, headers } = {}) {
    const response = await fetch(`${url}${path}`, {
      method,
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json', ...(session ? { Cookie: session } : {}), ...headers },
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
      return sessionOf(await call('POST', '/auth/signup', { body: { name, email: `${name}@example.test`, password: PASSWORD } }));
    },
    async addServer(session, name = 'web-1') {
      const { status, data } = await call('POST', '/api/servers', { session, body: { name } });
      if (status !== 201) throw new Error(`Adding a server failed with ${status}: ${data.message}`);
      return { id: data.server.id, apiKey: data.apiKey };
    },
    sendReadings: (apiKey, readings) =>
      call('POST', '/ingest/telemetry', {
        headers: { Authorization: `Bearer ${apiKey}` },
        body: { host: { hostname: 'test-host', os: 'TestOS' }, readings }
      }),
    // Opens a page like the browser does, and follows its live updates.
    watch(session) {
      const address = `${url.replace('http', 'ws')}/socket.io/?EIO=4&transport=websocket`;
      const socket = new WebSocket(address, { headers: { Cookie: session } });
      const servers = new Map();
      let updates = 0;
      let isClosed = false;
      socket.addEventListener('close', () => {
        isClosed = true;
      });
      socket.addEventListener('message', ({ data }) => {
        if (data.startsWith('0')) socket.send('40');
        if (!data.startsWith('42')) return;
        const [event, content] = JSON.parse(data.slice(2));
        if (event === 'servers') servers.clear();
        for (const server of [content].flat()) servers.set(server.id, server);
        updates += 1;
      });
      return {
        countUpdates: () => updates,
        servers: () => [...servers.values()],
        isClosed: () => isClosed,
        close: () => socket.close()
      };
    },
    async stop() {
      await stopLiveUpdates();
      httpServer.closeAllConnections();
      await closeDatabase();
      await closeCache();
    }
  };
}
