import db from '../config/db.js';

export async function findUserByEmail(email) {
  const result = await db.query(
    'SELECT id, name, email, password, google_id, github_id, provider, picture, role, is_verified, created_at, updated_at FROM users WHERE email = $1',
    [email]
  );
  return result.rows[0] || null;
}

export async function findUserById(id) {
  const result = await db.query(
    'SELECT id, name, email, google_id, github_id, provider, picture, role, is_verified, created_at, updated_at FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

export async function findUserByGoogleId(googleId) {
  const result = await db.query(
    'SELECT id, name, email, google_id, github_id, provider, picture, role, is_verified, created_at, updated_at FROM users WHERE google_id = $1',
    [googleId]
  );
  return result.rows[0] || null;
}

export async function findUserByGithubId(githubId) {
  const result = await db.query(
    'SELECT id, name, email, google_id, github_id, provider, picture, role, is_verified, created_at, updated_at FROM users WHERE github_id = $1',
    [githubId]
  );
  return result.rows[0] || null;
}

export async function createGoogleUser(name, email, googleId, provider, picture, isVerified = true, role = 'viewer') {
  const result = await db.query(
    'INSERT INTO users (name, email, password, google_id, provider, picture, role, is_verified) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, name, email, role, provider, picture, google_id, github_id, is_verified, created_at, updated_at',
    [name, email, null, googleId, provider, picture, role, isVerified]
  );
  return result.rows[0];
}

export async function updateUserGoogleProfile(id, googleId, provider, picture, isVerified = true) {
  const result = await db.query(
    'UPDATE users SET google_id = $1, provider = $2, picture = COALESCE($3, picture), is_verified = $4, updated_at = NOW() WHERE id = $5 RETURNING id, name, email, role, provider, picture, google_id, github_id, is_verified, created_at, updated_at',
    [googleId, provider, picture, isVerified, id]
  );
  return result.rows[0];
}

export async function createGithubUser(name, email, githubId, provider, picture, isVerified = true, role = 'viewer') {
  const result = await db.query(
    'INSERT INTO users (name, email, password, github_id, provider, picture, role, is_verified) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, name, email, role, provider, picture, google_id, github_id, is_verified, created_at, updated_at',
    [name, email, null, githubId, provider, picture, role, isVerified]
  );
  return result.rows[0];
}

export async function updateUserGithubProfile(id, githubId, provider, picture, isVerified = true) {
  const result = await db.query(
    'UPDATE users SET github_id = $1, provider = $2, picture = COALESCE($3, picture), is_verified = $4, updated_at = NOW() WHERE id = $5 RETURNING id, name, email, role, provider, picture, google_id, github_id, is_verified, created_at, updated_at',
    [githubId, provider, picture, isVerified, id]
  );
  return result.rows[0];
}

export async function createCredentialUser(name, email, passwordHash, role = 'operator') {
  const result = await db.query(
    'INSERT INTO users (name, email, password, provider, role, is_verified) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, name, email, role, provider, picture, google_id, github_id, is_verified, created_at, updated_at',
    [name, email, passwordHash, 'jwt', role, true]
  );
  return result.rows[0];
}

export async function updateUserPassword(id, passwordHash) {
  const result = await db.query(
    'UPDATE users SET password = $1, provider = COALESCE(provider, $2), is_verified = true, updated_at = NOW() WHERE id = $3 RETURNING id, name, email, role, provider, picture, google_id, github_id, is_verified, created_at, updated_at',
    [passwordHash, 'jwt', id]
  );
  return result.rows[0];
}
