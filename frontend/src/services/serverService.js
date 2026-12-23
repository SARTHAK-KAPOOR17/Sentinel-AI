import { requestJson } from './authService.js';

export const API_ORIGIN = import.meta.env.VITE_API_ORIGIN || 'http://localhost:5001';
const API_URL = `${API_ORIGIN}/api`;

export const fetchDashboard = () => requestJson(`${API_URL}/dashboard`);

export const addServer = (details) =>
  requestJson(`${API_URL}/servers`, { method: 'POST', body: JSON.stringify(details) });

export const replaceServerKey = (id) => requestJson(`${API_URL}/servers/${id}/rotate-key`, { method: 'POST' });

export const removeServer = (id) => requestJson(`${API_URL}/servers/${id}`, { method: 'DELETE' });

export const scoreScenario = (metrics) =>
  requestJson(`${API_URL}/predict`, { method: 'POST', body: JSON.stringify(metrics) });
