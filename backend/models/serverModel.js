import { randomUUID } from 'crypto';
import db from '../config/db.js';

const SERVER_COLUMNS = `id, user_id, name, role, environment, hostname, os, last_seen_at, created_at,
  cpu_limit, ram_limit, disk_limit, offline_alerts`;

export async function createServer({ userId, name, role, environment, offlineAlerts = true, apiKeyHash }) {
  const result = await db.query(
    `INSERT INTO servers (id, user_id, name, role, environment, offline_alerts, api_key_hash)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${SERVER_COLUMNS}`,
    [randomUUID(), userId, name, role, environment, offlineAlerts, apiKeyHash]
  );
  return result.rows[0];
}

const EDITABLE = {
  name: 'name',
  role: 'role',
  environment: 'environment',
  cpuLimit: 'cpu_limit',
  ramLimit: 'ram_limit',
  diskLimit: 'disk_limit',
  offlineAlerts: 'offline_alerts'
};

// Changes only what is given. An empty limit is a value too: it means the usual one.
export async function updateServer(userId, serverId, changes) {
  const keys = Object.keys(EDITABLE).filter((key) => changes[key] !== undefined);
  const assignments = keys.map((key, index) => `${EDITABLE[key]} = $${index + 3}`).join(', ');
  const result = await db.query(
    `UPDATE servers SET ${assignments} WHERE user_id = $1 AND id = $2 RETURNING user_id, api_key_hash`,
    [userId, serverId, ...keys.map((key) => changes[key])]
  );
  return result.rows[0] || null;
}

export async function findServerByName(userId, name) {
  const result = await db.query(`SELECT ${SERVER_COLUMNS} FROM servers WHERE user_id = $1 AND name = $2`, [userId, name]);
  return result.rows[0] || null;
}

export async function deleteServer(userId, serverId) {
  const result = await db.query('DELETE FROM servers WHERE id = $1 AND user_id = $2 RETURNING user_id, api_key_hash', [serverId, userId]);
  return result.rows[0] || null;
}

// Returns the server with its old key's hash, or null if the user has no such server.
export async function replaceApiKey(userId, serverId, apiKeyHash) {
  const result = await db.query(
    `UPDATE servers SET api_key_hash = $1
     FROM (SELECT id, api_key_hash FROM servers WHERE id = $2 AND user_id = $3 FOR UPDATE) AS before
     WHERE servers.id = before.id
     RETURNING servers.user_id, before.api_key_hash`,
    [apiKeyHash, serverId, userId]
  );
  return result.rows[0] || null;
}

export async function listServerKeys(userId) {
  const result = await db.query('SELECT user_id, api_key_hash FROM servers WHERE user_id = $1', [userId]);
  return result.rows;
}

export async function findServerByKeyHash(apiKeyHash) {
  const result = await db.query(`SELECT ${SERVER_COLUMNS}, api_key_hash FROM servers WHERE api_key_hash = $1`, [apiKeyHash]);
  return result.rows[0] || null;
}

export async function listServers(userId) {
  const result = await db.query(`SELECT ${SERVER_COLUMNS} FROM servers WHERE user_id = $1 ORDER BY created_at, id`, [userId]);
  return result.rows;
}

const toReading = ({ recorded_at: time, uptime_hours: uptimeHours, ...values }) => ({ time: new Date(time).toISOString(), ...values, uptimeHours });

// Returns the newest readings of each server by its ID, oldest first.
export async function listRecentReadings(serverIds, limit) {
  const result = await db.query(
    `SELECT s.id AS server_id, r.*
     FROM unnest($1::uuid[]) AS s(id)
     CROSS JOIN LATERAL (
       SELECT recorded_at, cpu, ram, disk, temperature, network, latency, processes, uptime_hours
       FROM telemetry WHERE server_id = s.id
       ORDER BY recorded_at DESC LIMIT $2
     ) r
     ORDER BY r.recorded_at`,
    [serverIds, limit]
  );
  const readings = new Map();
  for (const { server_id: id, ...row } of result.rows) {
    if (!readings.has(id)) readings.set(id, []);
    readings.get(id).push(toReading(row));
  }
  return readings;
}

