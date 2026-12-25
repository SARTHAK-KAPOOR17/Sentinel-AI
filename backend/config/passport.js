import passport from 'passport';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { config } from './env.js';
import { findOrCreateGithubUser, findOrCreateGoogleUser, findUserById } from '../services/authService.js';

export const isGoogleOAuthConfigured = Boolean(config.google);
export const isGithubOAuthConfigured = Boolean(config.github);

if (isGoogleOAuthConfigured) {
  passport.use(
    new GoogleStrategy(
      config.google,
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
      config.github,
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
