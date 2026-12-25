// Starts the real app on a free port, with a temporary PostgreSQL in memory.
import { createServer } from 'node:http';

export const APP_URL = 'http://dashboard.test';
export const PASSWORD = 'test-password-1';
export const READING = { ageSeconds: 0, cpu: 20, ram: 50, disk: 40 };
export const pause = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function startBackend(settings = {}) {
  // Set before the app is loaded, because it reads its settings only once.
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: '',
    DB_HOST: '',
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
  const { startLiveUpdates, stopLiveUpdates } = await import('../services/liveUpdates.js');

  await initializeDatabase();
  const httpServer = createServer(createApp());
  startLiveUpdates(httpServer);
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
    async stop() {
      await stopLiveUpdates();
      httpServer.closeAllConnections();
      await closeDatabase();
    }
  };
}
