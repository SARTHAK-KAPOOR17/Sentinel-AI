import { config } from '../config/env.js';
import { AppError } from './errors.js';

// Browsers name the website that a request comes from. The dashboard and the API
// share one address, so any other website is trying to act in a user's name.
export function isSameSite(req) {
  const { origin, host } = req.headers;
  if (!origin || origin === config.frontendOrigin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function refuseOtherSites(req, _res, next) {
  const changesNothing = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  return changesNothing || isSameSite(req) ? next() : next(new AppError(403, 'This request came from another website.'));
}
