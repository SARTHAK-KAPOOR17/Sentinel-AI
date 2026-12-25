import { API_ORIGIN } from './apiOrigin.js';

const AUTH_URL = `${API_ORIGIN}/auth`;
const API_URL = `${API_ORIGIN}/api`;
const TOKEN_STORAGE_KEY = 'sentinel_jwt';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function getAuthHeaders() {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
      ...(options.headers || {})
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || `Request failed with ${response.status}`);
  }

  return data;
}

export async function fetchCurrentUser() {
  try {
    const response = await requestJson(`${API_URL}/me`);
    return response;
  } catch (error) {
    const message = String(error.message || '').toLowerCase();
    if (message.includes('unauthorized') || message.includes('401') || message.includes('invalid token') || message.includes('token')) {
      clearStoredToken();
      return { user: null };
    }
    throw error;
  }
}

export async function loginWithJwt({ email, password }) {
  const data = await requestJson(`${AUTH_URL}/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });

  setStoredToken(data.token);
  return data;
}

export async function signupWithJwt({ name, email, password }) {
  const data = await requestJson(`${AUTH_URL}/signup`, {
    method: 'POST',
    body: JSON.stringify({ name, email, password })
  });

  setStoredToken(data.token);
  return data;
}

// Which of demo, google and github this site offers. Email sign-in always works.
export function getSignInOptions() {
  return requestJson(`${AUTH_URL}/options`).catch(() => ({}));
}

export async function loginToDemo() {
  const data = await requestJson(`${AUTH_URL}/demo`, { method: 'POST' });
  setStoredToken(data.token);
  return data;
}

export function logout() {
  clearStoredToken();
  return requestJson(`${AUTH_URL}/logout`, {
    method: 'POST'
  });
}

async function startOAuthLogin(provider) {
  try {
    const response = await fetch(`${API_ORIGIN}/health`, { credentials: 'include' });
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
