import { API_ORIGIN } from './apiOrigin.js';

const AUTH_URL = `${API_ORIGIN}/auth`;

// Sessions are cookies now. Removes the token that older versions kept here.
localStorage.removeItem('sentinel_jwt');

export async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Request failed with ${response.status}`);
  }

  return data;
}

export const fetchCurrentUser = () => requestJson(`${AUTH_URL}/me`);

export const loginWithJwt = ({ email, password }) =>
  requestJson(`${AUTH_URL}/login`, { method: 'POST', body: JSON.stringify({ email, password }) });

export const signupWithJwt = ({ name, email, password }) =>
  requestJson(`${AUTH_URL}/signup`, { method: 'POST', body: JSON.stringify({ name, email, password }) });

// Which of demo, google and github this site offers. Email sign-in always works.
export function getSignInOptions() {
  return requestJson(`${AUTH_URL}/options`).catch(() => ({}));
}

export const loginToDemo = () => requestJson(`${AUTH_URL}/demo`, { method: 'POST' });

export const logout = () => requestJson(`${AUTH_URL}/logout`, { method: 'POST' });

async function startOAuthLogin(provider) {
  try {
    const response = await fetch(`${API_ORIGIN}/health`);
    if (!response.ok) throw new Error();
  } catch (error) {
    throw new Error('The sign-in service is not running. Start the project with "npm run dev" and try again.', { cause: error });
  }

  window.location.assign(`${AUTH_URL}/${provider}`);
}

export function googleLogin() {
  return startOAuthLogin('google');
}

export function githubLogin() {
  return startOAuthLogin('github');
}
