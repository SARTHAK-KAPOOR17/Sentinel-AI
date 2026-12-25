import { createHash } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { countUse, forget, uncountUse } from '../services/cache.js';
import { AppError } from './errors.js';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

// Counts in the cache, so that a limit holds for all backends together. Keys are
// hashed: they can be long, and some contain an email address.
class SharedCounter {
  constructor(name) {
    this.prefix = `limit:${name}:`;
  }
  init({ windowMs }) {
    this.period = windowMs;
  }
  keyFor(key) {
    return this.prefix + createHash('sha256').update(key).digest('base64url');
  }
  async increment(key) {
    const { count, remaining } = await countUse(this.keyFor(key), this.period);
    return { totalHits: count, resetTime: new Date(Date.now() + remaining) };
  }
  decrement(key) {
    return uncountUse(this.keyFor(key));
  }
  resetKey(key) {
    return forget(this.keyFor(key));
  }
}

// Allows a number of requests per period. Unless `by` says otherwise, each address
// is counted on its own. With `onlyFailures`, requests that succeed do not count.
export function limitRequests({ name, max, period = MINUTE, by, skip, onlyFailures = false, message = 'Too many requests. Wait a minute and try again.' }) {
  return rateLimit({
    store: new SharedCounter(name),
    limit: max,
    windowMs: period,
    keyGenerator: by,
    skip,
    skipSuccessfulRequests: onlyFailures,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, message))
  });
}
