import { randomUUID } from 'node:crypto';
import pinoHttp from 'pino-http';
import { logger } from '../services/logger.js';
import { requestDuration } from '../services/metrics.js';

const pathOf = (url) => url.split('?')[0];
const isRoutine = (url) => /^\/(health|metrics)/.test(url);

// Logs every request with an ID that is also in the answer. The address is logged
// without its query, which can hold sign-in codes.
export const logRequests = pinoHttp({
  logger,
  genReqId(req, res) {
    const given = req.headers['x-request-id'];
    const id = /^[\w-]{8,64}$/.test(given || '') ? given : randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customAttributeKeys: { reqId: 'requestId' },
  quietReqLogger: true,
  autoLogging: { ignore: (req) => isRoutine(req.originalUrl || req.url) },
  customLogLevel(req, res, error) {
    if (error || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    // Each agent reports every few seconds, which would drown everything else.
    return pathOf(req.originalUrl).startsWith('/ingest') ? 'debug' : 'info';
  },
  customSuccessMessage: (req, res) => `${req.method} ${pathOf(req.originalUrl)} ${res.statusCode}`,
  customErrorMessage: (req, res) => `${req.method} ${pathOf(req.originalUrl)} ${res.statusCode}`,
  customProps: (req) => ({ userId: req.user?.id }),
  serializers: { req: () => undefined, res: () => undefined }
});

export function measureRequests(req, res, next) {
  const stopTimer = requestDuration.startTimer();
  res.on('finish', () => {
    // The route's pattern, not the address, or every server ID would be counted apart.
    const route = req.route ? `${req.baseUrl}${req.route.path}` : 'unknown';
    if (!isRoutine(req.originalUrl)) stopTimer({ method: req.method, route, status: res.statusCode });
  });
  next();
}
