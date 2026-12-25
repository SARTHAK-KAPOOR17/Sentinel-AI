import { config } from '../config/env.js';
import { AppError } from '../middleware/errors.js';
import { createServer, findServerByName, replaceApiKey } from '../models/serverModel.js';
import { createDemoUser, findUserByEmail } from '../models/userModel.js';
import { createApiKey, forgetServer, hashApiKey } from './monitoringService.js';

const DEMO_EMAIL = 'demo@sentinel.local';

export const isDemoEnabled = () => config.demoLogin;

// The demo is an account of its own, so visitors see only the servers added
// for them. It has no password: the demo button is the only way in.
export async function getDemoUser() {
  const user = (await findUserByEmail(DEMO_EMAIL)) || (await createDemoUser('Demo visitor', DEMO_EMAIL));
  if (user.role !== 'demo') {
    throw new Error(`${DEMO_EMAIL} belongs to a normal account, so it cannot be used for the demo.`);
  }
  const { password: _password, ...publicUser } = user;
  return publicUser;
}

// Returns the server's new API key. Running it again for the same name replaces the key.
export async function addDemoServer({ name, role = 'Application', environment = 'production' }) {
  const { id: userId } = await getDemoUser();
  const apiKey = createApiKey();
  const existing = await findServerByName(userId, name);
  if (existing) {
    await forgetServer(await replaceApiKey(userId, existing.id, hashApiKey(apiKey)));
  } else {
    await forgetServer(await createServer({ userId, name, role, environment, apiKeyHash: hashApiKey(apiKey) }));
  }
  return apiKey;
}

export function readOnlyForDemo(req, _res, next) {
  // The what-if test is a POST but stores nothing.
  if (req.user.role !== 'demo' || req.method === 'GET' || req.path === '/predict') {
    return next();
  }
  return next(new AppError(403, 'The demo is read-only. Create an account to add your own servers.'));
}
