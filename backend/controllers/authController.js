import { config } from '../config/env.js';
import { isGithubOAuthConfigured, isGoogleOAuthConfigured } from '../config/passport.js';
import { AUTH_TOKEN_COOKIE, createAuthToken, getAuthCookieOptions, getClearAuthCookieOptions } from '../services/jwtService.js';
import {
  authenticateCredentialUser,
  findOrCreateGithubUser,
  findOrCreateGoogleUser,
  registerCredentialUser
} from '../services/authService.js';
import { getDemoUser, isDemoEnabled } from '../services/demoService.js';
import { logger } from '../services/logger.js';

const { frontendOrigin } = config;
const frontendLoginUrl = `${frontendOrigin}/`;

export async function logout(req, res) {
  const finishLogout = () => {
    res.clearCookie(AUTH_TOKEN_COOKIE, getClearAuthCookieOptions());
    res.clearCookie('connect.sid');
    return res.json({ success: true });
  };

  const destroySession = () => {
    if (!req.session) {
      return finishLogout();
    }

    return req.session.destroy((sessionError) => {
      if (sessionError) {
        return res.status(500).json({ success: false, message: 'Logout failed' });
      }

      return finishLogout();
    });
  };

  if (!req.logout) {
    return destroySession();
  }

  return req.logout((logoutError) => {
    if (logoutError) {
      return res.status(500).json({ success: false, message: 'Logout failed' });
    }

    return destroySession();
  });
}

export async function profile(req, res) {
  return res.json({ success: true, user: req.user });
}

function sendTokenResponse(res, user, status = 200) {
  const token = createAuthToken(user);
  res.cookie(AUTH_TOKEN_COOKIE, token, getAuthCookieOptions());
  return res.status(status).json({ success: true, token, user });
}

export async function signup(req, res) {
  try {
    const result = await registerCredentialUser(req.body || {});
    if (!result.success) {
      return res.status(result.status || 400).json({ success: false, message: result.message });
    }

    return sendTokenResponse(res, result.user, 201);
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'An account already exists for this email.' });
    }

    return res.status(500).json({ success: false, message: 'Unable to create account.' });
  }
}

export async function login(req, res) {
  try {
    const result = await authenticateCredentialUser(req.body || {});
    if (!result.success) {
      return res.status(result.status || 401).json({ success: false, message: result.message });
    }

    return sendTokenResponse(res, result.user);
  } catch (_error) {
    return res.status(500).json({ success: false, message: 'Unable to sign in.' });
  }
}

export function options(_req, res) {
  return res.json({
    success: true,
    demo: isDemoEnabled(),
    google: isGoogleOAuthConfigured,
    github: isGithubOAuthConfigured
  });
}

export async function demoLogin(_req, res) {
  if (!isDemoEnabled()) {
    return res.status(404).json({ success: false, message: 'The demo is not available.' });
  }

  try {
    return sendTokenResponse(res, await getDemoUser());
  } catch (error) {
    logger.error({ err: error }, 'Unable to open the demo');
    return res.status(500).json({ success: false, message: 'Unable to open the demo.' });
  }
}

function completeOAuthLogin(req, res, provider) {
  if (!req.user) {
    return res.redirect(`${frontendLoginUrl}?error=${provider}_auth`);
  }

  const token = createAuthToken(req.user);
  res.cookie(AUTH_TOKEN_COOKIE, token, getAuthCookieOptions());
  const redirectUrl = `${frontendOrigin}/dashboard?login=${provider}&token=${encodeURIComponent(token)}`;
  return res.redirect(redirectUrl);
}

export function finishOAuthLogin(req, res, provider) {
  return completeOAuthLogin(req, res, provider);
}

export async function developmentOAuthFallback(req, res, provider, error) {
  const enabled = !config.isProduction && process.env.OAUTH_DEMO_FALLBACK !== 'false';

  if (!enabled) {
    logger.error({ err: error, provider }, 'Sign-in failed');
    return res.redirect(`${frontendLoginUrl}?error=${provider}_auth`);
  }

  const fallbackUser =
    provider === 'google'
      ? await findOrCreateGoogleUser({
          googleId: 'local-google-demo',
          name: 'Google Demo Operator',
          email: process.env.DEMO_GOOGLE_EMAIL || 'google.operator@sentinel.local',
          picture: null,
          isVerified: true
        })
      : await findOrCreateGithubUser({
          githubId: 'local-github-demo',
          name: 'GitHub Demo Operator',
          email: process.env.DEMO_GITHUB_EMAIL || 'github.operator@sentinel.local',
          picture: null,
          isVerified: true
        });

  req.user = fallbackUser;
  if (!req.login) {
    return completeOAuthLogin(req, res, provider);
  }

  return req.login(fallbackUser, (loginError) => {
    if (loginError) {
      logger.error({ err: loginError, provider }, 'Sign-in failed');
      return res.redirect(`${frontendLoginUrl}?error=${provider}_auth`);
    }

    return completeOAuthLogin(req, res, provider);
  });
}

export async function googleCallback(req, res) {
  return completeOAuthLogin(req, res, 'google');
}

export async function githubCallback(req, res) {
  return completeOAuthLogin(req, res, 'github');
}
