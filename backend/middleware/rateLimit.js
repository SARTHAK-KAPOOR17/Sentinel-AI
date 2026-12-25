import { countUse } from '../services/cache.js';
import { AppError } from './errors.js';

// Allows a number of requests per period, counted in the cache so that the limit
// holds across all backends. By default each address is counted on its own.
export function limitRequests({ name, max, seconds, by = (req) => req.ip, message = 'Too many requests. Wait a minute and try again.' }) {
  return async (req, res, next) => {
    const count = await countUse(`limit:${name}:${by(req)}`, seconds);
    res.set({ 'RateLimit-Limit': max, 'RateLimit-Remaining': Math.max(0, max - count) });
    if (count > max) {
      res.set('Retry-After', seconds);
      throw new AppError(429, message);
    }
    next();
  };
}
