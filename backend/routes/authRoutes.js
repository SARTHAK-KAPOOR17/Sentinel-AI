import express from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import passport from 'passport';
import { config } from '../config/env.js';
import '../config/passport.js';
import { AppError } from '../middleware/errors.js';
import { HOUR, limitRequests, MINUTE } from '../middleware/rateLimit.js';
import { emailInput, linkInput, parse, resetPasswordInput, signInInput, signUpInput } from '../schemas.js';
import { describeUser, requestPasswordReset, resetPassword, signIn, signUp, verifyEmail } from '../services/accountService.js';
import { getDemoUser, isDemoEnabled } from '../services/demoService.js';
import { logger } from '../services/logger.js';
import { isMailAvailable } from '../services/mailService.js';
import { endSession, findSessionUser, startSession } from '../services/sessionService.js';

const router = express.Router();

const byAccount = (req) => `${ipKeyGenerator(req.ip)} ${req.input.email}`;
// Only failed attempts count, so signing in normally is never blocked.
const guesses = { period: 15 * MINUTE, onlyFailures: true, message: 'Too many attempts. Wait 15 minutes and try again.' };
const limitGuessesPerAccount = limitRequests({ ...guesses, name: 'sign-in-account', max: 10, by: byAccount });
const limitGuessesPerAddress = limitRequests({ ...guesses, name: 'sign-in-address', max: 100 });
const limitSignUps = limitRequests({
  name: 'sign-up',
  max: 30,
  period: HOUR,
  message: 'Too many new accounts from your network. Try again in an hour.'
});
const resets = { period: HOUR, message: 'We have already sent several emails. Check your spam folder, or try again in an hour.' };
const limitResetsPerAccount = limitRequests({ ...resets, name: 'reset-account', max: 3, by: (req) => req.input.email });
const limitResetsPerAddress = limitRequests({ ...resets, name: 'reset-address', max: 20 });

const read = (schema) => (req, _res, next) => {
  req.input = parse(schema, req.body);
  next();
};

function sendSignedIn(res, user, status = 200) {
  startSession(res, user);
  res.status(status).json({ success: true, user: describeUser(user) });
}

// Also answers visitors who are not signed in, because every page asks this first.
// Someone who keeps coming back stays signed in: each visit renews the seven days.
router.get('/me', async (req, res) => {
  const user = await findSessionUser(req);
  if (user) startSession(res, user);
  res.json({ success: true, user: describeUser(user) });
});

// What this site offers besides email and password.
router.get('/options', (_req, res) => {
  res.json({
    success: true,
    demo: isDemoEnabled(),
    google: Boolean(config.google),
    github: Boolean(config.github),
    email: isMailAvailable
  });
});

router.post('/signup', limitSignUps, read(signUpInput), async (req, res) => sendSignedIn(res, await signUp(req.input), 201));

router.post('/login', limitGuessesPerAddress, read(signInInput), limitGuessesPerAccount, async (req, res) =>
  sendSignedIn(res, await signIn(req.input))
);

router.post('/logout', (_req, res) => {
  endSession(res);
  res.json({ success: true });
});

router.post('/demo', async (_req, res) => {
  if (!isDemoEnabled()) throw new AppError(404, 'The demo is not available.');
  sendSignedIn(res, await getDemoUser());
});

const requireMail = (_req, _res, next) => next(isMailAvailable ? undefined : new AppError(404, 'This site cannot send emails.'));

router.post('/forgot-password', requireMail, limitResetsPerAddress, read(emailInput), limitResetsPerAccount, (req, res) => {
  // Not awaited: the time this takes would tell whether the account exists.
  requestPasswordReset(req.input.email).catch((error) => req.log.error({ err: error }, 'Unable to prepare a password reset'));
  res.status(202).json({ success: true });
});

router.post('/reset-password', read(resetPasswordInput), async (req, res) => sendSignedIn(res, await resetPassword(req.input)));

router.post('/verify-email', read(linkInput), async (req, res) => {
  await verifyEmail(req.input.secret);
  res.json({ success: true });
});

function addProvider(provider, scope) {
  const refuse = (res, code) => res.redirect(`${config.frontendOrigin}/?error=${code}`);

  router.use(`/${provider}`, (_req, res, next) => (config[provider] ? next() : refuse(res, `${provider}_not_configured`)));

  router.get(`/${provider}`, passport.authenticate(provider, { scope, session: false }));

  router.get(`/${provider}/callback`, (req, res, next) => {
    passport.authenticate(provider, { session: false }, (error, user, info) => {
      if (error) logger.error({ err: error, provider }, 'Sign-in failed');
      if (error || !user) return refuse(res, info?.code || `${provider}_auth`);
      startSession(res, user);
      return res.redirect(`${config.frontendOrigin}/dashboard`);
    })(req, res, next);
  });
}

addProvider('google', ['profile', 'email']);
addProvider('github', ['user:email']);

export default router;
