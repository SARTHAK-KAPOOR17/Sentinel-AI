import { createHash, randomBytes } from 'node:crypto';
import db from '../config/db.js';

const hash = (secret) => createHash('sha256').update(secret).digest('hex');

// Returns the secret part of a new link. An older link for the same purpose stops
// working, and expired ones of all users are cleaned up along the way.
export async function createEmailLink(userId, purpose, validMinutes) {
  const secret = randomBytes(32).toString('base64url');
  await db.transaction(async () => {
    await db.query('DELETE FROM email_links WHERE (user_id = $1 AND purpose = $2) OR expires_at < NOW()', [userId, purpose]);
    await db.query(
      'INSERT INTO email_links (token_hash, user_id, purpose, expires_at) VALUES ($1, $2, $3, NOW() + make_interval(mins => $4::int))',
      [hash(secret), userId, purpose, validMinutes]
    );
  });
  return secret;
}

// Returns the ID of the link's user, or null. Deleting the row is what makes a link
// work only once, even if it is opened twice at the same moment.
export async function redeemEmailLink(secret, purpose) {
  const { rows } = await db.query(
    'DELETE FROM email_links WHERE token_hash = $1 AND purpose = $2 AND expires_at > NOW() RETURNING user_id',
    [hash(secret), purpose]
  );
  return rows[0]?.user_id ?? null;
}
