import express from 'express';
import { ipKeyGenerator } from 'express-rate-limit';
import passport from 'passport';
import { config } from '../config/env.js';
import { isGithubOAuthConfigured, isGoogleOAuthConfigured } from '../config/passport.js';
import { demoLogin, finishOAuthLogin, login, logout, options, profile, signup } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { HOUR, limitRequests, MINUTE } from '../middleware/rateLimit.js';
import { parse, signInInput, signUpInput } from '../schemas.js';
import { logger } from '../services/logger.js';

const router = express.Router();

// Only failed attempts count, so signing in normally is never blocked.
const guesses = { period: 15 * MINUTE, onlyFailures: true, message: 'Too many attempts. Wait 15 minutes and try again.' };
const limitGuessesPerAccount = limitRequests({
  ...guesses,
  name: 'sign-in-account',
  max: 10,
  by: (req) => `${ipKeyGenerator(req.ip)} ${req.input.email}`
});
const limitGuessesPerAddress = limitRequests({ ...guesses, name: 'sign-in-address', max: 100 });
const limitSignUps = limitRequests({
  name: 'sign-up',
  max: 30,
  period: HOUR,
  message: 'Too many new accounts from your network. Try again in an hour.'
});

const read = (schema) => (req, _res, next) => {
  req.input = parse(schema, req.body);
  next();
};

router.get('/me', authenticate, profile);
router.post('/signup', limitSignUps, read(signUpInput), signup);
router.post('/login', limitGuessesPerAddress, read(signInInput), limitGuessesPerAccount, login);
router.post('/logout', logout);
router.get('/options', options);
router.post('/demo', demoLogin);

function addProvider(provider, isConfigured, scope) {
  const refuse = (res, code) => res.redirect(`${config.frontendOrigin}/?error=${code}`);

  router.use(`/${provider}`, (_req, res, next) => (isConfigured ? next() : refuse(res, `${provider}_not_configured`)));

  router.get(`/${provider}`, passport.authenticate(provider, { scope, session: false }));

  router.get(`/${provider}/callback`, (req, res, next) => {
    passport.authenticate(provider, { session: false }, (error, user, info) => {
      if (error) logger.error({ err: error, provider }, 'Sign-in failed');
      if (error || !user) return refuse(res, info?.code === 'email_in_use' ? 'email_in_use' : `${provider}_auth`);
      return finishOAuthLogin(res, user, provider);
    })(req, res, next);
  });
}

addProvider('google', isGoogleOAuthConfigured, ['profile', 'email']);
addProvider('github', isGithubOAuthConfigured, ['user:email']);

export default router;
