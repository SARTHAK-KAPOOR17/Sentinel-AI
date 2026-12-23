import jwt from 'jsonwebtoken';

export const AUTH_TOKEN_COOKIE = 'sentinel_auth_token';

const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const JWT_ISSUER = 'sentinel-ai';
const JWT_AUDIENCE = 'sentinel-dashboard';

function getJwtSecret() {
  return process.env.JWT_SECRET || process.env.SESSION_SECRET || 'sentinel_jwt_secret';
}

export function createAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      role: user.role || 'viewer',
      provider: user.provider || 'oauth'
    },
    getJwtSecret(),
    {
      expiresIn: JWT_EXPIRES_IN,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE
    }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE
  });
}

export function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/'
  };
}

export function getClearAuthCookieOptions() {
  const { maxAge: _maxAge, ...options } = getAuthCookieOptions();
  return options;
}
