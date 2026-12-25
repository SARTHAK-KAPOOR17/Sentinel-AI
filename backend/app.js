import express from 'express';
import helmet from 'helmet';
import { query } from './config/db.js';
import { config } from './config/env.js';
import { authenticate } from './middleware/authenticate.js';
import { handleError, notFound } from './middleware/errors.js';
import { limitRequests } from './middleware/rateLimit.js';
import { logRequests, measureRequests } from './middleware/requestLog.js';
import { refuseOtherSites } from './middleware/sameSite.js';
import { accountRouter } from './routes/accountRoutes.js';
import authRoutes from './routes/authRoutes.js';
import { dashboardRouter, ingestRouter, showDemo } from './routes/monitoringRoutes.js';
import { isCacheReady } from './services/cache.js';
import { readOnlyForDemo } from './services/demoService.js';
import { sendMetrics } from './services/metrics.js';

export function createApp() {
  const app = express();
  // nginx is the only way in, and it reports the visitor's real address.
  app.set('trust proxy', 1);

  app.use(logRequests, measureRequests, helmet());

  // "Is the process running?" and "can it do its work?" are different questions.
  app.get('/health', (_req, res) => res.json({ success: true, version: config.version }));
  app.get('/health/ready', async (_req, res) => {
    const { rows } = await query("SELECT finished_at FROM maintenance WHERE task = 'backup'");
    // The app works without the cache, only slower, so that is not a failure.
    res.json({ success: true, database: 'ok', cache: isCacheReady() ? 'ok' : 'unavailable', lastBackup: rows[0]?.finished_at ?? null });
  });
  app.get('/metrics', sendMetrics);

  // An agent that was offline for an hour sends about 80 kB at once.
  app.use(express.json({ limit: '256kb' }));
  app.use('/ingest', ingestRouter);

  // Many people can share one address, so it may send more than a single user. All
  // demo visitors are the same user, so only the limit per address counts for them.
  const max = config.apiRequestsPerMinute;
  const limitPerUser = limitRequests({ name: 'user', max, by: (req) => String(req.user.id), skip: (req) => req.user.role === 'demo' });
  app.use(refuseOtherSites, limitRequests({ name: 'address', max: 4 * max }));
  app.use('/auth', authRoutes);
  app.get('/api/demo', showDemo);
  app.use('/api', authenticate, limitPerUser, readOnlyForDemo);
  app.use('/api/account', accountRouter);
  app.use('/api', dashboardRouter);

  app.use(notFound, handleError);
  return app;
}
