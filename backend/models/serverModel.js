import { randomUUID } from 'crypto';
import db from '../config/db.js';

const SERVER_COLUMNS = 'id, user_id, name, role, environment, hostname, os, last_seen_at, created_at';

export async function createServer({ userId, name, role, environment, apiKeyHash }) {
  const result = await db.query(
    `INSERT INTO servers (id, user_id, name, role, environment, api_key_hash)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING ${SERVER_COLUMNS}`,
    [randomUUID(), userId, name, role, environment, apiKeyHash]
  );
  return result.rows[0];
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
