import { createServer } from 'node:http';
import { createApp } from './app.js';
import { closeDatabase, initializeDatabase } from './config/db.js';
import { config } from './config/env.js';
import { deleteAlertsOlderThan } from './models/alertModel.js';
import { deleteReadingsOlderThan } from './models/serverModel.js';
import { checkSilentServers, sendAlertEmails } from './services/alertService.js';
import { closeCache, connectCache, isFirst } from './services/cache.js';
import { getDemoUser } from './services/demoService.js';
import { announceChange, refreshOpenPages, startLiveUpdates, stopLiveUpdates } from './services/liveUpdates.js';
import { logger } from './services/logger.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
// Docker stops the process by force after 10 seconds, so finish before that.
const SHUTDOWN_LIMIT = 8 * SECOND;
const KEEP_ALERTS_DAYS = 365;

const timers = [];
function repeat(name, interval, work) {
  const run = async () => work().catch((error) => logger.error({ err: error, job: name }, 'A regular job failed'));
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
  await closeCache();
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
connectCache();
if (config.demoLogin) await getDemoUser();

const httpServer = createServer(createApp());
await startLiveUpdates(httpServer);
await repeat('delete old data', HOUR, async () => {
  // With several backends, only the first one each hour does this.
  if (!(await isFirst('job:delete-old-data', HOUR - MINUTE))) return;
  await deleteReadingsOlderThan(config.retentionDays);
  await deleteAlertsOlderThan(KEEP_ALERTS_DAYS);
});
await repeat('look for silent servers', MINUTE, async () => {
  // While this app was down, no server could report. So give them time to do it.
  if (process.uptime() < config.offlineAlertAfterSeconds) return;
  for (const userId of await checkSilentServers()) await announceChange(userId);
});
await repeat('send alert emails', 20 * SECOND, sendAlertEmails);
await repeat('refresh open pages', 10 * SECOND, refreshOpenPages);

httpServer.listen(config.port, () => logger.info({ port: config.port, version: config.version }, 'Sentinel AI is running'));
