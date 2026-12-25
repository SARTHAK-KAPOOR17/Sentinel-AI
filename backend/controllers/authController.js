import { config } from '../config/env.js';
import { isGithubOAuthConfigured, isGoogleOAuthConfigured } from '../config/passport.js';
import { AppError } from '../middleware/errors.js';
import { authenticateCredentialUser, registerCredentialUser } from '../services/authService.js';
import { getDemoUser, isDemoEnabled } from '../services/demoService.js';
import { AUTH_TOKEN_COOKIE, createAuthToken, getAuthCookieOptions, getClearAuthCookieOptions } from '../services/jwtService.js';

const UNIQUE_VIOLATION = '23505';

function signIn(res, user) {
  const token = createAuthToken(user);
  res.cookie(AUTH_TOKEN_COOKIE, token, getAuthCookieOptions());
  return token;
}

const sendSignedIn = (res, user, status = 200) => res.status(status).json({ success: true, token: signIn(res, user), user });

export function logout(_req, res) {
  res.clearCookie(AUTH_TOKEN_COOKIE, getClearAuthCookieOptions());
  res.json({ success: true });
}

export const profile = (req, res) => res.json({ success: true, user: req.user });

export async function signup(req, res) {
  let result;
  try {
    result = await registerCredentialUser(req.body || {});
  } catch (error) {
    // Two sign-ups with the same address arrived at the same moment.
    if (error.code === UNIQUE_VIOLATION) throw new AppError(409, 'An account already exists for this email.');
    throw error;
  }
  if (!result.success) throw new AppError(result.status, result.message);
  sendSignedIn(res, result.user, 201);
}

export async function login(req, res) {
  const result = await authenticateCredentialUser(req.body || {});
  if (!result.success) throw new AppError(result.status, result.message);
  sendSignedIn(res, result.user);
}

export function options(_req, res) {
  res.json({ success: true, demo: isDemoEnabled(), google: isGoogleOAuthConfigured, github: isGithubOAuthConfigured });
}

export async function demoLogin(_req, res) {
  if (!isDemoEnabled()) throw new AppError(404, 'The demo is not available.');
  sendSignedIn(res, await getDemoUser());
}

export function finishOAuthLogin(res, user, provider) {
  const token = signIn(res, user);
  res.redirect(`${config.frontendOrigin}/dashboard?login=${provider}&token=${encodeURIComponent(token)}`);
}
