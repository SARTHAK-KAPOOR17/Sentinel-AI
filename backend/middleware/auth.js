import { readCookie } from './cookies.js';
import { AUTH_TOKEN_COOKIE, verifyAuthToken } from '../services/jwtService.js';

export async function verifySocketToken(socket, next) {
  const token = socket.handshake.auth?.token || readCookie(socket.handshake, AUTH_TOKEN_COOKIE);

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
