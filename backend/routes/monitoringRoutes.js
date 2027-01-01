import express from 'express';
import { AppError } from '../middleware/errors.js';
import { limitRequests, SECOND } from '../middleware/rateLimit.js';
import { createServer, deleteServer, replaceApiKey, saveReadings, updateServer } from '../models/serverModel.js';
import { alertFilter, extraLoadInput, historyInput, parse, replayInput, serverChanges, serverId, serverInput, telemetryInput } from '../schemas.js';
import { listAlerts, restartAlerts, updateAlerts } from '../services/alertService.js';
import { cached } from '../services/cache.js';
import { getDemoUser, isDemoEnabled } from '../services/demoService.js';
import { getActivity, getHistory } from '../services/historyService.js';
import { announceChange } from '../services/liveUpdates.js';
import { readingsReceived } from '../services/metrics.js';
import {
  createApiKey,
  findOwnServer,
  findServerByApiKey,
  forgetServer,
  getServer,
  getServers,
  listOwnServers
} from '../services/monitoringService.js';
import { getRecentReadings, rememberReadings } from '../services/recentReadings.js';
import { getReplay } from '../services/replayService.js';
import { assessExtraLoad } from '../services/riskService.js';

const FOREIGN_KEY_VIOLATION = '23503';
const serverNotFound = () => new AppError(404, 'This server does not exist.');

// Called by agents, authenticated with a server's API key.
export const ingestRouter = express.Router();

async function findSender(req, _res, next) {
  const [scheme, key] = (req.headers.authorization || '').split(' ');
  req.server = scheme === 'Bearer' && key ? await findServerByApiKey(key) : null;
  next();
}
// Only wrong keys count here, so any number of servers can share one address.
const limitWrongKeys = limitRequests({ name: 'wrong-key', max: 30, skip: (req) => Boolean(req.server) });
const wrongKey = () => new AppError(401, 'Invalid API key');
const refuseWrongKeys = (req, _res, next) => next(req.server ? undefined : wrongKey());
const limitPerServer = limitRequests({
  name: 'server',
  max: 1,
  period: SECOND,
  by: (req) => req.server.id,
  message: 'Send at most one request per second'
});

ingestRouter.post('/telemetry', findSender, limitWrongKeys, refuseWrongKeys, limitPerServer, async (req, res) => {
  const { server } = req;
  const { host, readings: received } = parse(telemetryInput, req.body, { showField: true });
  const receivedAt = new Date();
  const readings = received.map(({ ageSeconds, ...values }) => ({
    time: new Date(receivedAt - ageSeconds * SECOND).toISOString(),
    ...values
  }));
  try {
    await saveReadings(server.id, { host, readings, receivedAt });
  } catch (error) {
    // The server was deleted a moment ago, while its key was still remembered.
    if (error.code !== FOREIGN_KEY_VIOLATION) throw error;
    await forgetServer(server);
    throw wrongKey();
  }
  await rememberReadings(server.id, readings);
  const isRenamed = (host.hostname && host.hostname !== server.hostname) || (host.os && host.os !== server.os);
  if (isRenamed) await forgetServer(server);
  readingsReceived.inc(readings.length);
  try {
    await updateAlerts(server, (await getRecentReadings([server.id])).get(server.id));
  } catch (error) {
    // The readings are saved. After an error, the agent would send them once more.
    req.log.error({ err: error }, 'Unable to update the alerts');
  }
  announceChange(server.user_id, server.id);
  res.status(202).json({ success: true, accepted: readings.length });
});

// What visitors see before they sign in: the servers of the public demo.
export async function showDemo(_req, res) {
  if (!isDemoEnabled()) throw new AppError(404, 'The demo is not available.');
  const { id } = await cached('demo-user', 60 * SECOND, getDemoUser);
  res.json({ servers: await getServers(id), activity: await getActivity(id, await listOwnServers(id)) });
}

// Called by the pages. The caller's identity is already verified, and every query is
// limited to servers that this user owns.
export const dashboardRouter = express.Router();

dashboardRouter.param('id', (req, _res, next, id) => {
  if (!serverId.safeParse(id).success) return next(serverNotFound());
  req.params.id = id.toLowerCase();
  return next();
});

dashboardRouter.get('/servers', async (req, res) => res.json(await getServers(req.user.id)));

dashboardRouter.get('/activity', async (req, res) => res.json(await getActivity(req.user.id, await listOwnServers(req.user.id))));

// What all servers looked like in the two hours after a moment.
dashboardRouter.get('/replay', async (req, res) => {
  const { from } = parse(replayInput, req.query);
  res.json(await getReplay(req.user.id, await listOwnServers(req.user.id), from));
});

dashboardRouter.get('/servers/:id', async (req, res) => {
  const server = await getServer(req.user.id, req.params.id);
  if (!server) throw serverNotFound();
  res.json(server);
});

dashboardRouter.post('/servers', async (req, res) => {
  const input = parse(serverInput, req.body);
  const { key: apiKey, keyHash } = createApiKey();
  const server = await createServer({ ...input, userId: req.user.id, apiKeyHash: keyHash });
  await forgetServer(server);
  announceChange(req.user.id);
  // The only time the key is ever returned.
  res.status(201).json({ success: true, server: { id: server.id, name: server.name }, apiKey });
});

dashboardRouter.patch('/servers/:id', async (req, res) => {
  const changes = parse(serverChanges, req.body);
  const server = await findOwnServer(req.user.id, req.params.id);
  const changed = server && (await updateServer(req.user.id, server.id, changes));
  if (!changed) throw serverNotFound();
  await forgetServer(changed);
  await restartAlerts(server, changes);
  announceChange(req.user.id);
  res.json({ success: true });
});

dashboardRouter.get('/servers/:id/history', async (req, res) => {
  const { range } = parse(historyInput, req.query);
  const server = await findOwnServer(req.user.id, req.params.id);
  if (!server) throw serverNotFound();
  res.json(await getHistory(server, range));
});

// Answers "what if it had more to do?". It only calculates, so the demo can use it too.
dashboardRouter.get('/servers/:id/what-if', async (req, res) => {
  const extra = parse(extraLoadInput, req.query, { showField: true });
  const server = await getServer(req.user.id, req.params.id);
  if (!server) throw serverNotFound();
  if (server.risk === null) throw new AppError(409, 'This server is not reporting at the moment.');
  res.json(assessExtraLoad(server, extra));
});

dashboardRouter.post('/servers/:id/rotate-key', async (req, res) => {
  const { key: apiKey, keyHash } = createApiKey();
  const before = await replaceApiKey(req.user.id, req.params.id, keyHash);
  if (!before) throw serverNotFound();
  await forgetServer(before);
  res.json({ success: true, apiKey });
});

dashboardRouter.delete('/servers/:id', async (req, res) => {
  const deleted = await deleteServer(req.user.id, req.params.id);
  if (!deleted) throw serverNotFound();
  await forgetServer(deleted);
  announceChange(req.user.id);
  res.json({ success: true });
});

dashboardRouter.get('/alerts', async (req, res) => res.json(await listAlerts(req.user.id, parse(alertFilter, req.query))));
