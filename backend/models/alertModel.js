import db from '../config/db.js';

const COLUMNS = 'id::int, server_id, cause, severity, value, opened_at, closed_at';
const SERVERS_OF_USER = 'SELECT id FROM servers WHERE user_id = $1';

async function find(sql, params) {
  const { rows } = await db.query(sql, params);
  return rows;
}

export function listOpenAlerts(userId) {
  return find(`SELECT ${COLUMNS} FROM alerts WHERE closed_at IS NULL AND server_id IN (${SERVERS_OF_USER}) ORDER BY id DESC`, [userId]);
}

// The newest alerts of a user. "before" is the ID of the last one already shown.
export function listAlerts(userId, { serverId = null, isOpen = null, before = null, limit }) {
  return find(
    `SELECT ${COLUMNS} FROM alerts
     WHERE server_id IN (${SERVERS_OF_USER})
       AND ($2::uuid IS NULL OR server_id = $2)
       AND ($3::boolean IS NULL OR (closed_at IS NULL) = $3)
       AND ($4::bigint IS NULL OR id < $4)
     ORDER BY id DESC LIMIT $5`,
    [userId, serverId, isOpen, before, limit]
  );
}

// The alerts that were open at any moment of a period, oldest first.
export function listAlertsBetween(userId, from, to) {
  return find(
    `SELECT ${COLUMNS} FROM alerts
     WHERE server_id IN (${SERVERS_OF_USER}) AND opened_at < $3 AND (closed_at IS NULL OR closed_at >= $2)
     ORDER BY opened_at, id`,
    [userId, from, to]
  );
}

// Does nothing if the same alert is open already.
export async function openAlert({ serverId, cause, severity, value }) {
  await db.query(
    `INSERT INTO alerts (server_id, cause, severity, value) VALUES ($1, $2, $3, $4)
     ON CONFLICT (server_id, cause) WHERE closed_at IS NULL DO NOTHING`,
    [serverId, cause, severity, value]
  );
}

export async function raiseAlert({ serverId, cause, value }) {
  await db.query(
    `UPDATE alerts SET severity = 'critical', value = $3
     WHERE server_id = $1 AND cause = $2 AND closed_at IS NULL AND severity = 'warning'`,
    [serverId, cause, value]
  );
}

export async function closeAlert({ serverId, cause }) {
  await db.query('UPDATE alerts SET closed_at = NOW() WHERE server_id = $1 AND cause = $2 AND closed_at IS NULL', [serverId, cause]);
}

// For changes that the owner made, who therefore needs no email about them.
export async function closeQuietly(serverId, causes) {
  await db.query(
    `UPDATE alerts SET closed_at = NOW(), closed_email_at = NOW()
     WHERE server_id = $1 AND cause = ANY($2::text[]) AND closed_at IS NULL`,
    [serverId, causes]
  );
}

// Opens an alert for every server that has been silent for too long, and returns
// the IDs of their owners.
export async function openOfflineAlerts(silentSeconds) {
  const owners = await find(
    `WITH opened AS (
       INSERT INTO alerts (server_id, cause, severity, opened_at)
       SELECT id, 'offline', 'critical', last_seen_at FROM servers
       WHERE offline_alerts AND last_seen_at < NOW() - make_interval(secs => $1)
       ON CONFLICT (server_id, cause) WHERE closed_at IS NULL DO NOTHING RETURNING server_id
     )
     SELECT DISTINCT user_id FROM servers JOIN opened ON opened.server_id = servers.id`,
    [silentSeconds]
  );
  return owners.map(({ user_id: userId }) => userId);
}

// Serious alerts that their owner has not been told about, and those that are over
// since the owner was told. A problem that comes and goes is reported once an hour,
// and old news not at all.
export function listAlertsToEmail(limit) {
  return find(
    `SELECT a.id::int, a.server_id, a.cause, a.value, a.closed_at, s.name AS server_name, u.name AS owner_name, u.email
     FROM alerts a JOIN servers s ON s.id = a.server_id JOIN users u ON u.id = s.user_id
     WHERE u.is_verified AND u.email_alerts AND u.role <> 'demo'
       AND COALESCE(a.closed_at, a.opened_at) > NOW() - INTERVAL '1 day'
       AND CASE WHEN a.closed_at IS NOT NULL
         THEN a.opened_email_at IS NOT NULL AND a.closed_email_at IS NULL
         ELSE a.severity = 'critical' AND a.opened_email_at IS NULL AND NOT EXISTS (
           SELECT 1 FROM alerts earlier
           WHERE earlier.server_id = a.server_id AND earlier.cause = a.cause AND earlier.opened_email_at > NOW() - INTERVAL '1 hour'
         )
       END
     ORDER BY a.id LIMIT $1`,
    [limit]
  );
}

const emailColumn = ({ closed_at: closedAt }) => (closedAt ? 'closed_email_at' : 'opened_email_at');

// True for only one caller, so two backends never send the same email.
export async function claimEmail(alert) {
  const column = emailColumn(alert);
  const claimed = await find(`UPDATE alerts SET ${column} = NOW() WHERE id = $1 AND ${column} IS NULL RETURNING id`, [alert.id]);
  return claimed.length === 1;
}

export async function releaseEmail(alert) {
  await db.query(`UPDATE alerts SET ${emailColumn(alert)} = NULL WHERE id = $1`, [alert.id]);
}

export async function deleteAlertsOlderThan(days) {
  await db.query('DELETE FROM alerts WHERE closed_at < NOW() - make_interval(days => $1::int)', [days]);
}
