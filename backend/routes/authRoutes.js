import express from 'express';
import passport from 'passport';
import { isGithubOAuthConfigured, isGoogleOAuthConfigured } from '../config/passport.js';
import {
  demoLogin,
  developmentOAuthFallback,
  finishOAuthLogin,
  githubCallback,
  googleCallback,
  login,
  logout,
  options,
  profile,
  signup
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = express.Router();
const frontendOrigin = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
const frontendLoginUrl = `${frontendOrigin}/`;

function oauthCallback(provider) {
  return (req, res, next) => {
    passport.authenticate(provider, { session: true }, async (error, user, info) => {
      if (error) {
        try {
          return await developmentOAuthFallback(req, res, provider, error);
        } catch (fallbackError) {
          return next(fallbackError);
        }
      }

      if (!user) {
        return res.redirect(`${frontendLoginUrl}?error=${info?.code === 'email_in_use' ? 'email_in_use' : `${provider}_auth`}`);
      }

      return req.login(user, (loginError) => {
        if (loginError) {
          return next(loginError);
        }

        return finishOAuthLogin(req, res, provider);
      });
    })(req, res, next);
  };
}

router.get('/me', authenticate, profile);
router.post('/signup', signup);
router.post('/login', login);
router.post('/logout', logout);
router.get('/options', options);
router.post('/demo', demoLogin);

router.get('/google', (req, res, next) => {
  if (!isGoogleOAuthConfigured) {
    return res.redirect(`${frontendLoginUrl}?error=google_not_configured`);
  }

  return passport.authenticate('google', { scope: ['profile', 'email'] })(req, res, next);
});

router.get('/github', (req, res, next) => {
  if (!isGithubOAuthConfigured) {
    return res.redirect(`${frontendLoginUrl}?error=github_not_configured`);
  }

  return passport.authenticate('github', { scope: ['user:email'] })(req, res, next);
});

router.get(
  '/google/callback',
  (req, res, next) => {
    if (!isGoogleOAuthConfigured) {
      return res.redirect(`${frontendLoginUrl}?error=google_not_configured`);
    }

    return oauthCallback('google')(req, res, next);
  },
  googleCallback
);

router.get(
  '/github/callback',
  (req, res, next) => {
    if (!isGithubOAuthConfigured) {
      return res.redirect(`${frontendLoginUrl}?error=github_not_configured`);
    }

    return oauthCallback('github')(req, res, next);
  },
  githubCallback
);

export default router;
