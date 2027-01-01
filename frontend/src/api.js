export const SOURCE_URL = 'https://github.com/SARTHAK-KAPOOR17/Sentinel-AI';

// Every request that the pages send. The session is a cookie, so the browser takes
// care of it.
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function send(method, path, body) {
  let response;
  try {
    response = await fetch(path, {
      method,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
    });
  } catch {
    throw new ApiError(0, 'Sentinel cannot be reached. Check your connection and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.message || 'Something went wrong. Please try again.');
  return data;
}
const get = (path) => send('GET', path);

export const getUser = async () => (await get('/auth/me')).user;
export const getOptions = () => get('/auth/options');
export const getDemo = () => get('/api/demo');

export const signIn = async (input) => (await send('POST', '/auth/login', input)).user;
export const signUp = async (input) => (await send('POST', '/auth/signup', input)).user;
export const openDemo = async () => (await send('POST', '/auth/demo')).user;
export const signOut = () => send('POST', '/auth/logout');
export const forgotPassword = (input) => send('POST', '/auth/forgot-password', input);
export const resetPassword = async (input) => (await send('POST', '/auth/reset-password', input)).user;
export const verifyEmail = (secret) => send('POST', '/auth/verify-email', { secret });

export const changeAccount = async (changes) => (await send('PATCH', '/api/account', changes)).user;
export const changePassword = (input) => send('POST', '/api/account/password', input);
export const sendVerification = () => send('POST', '/api/account/verification');
export const signOutElsewhere = () => send('POST', '/api/account/sign-out-everywhere');
export const deleteAccount = (input) => send('DELETE', '/api/account', input);

export const getServers = () => get('/api/servers');
export const getActivity = () => get('/api/activity');
export const getHistory = (id, range) => get(`/api/servers/${id}/history?range=${range}`);
export const getReplay = (from) => get(`/api/replay?from=${encodeURIComponent(from)}`);
export const getWhatIf = (id, extra) => get(`/api/servers/${id}/what-if?${new URLSearchParams(extra)}`);
export const addServer = async (input) => {
  const { server, apiKey } = await send('POST', '/api/servers', input);
  return { ...server, apiKey };
};
export const changeServer = (id, changes) => send('PATCH', `/api/servers/${id}`, changes);
export const replaceKey = async (id) => (await send('POST', `/api/servers/${id}/rotate-key`)).apiKey;
export const deleteServer = (id) => send('DELETE', `/api/servers/${id}`);

export const getAlerts = (filter) => {
  const given = Object.entries(filter).filter(([, value]) => value !== undefined);
  return get(`/api/alerts?${new URLSearchParams(given)}`);
};
