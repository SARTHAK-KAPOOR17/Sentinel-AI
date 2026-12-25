import rateLimit from 'express-rate-limit';
import { AppError } from './errors.js';

export const SECOND = 1000;
export const MINUTE = 60 * SECOND;
export const HOUR = 60 * MINUTE;

// Allows a number of requests per period. Unless `by` says otherwise, each address
// is counted on its own. With `onlyFailures`, requests that succeed do not count.
export function limitRequests({ max, period = MINUTE, by, skip, onlyFailures = false, message = 'Too many requests. Wait a minute and try again.' }) {
  return rateLimit({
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
