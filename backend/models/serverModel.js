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
  const result = await db.query('DELETE FROM servers WHERE id = $1 AND user_id = $2 RETURNING id', [serverId, userId]);
  return result.rows.length > 0;
}

export async function replaceApiKey(userId, serverId, apiKeyHash) {
  const result = await db.query(
    'UPDATE servers SET api_key_hash = $1 WHERE id = $2 AND user_id = $3 RETURNING id',
    [apiKeyHash, serverId, userId]
  );
  return result.rows.length > 0;
}

export async function findServerByKeyHash(apiKeyHash) {
  const result = await db.query(`SELECT ${SERVER_COLUMNS} FROM servers WHERE api_key_hash = $1`, [apiKeyHash]);
  return result.rows[0] || null;
}

// Each server comes with its newest readings, oldest first.
export async function listServersWithReadings(userId, limit) {
  const result = await db.query(
    `SELECT s.id, s.name, s.role, s.environment, s.hostname, s.os, s.last_seen_at, s.created_at,
            COALESCE(recent.readings, '[]'::json) AS readings
     FROM servers s
     LEFT JOIN LATERAL (
       SELECT json_agg(t ORDER BY t.recorded_at) AS readings
       FROM (
         SELECT recorded_at, cpu, ram, disk, temperature, network, latency, processes, uptime_hours
         FROM telemetry WHERE server_id = s.id
         ORDER BY recorded_at DESC LIMIT $2
       ) t
     ) recent ON true
     WHERE s.user_id = $1
     ORDER BY s.created_at, s.id`,
    [userId, limit]
  );
  return result.rows;
}

export async function saveReadings(serverId, host, readings) {
  const column = (key) => readings.map((reading) => reading[key]);
  // One statement, so the readings and the server's "last seen" time are saved
  // together or not at all, in a single trip to the database.
  await db.query(
    `WITH saved AS (
       INSERT INTO telemetry (server_id, recorded_at, cpu, ram, disk, temperature, network, latency, processes, uptime_hours)
       SELECT $1::uuid, NOW() - make_interval(secs => r.age), r.cpu, r.ram, r.disk, r.temperature, r.network, r.latency, r.processes, r.uptime_hours
       FROM unnest($2::float8[], $3::float8[], $4::float8[], $5::float8[], $6::float8[], $7::float8[], $8::float8[], $9::int[], $10::float8[])
         AS r(age, cpu, ram, disk, temperature, network, latency, processes, uptime_hours)
     )
     UPDATE servers SET last_seen_at = NOW(), hostname = COALESCE($11, hostname), os = COALESCE($12, os) WHERE id = $1`,
    [
      serverId,
      column('ageSeconds'),
      column('cpu'),
      column('ram'),
      column('disk'),
      column('temperature'),
      column('network'),
      column('latency'),
      column('processes'),
      column('uptimeHours'),
      host.hostname,
      host.os
    ]
  );
}

export async function deleteReadingsOlderThan(days) {
  await db.query('DELETE FROM telemetry WHERE recorded_at < NOW() - make_interval(days => $1::int)', [days]);
}
