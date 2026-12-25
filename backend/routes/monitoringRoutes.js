import express from 'express';
import { AppError } from '../middleware/errors.js';
import { limitRequests } from '../middleware/rateLimit.js';
import { createServer, deleteServer, replaceApiKey, saveReadings } from '../models/serverModel.js';
import { parse, scenarioInput, serverId, serverInput, telemetryInput } from '../schemas.js';
import { claim } from '../services/cache.js';
import { announceChange } from '../services/liveUpdates.js';
import { readingsReceived } from '../services/metrics.js';
import { createApiKey, findServerByApiKey, forgetServer, getDashboard, hashApiKey } from '../services/monitoringService.js';
import { rememberReadings } from '../services/recentReadings.js';
import { assessRisk } from '../services/riskService.js';

const MIN_INGEST_INTERVAL_MS = 1000;
const FOREIGN_KEY_VIOLATION = '23503';
const serverNotFound = () => new AppError(404, 'This server does not exist.');

// Called by agents, authenticated with a server's API key.
export const ingestRouter = express.Router();
const countWrongKeys = limitRequests({ name: 'wrong-key', max: 30, seconds: 60 });
const invalidKey = () => new AppError(401, 'Invalid API key');

ingestRouter.post('/telemetry', async (req, res) => {
  const [scheme, apiKey] = (req.headers.authorization || '').split(' ');
  const server = scheme === 'Bearer' && apiKey ? await findServerByApiKey(apiKey) : null;
  if (!server) {
    // Only wrong keys count, so an office with many servers behind one address is fine.
    await countWrongKeys(req, res, () => {});
    throw invalidKey();
  }
  if (!(await claim(`ingest:${server.id}`, MIN_INGEST_INTERVAL_MS))) throw new AppError(429, 'Send at most one request per second');

  const input = parse(telemetryInput, req.body, { showField: true });
  const receivedAt = new Date();
  const readings = input.readings.map(({ ageSeconds, ...values }) => ({
    time: new Date(receivedAt - ageSeconds * 1000).toISOString(),
    ...values
  }));
  try {
    await saveReadings(server.id, { host: input.host, readings, receivedAt });
  } catch (error) {
    // The server was deleted a moment ago, and its key was still remembered.
    if (error.code !== FOREIGN_KEY_VIOLATION) throw error;
    await forgetServer({ ...server, api_key_hash: hashApiKey(apiKey) });
    throw invalidKey();
  }
  await rememberReadings(server.id, readings);
  const { hostname, os } = input.host;
  if ((hostname && hostname !== server.hostname) || (os && os !== server.os)) {
    await forgetServer({ ...server, api_key_hash: hashApiKey(apiKey) });
  }
  readingsReceived.inc(readings.length);
  announceChange(server.user_id);
  res.status(202).json({ success: true, accepted: readings.length });
});

// Called by the dashboard. The caller's identity is already verified, and every
// query is limited to servers that this user owns.
export const dashboardRouter = express.Router();

dashboardRouter.param('id', (req, _res, next, id) => {
  if (!serverId.safeParse(id).success) return next(serverNotFound());
  req.params.id = id.toLowerCase();
  return next();
});

dashboardRouter.get('/me', (req, res) => res.json({ success: true, user: req.user }));

dashboardRouter.get('/dashboard', async (req, res) => res.json(await getDashboard(req.user.id)));

dashboardRouter.get('/servers', async (req, res) => res.json((await getDashboard(req.user.id)).servers));

dashboardRouter.get('/servers/:id', async (req, res) => {
  const { servers } = await getDashboard(req.user.id);
  const server = servers.find(({ id }) => id === req.params.id);
  if (!server) throw serverNotFound();
  res.json(server);
});

dashboardRouter.post('/servers', async (req, res) => {
  const input = parse(serverInput, req.body);
  const apiKey = createApiKey();
  const server = await createServer({ ...input, userId: req.user.id, apiKeyHash: hashApiKey(apiKey) });
  await forgetServer(server);
  announceChange(req.user.id);
  // The only time the key is ever returned.
  res.status(201).json({ success: true, server: { id: server.id, name: server.name }, apiKey });
});

dashboardRouter.post('/servers/:id/rotate-key', async (req, res) => {
  const apiKey = createApiKey();
  const before = await replaceApiKey(req.user.id, req.params.id, hashApiKey(apiKey));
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

dashboardRouter.get('/summary', async (req, res) => res.json((await getDashboard(req.user.id)).summary));

dashboardRouter.get('/alerts', async (req, res) => res.json((await getDashboard(req.user.id)).alerts));

// Scores hypothetical readings for the what-if panel; nothing is stored.
dashboardRouter.post('/predict', (req, res) => res.json(assessRisk(parse(scenarioInput, req.body, { showField: true }))));
