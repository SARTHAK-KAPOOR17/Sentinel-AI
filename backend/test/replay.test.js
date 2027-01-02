import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { startBackend } from './helpers.js';

const backend = await startBackend();
const { addServer, call, signUp } = backend;
const { query } = await import('../config/db.js');
after(() => backend.stop());

const MINUTE = 60_000;
const thisMinute = Math.floor(Date.now() / MINUTE) * MINUTE;
const text = (time) => new Date(time).toISOString();

const record = (serverId, time, ram) =>
  query('INSERT INTO telemetry (server_id, recorded_at, cpu, ram, disk, processes, uptime_hours) VALUES ($1, $2, 20, $3, 40, 180, 12.5)', [serverId, text(time), ram]);
const addAlert = (serverId, openedAt, closedAt) =>
  query("INSERT INTO alerts (server_id, cause, severity, value, opened_at, closed_at) VALUES ($1, 'ram', 'warning', 84, $2, $3)", [serverId, text(openedAt), closedAt && text(closedAt)]);
const replay = (session, from) => call('GET', `/api/replay?from=${encodeURIComponent(from)}`, { session });

test('two hours of the past come back minute by minute, with their alerts', async () => {
  const session = await signUp('traveller');
  const [{ id }, { id: silent }] = [await addServer(session, 'leaky'), await addServer(session, 'silent')];
  const start = thisMinute - 300 * MINUTE;
  // The minute before the period and the first one after it do not belong to it.
  await record(id, start - 1, 10);
  await record(id, start + 120 * MINUTE, 10);
  await record(id, start + 5 * MINUTE, 80);
  await record(id, start + 5 * MINUTE + 30_000, 90);
  await record(id, start + 119 * MINUTE, 55);
  await addAlert(id, start - 90 * MINUTE, start - 60 * MINUTE);
  await addAlert(id, start + 6 * MINUTE, start + 40 * MINUTE);
  await addAlert(id, start + 130 * MINUTE, null);

  // Any moment within the first minute means the same.
  const { status, data } = await replay(session, text(start + 20_000));
  assert.equal(status, 200);
  assert.deepEqual([data.from, data.stepSeconds, data.steps], [text(start), 60, 120]);
  assert.deepEqual(Object.keys(data.servers), [id], `${silent} has no readings`);
  const { ram, processes, uptimeHours, temperature } = data.servers[id];
  assert.equal(ram.length, 120);
  assert.deepEqual([ram[4], ram[5], ram[6], ram[119]], [null, 85, null, 55]);
  assert.deepEqual([processes[5], uptimeHours[5], temperature[5]], [180, 12.5, null]);
  assert.deepEqual(data.alerts.map(({ openedAt, message }) => [openedAt, message]), [[text(start + 6 * MINUTE), 'Memory reached 84%']]);
});

test('a period that is not over yet ends with the present minute', async () => {
  const session = await signUp('present');
  const { id } = await addServer(session);
  await record(id, Date.now() - 1000, 60);
  const { data } = await replay(session, text(thisMinute - 10 * MINUTE));
  assert.ok(data.steps === 11 || data.steps === 12, `${data.steps} minutes`);
  assert.ok(data.servers[id].ram.slice(-3).includes(60));
});

test('only real moments of the past can be replayed, and only by the owner', async () => {
  const [owner, stranger] = [await signUp('keeper'), await signUp('visitor')];
  const { id } = await addServer(owner);
  const start = thisMinute - 60 * MINUTE;
  await record(id, start + MINUTE, 50);
  await addAlert(id, start + MINUTE, null);

  assert.deepEqual(Object.keys((await replay(owner, text(start))).data.servers), [id]);
  const { data } = await replay(stranger, text(start));
  assert.deepEqual([data.servers, data.alerts], [{}, []]);
  assert.equal((await replay(undefined, text(start))).status, 401);
  for (const from of ['yesterday', '', text(Date.now() + 60 * MINUTE)]) {
    const answer = await replay(owner, from);
    assert.equal(answer.status, 400, from);
    assert.match(answer.data.message, /moment in the past/);
  }
});
