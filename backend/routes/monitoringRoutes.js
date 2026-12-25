import express from 'express';
import { AppError } from '../middleware/errors.js';
import { createServer, deleteServer, findServerByKeyHash, replaceApiKey, saveReadings } from '../models/serverModel.js';
import { parse, scenarioInput, serverId, serverInput, telemetryInput } from '../schemas.js';
import { sendDashboard } from '../services/liveUpdates.js';
import { readingsReceived } from '../services/metrics.js';
import { createApiKey, getDashboard, hashApiKey } from '../services/monitoringService.js';
import { assessRisk } from '../services/riskService.js';

const MIN_INGEST_INTERVAL_MS = 1000;
const serverNotFound = () => new AppError(404, 'This server does not exist.');

// Called by agents, authenticated with a server's API key.
export const ingestRouter = express.Router();
const lastIngestAt = new Map();

ingestRouter.post('/telemetry', async (req, res) => {
  const [scheme, apiKey] = (req.headers.authorization || '').split(' ');
  const server = scheme === 'Bearer' && apiKey ? await findServerByKeyHash(hashApiKey(apiKey)) : null;
  if (!server) throw new AppError(401, 'Invalid API key');

  const now = Date.now();
  if (now - (lastIngestAt.get(server.id) || 0) < MIN_INGEST_INTERVAL_MS) {
    throw new AppError(429, 'Send at most one request per second');
  }
  lastIngestAt.set(server.id, now);

  const { host, readings } = parse(telemetryInput, req.body, { showField: true });
  await saveReadings(server.id, host, readings);
  readingsReceived.inc(readings.length);
  sendDashboard(server.user_id);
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
  const { id, name } = await createServer({ ...input, userId: req.user.id, apiKeyHash: hashApiKey(apiKey) });
  sendDashboard(req.user.id);
  // The only time the key is ever returned.
  res.status(201).json({ success: true, server: { id, name }, apiKey });
});

dashboardRouter.post('/servers/:id/rotate-key', async (req, res) => {
  const apiKey = createApiKey();
  if (!(await replaceApiKey(req.user.id, req.params.id, hashApiKey(apiKey)))) throw serverNotFound();
  res.json({ success: true, apiKey });
});

dashboardRouter.delete('/servers/:id', async (req, res) => {
  if (!(await deleteServer(req.user.id, req.params.id))) throw serverNotFound();
  sendDashboard(req.user.id);
  res.json({ success: true });
});

dashboardRouter.get('/summary', async (req, res) => res.json((await getDashboard(req.user.id)).summary));

dashboardRouter.get('/alerts', async (req, res) => res.json((await getDashboard(req.user.id)).alerts));

// Scores hypothetical readings for the what-if panel; nothing is stored.
dashboardRouter.post('/predict', (req, res) => res.json(assessRisk(parse(scenarioInput, req.body, { showField: true }))));
