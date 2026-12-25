import express from 'express';
import { AppError } from '../middleware/errors.js';
import { limitRequests, SECOND } from '../middleware/rateLimit.js';
import { createServer, deleteServer, replaceApiKey, saveReadings } from '../models/serverModel.js';
import { parse, scenarioInput, serverId, serverInput, telemetryInput } from '../schemas.js';
import { sendDashboard } from '../services/liveUpdates.js';
import { readingsReceived } from '../services/metrics.js';
import { createApiKey, findServerByApiKey, getDashboard } from '../services/monitoringService.js';
import { assessRisk } from '../services/riskService.js';

const serverNotFound = () => new AppError(404, 'This server does not exist.');

// Called by agents, authenticated with a server's API key.
export const ingestRouter = express.Router();

async function findSender(req, _res, next) {
  const [scheme, key] = (req.headers.authorization || '').split(' ');
  req.server = scheme === 'Bearer' && key ? await findServerByApiKey(key) : null;
  next();
}
// Only wrong keys count here, so any number of servers can share one address.
const limitWrongKeys = limitRequests({ max: 30, skip: (req) => Boolean(req.server) });
const refuseWrongKeys = (req, _res, next) => next(req.server ? undefined : new AppError(401, 'Invalid API key'));
const limitPerServer = limitRequests({
  max: 1,
  period: SECOND,
  by: (req) => req.server.id,
  message: 'Send at most one request per second'
});

ingestRouter.post('/telemetry', findSender, limitWrongKeys, refuseWrongKeys, limitPerServer, async (req, res) => {
  const { host, readings } = parse(telemetryInput, req.body, { showField: true });
  await saveReadings(req.server.id, host, readings);
  readingsReceived.inc(readings.length);
  sendDashboard(req.server.user_id);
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
  const { key: apiKey, keyHash } = createApiKey();
  const { id, name } = await createServer({ ...input, userId: req.user.id, apiKeyHash: keyHash });
  sendDashboard(req.user.id);
  // The only time the key is ever returned.
  res.status(201).json({ success: true, server: { id, name }, apiKey });
});

dashboardRouter.post('/servers/:id/rotate-key', async (req, res) => {
  const { key: apiKey, keyHash } = createApiKey();
  if (!(await replaceApiKey(req.user.id, req.params.id, keyHash))) throw serverNotFound();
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
