import pino from 'pino';
import { config } from '../config/env.js';

// One JSON object per line, so logs can be searched by field, such as requestId.
export const logger = pino({
  level: config.logLevel,
  base: undefined,
  timestamp: pino.stdTimeFunctions.isoTime,
  formatters: { level: (label) => ({ level: label }) }
});
