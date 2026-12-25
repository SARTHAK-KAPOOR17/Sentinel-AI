import { createServer } from 'node:http';
import { createApp } from './app.js';
import { closeDatabase, initializeDatabase } from './config/db.js';
import { config } from './config/env.js';
import { deleteReadingsOlderThan } from './models/serverModel.js';
import { getDemoUser } from './services/demoService.js';
import { refreshOpenDashboards, startLiveUpdates, stopLiveUpdates } from './services/liveUpdates.js';
import { logger } from './services/logger.js';

const SECOND = 1000;
const HOUR = 60 * 60 * SECOND;
// Docker stops the process by force after 10 seconds, so finish before that.
const SHUTDOWN_LIMIT = 8 * SECOND;

const timers = [];
function repeat(name, interval, work) {
  const run = () => work().catch((error) => logger.error({ err: error, job: name }, 'A regular job failed'));
  timers.push(setInterval(run, interval));
  return run();
}

let isStopping = false;
async function stop(reason, exitCode = 0) {
  if (isStopping) return;
  isStopping = true;
  logger.info({ reason }, 'Stopping');
  setTimeout(() => process.exit(1), SHUTDOWN_LIMIT).unref();
  timers.forEach(clearInterval);
  // Also closes the HTTP server, after it has answered the open requests.
  await stopLiveUpdates();
  await closeDatabase();
  process.exit(exitCode);
}

process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
// After an unexpected error the state is unknown. Docker starts a fresh process.
process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Unexpected error');
  stop('unexpected error', 1);
});

await initializeDatabase();
if (config.demoLogin) await getDemoUser();

const httpServer = createServer(createApp());
startLiveUpdates(httpServer);
await repeat('delete old readings', HOUR, () => deleteReadingsOlderThan(config.retentionDays));
await repeat('refresh open dashboards', 10 * SECOND, refreshOpenDashboards);

httpServer.listen(config.port, () => logger.info({ port: config.port }, 'Sentinel AI API is running'));
