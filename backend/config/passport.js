import { randomBytes } from 'node:crypto';
import passport from 'passport';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { readCookie } from '../middleware/cookies.js';
import { signInWithProvider } from '../services/accountService.js';
import { config } from './env.js';

const STATE_COOKIE = 'sentinel_sign_in_state';
const stateCookieOptions = { httpOnly: true, secure: config.frontendOrigin.startsWith('https://'), sameSite: 'lax', path: '/auth' };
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

// Google and GitHub also know addresses that their user never confirmed. Such an
// address proves nothing, so it is not accepted.
const signInWith = (provider, findEmail) => async (_accessToken, _refreshToken, profile, done) => {
  try {
    const email = findEmail(profile.emails || [])?.value.toLowerCase();
    if (!email) return done(null, false, { code: 'email_not_verified' });
    const user = await signInWithProvider(provider, {
      accountId: profile.id,
      name: profile.displayName || profile.username || email.split('@')[0],
      email,
      picture: profile.photos?.[0]?.value || null
    });
    return user ? done(null, user) : done(null, false, { code: 'email_in_use' });
  } catch (error) {
    return done(error);
  }
};

if (config.google) {
  passport.use(new GoogleStrategy({ ...config.google, store }, signInWith('google', (emails) => emails.find(({ verified }) => verified))));
}

if (config.github) {
  const findPrimary = (emails) => emails.find(({ primary, verified }) => primary && verified);
  passport.use(new GitHubStrategy({ ...config.github, store, allRawEmails: true }, signInWith('github', findPrimary)));
}
