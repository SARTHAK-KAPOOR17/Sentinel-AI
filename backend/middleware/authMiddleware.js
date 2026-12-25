import { findUserById } from '../services/authService.js';
import { cached } from '../services/cache.js';
import { AUTH_TOKEN_COOKIE, verifyAuthToken } from '../services/jwtService.js';

function getBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return null;
  }

  return header.slice('Bearer '.length).trim();
}

export async function authenticate(req, res, next) {
  if (req.isAuthenticated?.() && req.user) {
    return next();
  }

  const token = getBearerToken(req) || req.cookies?.[AUTH_TOKEN_COOKIE];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Sign in to continue' });
  }

  try {
    const payload = verifyAuthToken(token);
    const user = await cached(`user:${payload.sub}`, 60, () => findUserById(payload.sub));

    if (!user) {
      return res.status(401).json({ success: false, message: 'Your session expired. Sign in again.' });
    }

    req.user = user;
    req.auth = { type: 'jwt', payload };
    return next();
  } catch (_error) {
    return res.status(401).json({ success: false, message: 'Your session expired. Sign in again.' });
  }
}
