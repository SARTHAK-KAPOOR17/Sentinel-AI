import { authenticate } from './authMiddleware.js';
import { AUTH_TOKEN_COOKIE, verifyAuthToken } from '../services/jwtService.js';

function getCookieValue(cookieHeader, name) {
  return cookieHeader
    .split(';')
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${name}=`))
    ?.split('=')
    .slice(1)
    .join('=');
}

export async function auth(req, res, next) {
  return authenticate(req, res, next);
}

export async function verifySocketToken(socket, next) {
  const rawCookie = socket.handshake.headers.cookie || '';
  const cookieToken = getCookieValue(rawCookie, AUTH_TOKEN_COOKIE);
  const authToken = socket.handshake.auth?.token;
  const token = authToken || (cookieToken ? decodeURIComponent(cookieToken) : null);

  if (!token) {
    return next(new Error('Unauthorized socket connection'));
  }

  try {
    socket.user = verifyAuthToken(token);
    return next();
  } catch (_error) {
    return next(new Error('Unauthorized socket connection'));
  }
}
