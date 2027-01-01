import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { readCookie } from '../middleware/cookies.js';
import { findUserById } from '../models/userModel.js';
import { cached, forget } from './cache.js';

// A signed-in browser holds a signed token in a cookie that scripts cannot read.
// The token names the user and the version of their sessions. Raising that number
// in the database signs the user out everywhere, without a list of all sessions.
const isHttps = config.frontendOrigin.startsWith('https://');
// Browsers accept a "__Host-" cookie only from this exact site, and only over HTTPS.
const COOKIE = isHttps ? '__Host-sentinel_session' : 'sentinel_session';
const cookieOptions = { httpOnly: true, secure: isHttps, sameSite: 'lax', path: '/' };

const DAY_IN_SECONDS = 24 * 60 * 60;
const SEVEN_DAYS_IN_SECONDS = 7 * DAY_IN_SECONDS;
const tokenOptions = { issuer: 'sentinel-ai', audience: 'sentinel-dashboard' };

function createToken(user) {
  return jwt.sign({ version: user.session_version }, config.jwtSecret, {
    ...tokenOptions,
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: SEVEN_DAYS_IN_SECONDS
  });
}

function readToken(token) {
  try {
    return jwt.verify(token, config.jwtSecret, { ...tokenOptions, algorithms: ['HS256'] });
  } catch {
    return null;
  }
}

export function startSession(res, user) {
  res.cookie(COOKIE, createToken(user), { ...cookieOptions, maxAge: SEVEN_DAYS_IN_SECONDS * 1000 });
}

// Someone who keeps coming back stays signed in. Once a day is enough, and it matters:
// an answer that renews the session can arrive after the one that ends it, and would
// then sign the user in again.
export function renewSession(req, res, user) {
  const { iat } = readToken(readCookie(req, COOKIE));
  if (Date.now() / 1000 - iat > DAY_IN_SECONDS) startSession(res, user);
}

export const endSession = (res) => res.clearCookie(COOKIE, cookieOptions);

// The same cookie as text, for programs that act as a signed-in user in a test.
export const createSessionCookie = (user) => `${COOKIE}=${createToken(user)}`;

const REMEMBER = 60_000;
const keyFor = (userId) => `user:${userId}`;
// To be called after every change of a user.
export const forgetUser = (userId) => forget(keyFor(userId));

// Returns the signed-in user of a request or of a WebSocket handshake, or null.
export async function findSessionUser(req) {
  const token = readToken(readCookie(req, COOKIE));
  if (!token) return null;
  const user = await cached(keyFor(token.sub), REMEMBER, () => findUserById(token.sub));
  return user?.session_version === token.version ? user : null;
}
