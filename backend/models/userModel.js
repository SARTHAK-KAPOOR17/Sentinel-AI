import db from '../config/db.js';

// The password hash is left out on purpose: only findPasswordHash returns it.
const COLUMNS = `id, name, email, picture, role, is_verified, email_alerts, session_version, created_at,
  password IS NOT NULL AS has_password, google_id IS NOT NULL AS has_google, github_id IS NOT NULL AS has_github`;
const PROVIDER_COLUMNS = { google: 'google_id', github: 'github_id' };

async function findOne(sql, params) {
  const { rows } = await db.query(sql, params);
  return rows[0] || null;
}

export const findUserById = (id) => findOne(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);

export const findUserByEmail = (email) => findOne(`SELECT ${COLUMNS} FROM users WHERE email = $1`, [email]);

export const findUserByProvider = (provider, accountId) =>
  findOne(`SELECT ${COLUMNS} FROM users WHERE ${PROVIDER_COLUMNS[provider]} = $1`, [accountId]);

export async function findPasswordHash(userId) {
  const user = await findOne('SELECT password FROM users WHERE id = $1', [userId]);
  return user?.password || null;
}

export function createUser({ name, email, passwordHash = null, googleId = null, githubId = null, picture = null, isVerified = false, role = 'user' }) {
  return findOne(
    `INSERT INTO users (name, email, password, google_id, github_id, picture, is_verified, role)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
    [name, email, passwordHash, googleId, githubId, picture, isVerified, role]
  );
}

export function connectProvider(userId, provider, { accountId, picture }) {
  return findOne(
    `UPDATE users SET ${PROVIDER_COLUMNS[provider]} = $2, picture = COALESCE(picture, $3), updated_at = NOW()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [userId, accountId, picture]
  );
}

// Changes only what is given.
export function updateUser(userId, { name = null, emailAlerts = null }) {
  return findOne(
    `UPDATE users SET name = COALESCE($2, name), email_alerts = COALESCE($3, email_alerts), updated_at = NOW()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [userId, name, emailAlerts]
  );
}

export const markVerified = (userId) =>
  findOne(`UPDATE users SET is_verified = true, updated_at = NOW() WHERE id = $1 RETURNING ${COLUMNS}`, [userId]);

// Stores the same password in a stronger form.
export async function renewPasswordHash(userId, passwordHash) {
  await db.query('UPDATE users SET password = $2 WHERE id = $1', [userId, passwordHash]);
}

// A new password also ends every session that was started with the old one.
export function changePassword(userId, passwordHash) {
  return findOne(
    `UPDATE users SET password = $2, session_version = session_version + 1, updated_at = NOW()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [userId, passwordHash]
  );
}

export const endAllSessions = (userId) =>
  findOne(`UPDATE users SET session_version = session_version + 1 WHERE id = $1 RETURNING ${COLUMNS}`, [userId]);

// The database removes the user's servers, readings and links along with the user.
export async function deleteUser(userId) {
  await db.query('DELETE FROM users WHERE id = $1', [userId]);
}
