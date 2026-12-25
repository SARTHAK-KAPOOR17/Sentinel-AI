import cookieParser from 'cookie-parser';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import passport from 'passport';
import { query } from './config/db.js';
import { config } from './config/env.js';
import './config/passport.js';
import { authenticate } from './middleware/authMiddleware.js';
import { handleError, notFound } from './middleware/errors.js';
import { logRequests, measureRequests } from './middleware/requestLog.js';
import { limitRequests } from './middleware/rateLimit.js';
import { refuseOtherSites } from './middleware/sameSite.js';
import authRoutes from './routes/authRoutes.js';
import { dashboardRouter, ingestRouter } from './routes/monitoringRoutes.js';
import { isCacheReady } from './services/cache.js';
import { readOnlyForDemo } from './services/demoService.js';
import { sendMetrics } from './services/metrics.js';

export function createApp() {
  const app = express();
  // nginx is the only way in, and it reports the visitor's real address.
  app.set('trust proxy', 1);

  app.use(logRequests, measureRequests, helmet());

  // "Is the process running?" and "can it do its work?" are different questions.
  app.get('/health', (_req, res) => res.json({ success: true, service: 'sentinel-ai-api' }));
  app.get('/health/ready', async (_req, res) => {
    await query('SELECT 1');
    // The app works without the cache, only slower, so that is not a failure.
    res.json({ success: true, database: 'ok', cache: isCacheReady() ? 'ok' : 'unavailable' });
  });
  app.get('/metrics', sendMetrics);

  // An agent that was offline for an hour sends about 80 kB at once.
  app.use(express.json({ limit: '256kb' }));
  app.use('/ingest', ingestRouter);

  app.use(refuseOtherSites, cookieParser());
  app.use(
    session({
      secret: config.sessionSecret,
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, secure: config.isProduction, sameSite: 'lax' }
    })
  );
  app.use(passport.initialize(), passport.session());
  app.use('/auth', authRoutes);
  const limitPerUser = limitRequests({ name: 'api', max: config.apiRequestsPerMinute, seconds: 60, by: (req) => req.user.id });
  app.use('/api', authenticate, limitPerUser, readOnlyForDemo, dashboardRouter);

  app.use(notFound, handleError);
  return app;
}
