import dotenv from 'dotenv';
import passport from 'passport';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { findOrCreateGithubUser, findOrCreateGoogleUser, findUserById } from '../services/authService.js';

dotenv.config({ quiet: true });

export const isGoogleOAuthConfigured = Boolean(
  process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
);

export const isGithubOAuthConfigured = Boolean(
  process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET
);

export const oauthCallbackUrls = {
  google: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:5001/auth/google/callback',
  github: process.env.GITHUB_CALLBACK_URL || 'http://localhost:5001/auth/github/callback'
};

if (isGoogleOAuthConfigured) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: oauthCallbackUrls.google
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value?.toLowerCase();
          if (!email) {
            return done(null, false, { message: 'Google account did not provide an email address' });
          }

          const user = await findOrCreateGoogleUser({
            googleId: profile.id,
            name: profile.displayName || email.split('@')[0],
            email,
            picture: profile.photos?.[0]?.value || null,
            isVerified: profile.emails?.[0]?.verified !== false
          });

          return user ? done(null, user) : done(null, false, { code: 'email_in_use' });
        } catch (error) {
          return done(error);
        }
      }
    )
  );
}

if (isGithubOAuthConfigured) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: process.env.GITHUB_CLIENT_ID,
        clientSecret: process.env.GITHUB_CLIENT_SECRET,
        callbackURL: oauthCallbackUrls.github
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const primaryEmail = profile.emails?.find((item) => item.primary)?.value || profile.emails?.[0]?.value;
          const email = (primaryEmail || `${profile.username || profile.id}@github.local`).toLowerCase();

          const user = await findOrCreateGithubUser({
            githubId: profile.id,
            name: profile.displayName || profile.username || email.split('@')[0],
            email,
            picture: profile.photos?.[0]?.value || null,
            isVerified: true
          });

          return user ? done(null, user) : done(null, false, { code: 'email_in_use' });
        } catch (error) {
          return done(error);
        }
      }
    )
  );
}

passport.serializeUser((user, done) => {
  done(null, user.id);
});

passport.deserializeUser(async (id, done) => {
  try {
    const user = await findUserById(id);
    done(null, user);
  } catch (error) {
    done(error);
  }
});