const MEASURED = ['cpu', 'ram', 'disk', 'temperature', 'network', 'latency'];
const AVERAGES_AND_PEAKS = MEASURED.map(
  (name) => `round(avg(${name})::numeric, 1)::float8 AS "${name}", round(max(${name})::numeric, 1)::float8 AS "${name}Peak"`
).join(', ');

// Returns one row for every step that has readings.
export async function summarizeReadings(serverId, since, stepSeconds) {
  const result = await db.query(
    `SELECT date_bin(make_interval(secs => $3), recorded_at, TIMESTAMPTZ 'epoch') AS time, ${AVERAGES_AND_PEAKS}
     FROM telemetry WHERE server_id = $1 AND recorded_at >= $2
     GROUP BY 1`,
    [serverId, since, stepSeconds]
  );
  return result.rows;
}

const PER_MINUTE = [...MEASURED, 'processes'].map((name) => `round(avg(${name})::numeric, 1)::float8 AS "${name}"`).join(', ');

// Returns the average of each minute that has readings, for several servers.
export async function listMinutes(serverIds, from, to) {
  const result = await db.query(
    `SELECT server_id, date_trunc('minute', recorded_at) AS time, ${PER_MINUTE}, round(max(uptime_hours)::numeric, 1)::float8 AS "uptimeHours"
     FROM telemetry WHERE server_id = ANY($1::uuid[]) AND recorded_at >= $2 AND recorded_at < $3
     GROUP BY 1, 2`,
    [serverIds, from, to]
  );
  return result.rows;
}

// Averages the readings of each minute, and returns the highest of these averages for
// every server and step.
export async function findWorstMinutes(serverIds, since, stepSeconds) {
  const result = await db.query(
    `SELECT server_id, date_bin(make_interval(secs => $3), minute, TIMESTAMPTZ 'epoch') AS time,
       max(cpu) AS cpu, max(ram) AS ram, max(disk) AS disk, max(temperature) AS temperature
     FROM (
       SELECT server_id, date_trunc('minute', recorded_at) AS minute,
         avg(cpu) AS cpu, avg(ram) AS ram, avg(disk) AS disk, avg(temperature) AS temperature
       FROM telemetry WHERE server_id = ANY($1::uuid[]) AND recorded_at >= $2
       GROUP BY 1, 2
     ) AS minutes
     GROUP BY 1, 2`,
    [serverIds, since, stepSeconds]
  );
  return result.rows;
}

// Adds up the breaks between readings that are longer than allowed, in seconds.
export async function measureSilence(serverId, since, allowedSeconds) {
  const result = await db.query(
    `SELECT min(recorded_at) AS first, max(recorded_at) AS last, COALESCE(sum(gap) FILTER (WHERE gap > $3), 0)::float8 AS silence
     FROM (
       SELECT recorded_at, extract(epoch FROM recorded_at - lag(recorded_at) OVER (ORDER BY recorded_at)) AS gap
       FROM telemetry WHERE server_id = $1 AND recorded_at >= $2
     ) AS readings`,
    [serverId, since, allowedSeconds]
  );
  return result.rows[0];
}

export async function saveReadings(serverId, { host, readings, receivedAt }) {
  const column = (key) => readings.map((reading) => reading[key]);
  // One statement, so the readings and the server's "last seen" time are saved
  // together or not at all, in a single trip to the database.
  await db.query(
    `WITH saved AS (
       INSERT INTO telemetry (server_id, recorded_at, cpu, ram, disk, temperature, network, latency, processes, uptime_hours)
       SELECT $1::uuid, r.*
       FROM unnest($2::timestamptz[], $3::float8[], $4::float8[], $5::float8[], $6::float8[], $7::float8[], $8::float8[], $9::int[], $10::float8[]) r
     )
     UPDATE servers SET last_seen_at = $11, hostname = COALESCE($12, hostname), os = COALESCE($13, os) WHERE id = $1`,
    [
      serverId,
      column('time'),
      column('cpu'),
      column('ram'),
      column('disk'),
      column('temperature'),
      column('network'),
      column('latency'),
      column('processes'),
      column('uptimeHours'),
      receivedAt,
      host.hostname,
      host.os
    ]
  );
}

export async function deleteReadingsOlderThan(days) {
  await db.query('DELETE FROM telemetry WHERE recorded_at < NOW() - make_interval(days => $1::int)', [days]);
}
