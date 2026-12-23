import express from 'express';
import { createServer, deleteServer, findServerByKeyHash, replaceApiKey, saveReadings } from '../models/serverModel.js';
import {
  createApiKey,
  getDashboard,
  hashApiKey,
  parseIngestBody,
  parseScenario,
  parseServerInput
} from '../services/monitoringService.js';
import { assessRisk } from '../services/riskService.js';

const UUID_PATTERN = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MIN_INGEST_INTERVAL_MS = 1000;

// Express 4 does not catch rejected promises from handlers.
const handle = (handler) => (req, res, next) => handler(req, res, next).catch(next);
const fail = (res, status, message) => res.status(status).json({ success: false, message });

// Called by agents, authenticated with a server's API key.
export function createIngestRouter(onChange) {
  const router = express.Router();
  const lastIngestAt = new Map();

  router.post('/telemetry', handle(async (req, res) => {
    const [scheme, apiKey] = (req.headers.authorization || '').split(' ');
    const server = scheme === 'Bearer' && apiKey ? await findServerByKeyHash(hashApiKey(apiKey)) : null;
    if (!server) return fail(res, 401, 'Invalid API key');

    const now = Date.now();
    if (now - (lastIngestAt.get(server.id) || 0) < MIN_INGEST_INTERVAL_MS) {
      return fail(res, 429, 'Send at most one request per second');
    }
    lastIngestAt.set(server.id, now);

    const { host, readings, error } = parseIngestBody(req.body);
    if (error) return fail(res, 400, error);

    await saveReadings(server.id, host, readings);
    onChange(server.user_id);
    return res.status(202).json({ success: true, accepted: readings.length });
  }));

  return router;
}

// Called by the dashboard. The caller's identity is already verified, and every
// query is limited to servers that this user owns.
export function createDashboardRouter(onChange) {
  const router = express.Router();

  router.param('id', (_req, res, next, id) => (UUID_PATTERN.test(id) ? next() : fail(res, 404, 'Server not found')));

  router.get('/dashboard', handle(async (req, res) => res.json(await getDashboard(req.user.id))));

  router.get('/servers', handle(async (req, res) => res.json((await getDashboard(req.user.id)).servers)));

  router.get('/servers/:id', handle(async (req, res) => {
    const { servers } = await getDashboard(req.user.id);
    const server = servers.find((item) => item.id === req.params.id.toLowerCase());
    return server ? res.json(server) : fail(res, 404, 'Server not found');
  }));

  router.post('/servers', handle(async (req, res) => {
    const input = parseServerInput(req.body);
    if (input.error) return fail(res, 400, input.error);

    const apiKey = createApiKey();
    const server = await createServer({ ...input, userId: req.user.id, apiKeyHash: hashApiKey(apiKey) });
    onChange(req.user.id);
    // The only time the key is ever returned.
    return res.status(201).json({ success: true, server: { id: server.id, name: server.name }, apiKey });
  }));

  router.post('/servers/:id/rotate-key', handle(async (req, res) => {
    const apiKey = createApiKey();
    const found = await replaceApiKey(req.user.id, req.params.id, hashApiKey(apiKey));
    return found ? res.json({ success: true, apiKey }) : fail(res, 404, 'Server not found');
  }));

  router.delete('/servers/:id', handle(async (req, res) => {
    if (!(await deleteServer(req.user.id, req.params.id))) return fail(res, 404, 'Server not found');
    onChange(req.user.id);
    return res.json({ success: true });
  }));

  router.get('/summary', handle(async (req, res) => res.json((await getDashboard(req.user.id)).summary)));

  router.get('/alerts', handle(async (req, res) => res.json((await getDashboard(req.user.id)).alerts)));

  // Scores hypothetical metrics for the what-if panel; nothing is stored.
  router.post('/predict', (req, res) => {
    const { parsed, error } = parseScenario(req.body);
    return error ? fail(res, 400, error) : res.json(assessRisk(parsed));
  });

  return router;
}
