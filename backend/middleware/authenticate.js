import { findSessionUser } from '../services/sessionService.js';
import { AppError } from './errors.js';

export async function authenticate(req, _res, next) {
  req.user = await findSessionUser(req);
  next(req.user ? undefined : new AppError(401, 'Sign in to continue.'));
}
