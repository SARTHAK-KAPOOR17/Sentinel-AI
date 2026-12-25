import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { startBackend } from './helpers.js';

const backend = await startBackend();
const { addServer, call, signUp } = backend;
const { query } = await import('../config/db.js');
after(() => backend.stop());

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// One reading every "every" milliseconds from one time to another.
async function record(serverId, { from, to, every, cpu }) {
  await query(
    `INSERT INTO telemetry (server_id, recorded_at, cpu, ram, disk)
     SELECT $1, time, $5, 50, 40 FROM generate_series($2::timestamptz, $3::timestamptz, make_interval(secs => $4)) AS time`,
    [serverId, new Date(from), new Date(to), every / 1000, cpu]
  );
  await query('UPDATE servers SET last_seen_at = $2 WHERE id = $1', [serverId, new Date(to)]);
}
const createdAt = (serverId, time) => query('UPDATE servers SET created_at = $2 WHERE id = $1', [serverId, new Date(time)]);

test('a day is shown in steps with averages, peaks and breaks', async () => {
  const session = await signUp('historian');
  const { id } = await addServer(session);
  const now = Date.now();
  const lastStep = Math.floor(now / (10 * MINUTE)) * 10 * MINUTE;
  await createdAt(id, now - 48 * HOUR);
  // Two hours ago: one step with 9 quiet readings and one busy one.
  const start = lastStep - 2 * HOUR;
  await record(id, { from: start, to: start + 8 * MINUTE, every: MINUTE, cpu: 10 });
  await record(id, { from: start + 9 * MINUTE, to: start + 9 * MINUTE, every: MINUTE, cpu: 90 });

  const { status, data } = await call('GET', `/api/servers/${id}/history?range=24h`, { session });
  assert.equal(status, 200);
  assert.deepEqual([data.range, data.stepSeconds, data.points.length], ['24h', 600, 144]);
  const measured = data.points.filter((point) => 'cpu' in point);
  assert.deepEqual(measured.map(({ time }) => time), [new Date(start).toISOString()]);
  assert.deepEqual([measured[0].cpu, measured[0].cpuPeak, measured[0].ram, measured[0].temperature], [18, 90, 50, null]);
  // The steps follow each other without gaps, up to the present.
  const times = data.points.map(({ time }) => new Date(time).getTime());
  assert.ok(times.every((time, index) => index === 0 || time - times[index - 1] === 10 * MINUTE));
  assert.ok(times.at(-1) <= now && times.at(-1) > now - 11 * MINUTE);
});

test('each range has its own steps', async () => {
  const session = await signUp('ranger');
  const { id } = await addServer(session);
  for (const [range, count] of [['1h', 60], ['7d', 168], ['30d', 180]]) {
    const { data } = await call('GET', `/api/servers/${id}/history?range=${range}`, { session });
    assert.deepEqual([data.points.length, data.availability], [count, null], range);
  }
  const { data } = await call('GET', `/api/servers/${id}/history?range=1y`, { session });
  assert.match(data.message, /1h, 24h, 7d, 30d/);
});

test('the live range has the newest readings themselves, oldest first', async () => {
  const session = await signUp('live');
  const { id } = await addServer(session);
  const read = async () => (await call('GET', `/api/servers/${id}/history?range=live`, { session })).data;
  assert.deepEqual(await read(), { range: 'live', points: [] });

  const { id: busy } = await addServer(session, 'busy');
  const now = Date.now();
  await record(busy, { from: now - 20 * MINUTE, to: now, every: 10_000, cpu: 30 });
  const { data } = await call('GET', `/api/servers/${busy}/history?range=live`, { session });
  assert.equal(data.points.length, 60);
  assert.deepEqual([data.points[0].time, data.points.at(-1).time], [new Date(now - 590_000).toISOString(), new Date(now).toISOString()]);
  assert.equal(data.points[0].cpu, 30);
});

test('availability is the share of the time in which the server reported', async () => {
  const session = await signUp('available');
  const availability = async (id, range) => (await call('GET', `/api/servers/${id}/history?range=${range}`, { session })).data.availability;
  const now = Date.now();
  const near = (value, expected) => assert.ok(Math.abs(value - expected) < 0.01, `${value} instead of ${expected}`);

  // Added ten hours ago, so the time before does not count. Off for four hours.
  const { id } = await addServer(session, 'half');
  await createdAt(id, now - 10 * HOUR);
  await record(id, { from: now - 10 * HOUR, to: now - 7 * HOUR, every: 30_000, cpu: 10 });
  await record(id, { from: now - 3 * HOUR, to: now, every: 30_000, cpu: 10 });
  near(await availability(id, '24h'), 0.6);
  near(await availability(id, '1h'), 1);

  // Stopped reporting two hours ago.
  const { id: gone } = await addServer(session, 'gone');
  await createdAt(gone, now - 4 * HOUR);
  await record(gone, { from: now - 4 * HOUR, to: now - 2 * HOUR, every: 30_000, cpu: 10 });
  near(await availability(gone, '24h'), 0.5);
  assert.equal(await availability(gone, '1h'), 0);
});

test('the strips of the last 24 hours show the worst minute of each step', async () => {
  const session = await signUp('stripes');
  const [{ id }, { id: idle }] = [await addServer(session, 'busy'), await addServer(session, 'idle')];
  const lastStep = Math.floor(Date.now() / (10 * MINUTE)) * 10 * MINUTE;
  const start = lastStep - HOUR;
  // Ten minutes with one bad minute, then ten with a single bad reading.
  await record(id, { from: start, to: start + 10 * MINUTE - 1, every: 10_000, cpu: 20 });
  await query('UPDATE telemetry SET cpu = 96 WHERE server_id = $1 AND recorded_at >= $2 AND recorded_at < $3', [id, new Date(start + 3 * MINUTE), new Date(start + 4 * MINUTE)]);
  await record(id, { from: start + 10 * MINUTE, to: start + 20 * MINUTE - 1, every: 10_000, cpu: 20 });
  await query('UPDATE telemetry SET cpu = 80 WHERE server_id = $1 AND recorded_at = $2', [id, new Date(start + 15 * MINUTE)]);

  const { data } = await call('GET', '/api/activity', { session });
  const index = (start - new Date(data.start).getTime()) / (data.stepSeconds * 1000);
  const { cpu, level } = data.servers[id];
  assert.deepEqual([cpu.length, level.length], [144, 144]);
  assert.deepEqual(cpu.slice(index - 1, index + 3), [null, 96, 30, null]);
  assert.deepEqual(level.slice(index - 1, index + 3), [null, 2, 0, null]);
  assert.ok(data.servers[idle].cpu.every((value) => value === null));
});

test('nobody sees the history of somebody else', async () => {
  const [owner, stranger] = [await signUp('private'), await signUp('curious')];
  const { id } = await addServer(owner);
  assert.equal((await call('GET', `/api/servers/${id}/history`, { session: owner })).status, 200);
  assert.equal((await call('GET', `/api/servers/${id}/history`, { session: stranger })).status, 404);
  assert.equal((await call('GET', `/api/servers/${id}/history`)).status, 401);
});
