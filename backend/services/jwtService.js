import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const AUTH_TOKEN_COOKIE = 'sentinel_auth_token';

const JWT_EXPIRES_IN = '7d';
const JWT_ISSUER = 'sentinel-ai';
const JWT_AUDIENCE = 'sentinel-dashboard';

export function createAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      role: user.role || 'viewer',
      provider: user.provider || 'oauth'
    },
    config.jwtSecret,
    {
      expiresIn: JWT_EXPIRES_IN,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, config.jwtSecret, {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE
  });
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  };
}

export function getClearAuthCookieOptions() {
  const { maxAge: _maxAge, ...options } = getAuthCookieOptions();
  return options;
}
