import { randomBytes } from 'node:crypto';
import passport from 'passport';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { readCookie } from '../middleware/cookies.js';
import { findOrCreateGithubUser, findOrCreateGoogleUser } from '../services/authService.js';
import { config } from './env.js';

export const isGoogleOAuthConfigured = Boolean(config.google);
export const isGithubOAuthConfigured = Boolean(config.github);

const STATE_COOKIE = 'sentinel_sign_in_state';
const stateCookieOptions = { httpOnly: true, secure: config.isProduction, sameSite: 'lax', path: '/auth' };
const TEN_MINUTES = 10 * 60 * 1000;

// Makes sure that a sign-in ends in the browser that started it. Otherwise a link
// from an attacker could sign a visitor in to the attacker's account.
const store = {
  store(req, done) {
    const state = randomBytes(24).toString('base64url');
    req.res.cookie(STATE_COOKIE, state, { ...stateCookieOptions, maxAge: TEN_MINUTES });
    done(null, state);
  },
  verify(req, state, done) {
    const expected = readCookie(req, STATE_COOKIE);
    req.res.clearCookie(STATE_COOKIE, stateCookieOptions);
    done(null, Boolean(expected) && state === expected);
  }
};

// Finds or creates the account for a Google or GitHub profile.
const signInWith = (findOrCreate, readProfile) => async (_accessToken, _refreshToken, profile, done) => {
  try {
    const details = readProfile(profile);
    if (!details.email) return done(null, false);
    const user = await findOrCreate({ ...details, picture: profile.photos?.[0]?.value || null });
    return user ? done(null, user) : done(null, false, { code: 'email_in_use' });
  } catch (error) {
    return done(error);
  }
};

if (config.google) {
  const findOrCreate = signInWith(findOrCreateGoogleUser, ({ id, displayName, emails }) => {
    const email = emails?.[0]?.value?.toLowerCase();
    return { googleId: id, name: displayName || email?.split('@')[0], email, isVerified: emails?.[0]?.verified !== false };
  });
  passport.use(new GoogleStrategy({ ...config.google, store }, findOrCreate));
}

if (config.github) {
  const findOrCreate = signInWith(findOrCreateGithubUser, ({ id, displayName, username, emails }) => {
    const address = emails?.find(({ primary }) => primary)?.value || emails?.[0]?.value || `${username || id}@github.local`;
    return { githubId: id, name: displayName || username, email: address.toLowerCase(), isVerified: true };
  });
  passport.use(new GitHubStrategy({ ...config.github, store }, findOrCreate));
}
