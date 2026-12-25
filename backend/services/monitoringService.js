import { createHash, randomBytes } from 'crypto';
import { config } from '../config/env.js';
import { findServerByKeyHash, listServers } from '../models/serverModel.js';
import { cached, forget } from './cache.js';
import { getRecentReadings } from './recentReadings.js';
import { assessRisk } from './riskService.js';

// Changes clear these at once. The limit is for the rare case that a change
// happens in the same instant as a value is being loaded.
const REMEMBER = 60_000;
// CPU is averaged over this many readings so a momentary spike is not an alert.
const CPU_SMOOTHING_POINTS = 6;

// Only the hash of a key is stored. A key is 256 random bits, which nobody can
// guess, so a fast hash is enough. Passwords are different: people choose them.
const hash = (key) => createHash('sha256').update(key).digest('hex');

export function createApiKey() {
  const key = `sentinel_${randomBytes(32).toString('base64url')}`;
  return { key, keyHash: hash(key) };
}

const listOf = (userId) => `servers:${userId}`;
const serverWith = (keyHash) => `server-by-key:${keyHash}`;

// Called for every reading that arrives, so the answer is remembered.
export function findServerByApiKey(key) {
  const keyHash = hash(key);
  return cached(serverWith(keyHash), REMEMBER, () => findServerByKeyHash(keyHash));
}

// To be called after a server was added, changed or deleted.
export const forgetServer = ({ user_id: userId, api_key_hash: keyHash }) => forget(listOf(userId), serverWith(keyHash));

function describeServer(row, readings, now) {
  const { user_id: _userId, last_seen_at: lastSeenAt, created_at: createdAt, ...details } = row;
  const base = { ...details, lastSeen: readings.at(-1)?.time ?? lastSeenAt, createdAt };

  if (!readings.length) {
    return {
      ...base,
      status: 'Pending',
      risk: null,
      healthScore: null,
      cause: 'No data received yet',
      recommendation: 'Start the agent on this machine.',
      factors: [],
      history: []
    };
  }

  const { time: _time, ...latest } = readings.at(-1);
  const recentCpu = readings.slice(-CPU_SMOOTHING_POINTS).map((reading) => reading.cpu);
  const averageCpu = recentCpu.reduce((sum, value) => sum + value, 0) / recentCpu.length;
  const server = {
    ...base,
    ...latest,
    ...assessRisk({ ...latest, cpu: averageCpu }),
    history: readings.map(({ uptimeHours: _uptimeHours, ...reading }) => reading)
  };

  const silentSeconds = Math.round((now - new Date(base.lastSeen).getTime()) / 1000);
  if (silentSeconds > config.offlineAfterSeconds) {
    // The last reading says nothing about the present, so no score is given.
    return {
      ...server,
      status: 'Offline',
      risk: null,
      healthScore: null,
      cause: 'The agent stopped reporting',
      recommendation: 'Check that the machine is on, connected, and running the agent.',
      factors: []
    };
  }
  return server;
}

function summarize(servers) {
  const count = (status) => servers.filter((server) => server.status === status).length;
  const scored = servers.filter((server) => server.healthScore !== null);
  return {
    totalServers: servers.length,
    healthy: count('Healthy'),
    warning: count('Warning'),
    critical: count('Critical'),
    offline: count('Offline'),
    pending: count('Pending'),
    averageHealth: scored.length
      ? Math.round(scored.reduce((sum, server) => sum + server.healthScore, 0) / scored.length)
      : null
  };
}

export async function getDashboard(userId) {
  const rows = await cached(listOf(userId), REMEMBER, () => listServers(userId));
  const readings = await getRecentReadings(rows.map(({ id }) => id));
  const now = Date.now();
  const servers = rows.map((row) => describeServer(row, readings.get(row.id), now));
  const alerts = servers
    .filter((server) => ['Offline', 'Critical', 'Warning'].includes(server.status))
    .map((server) => ({
      id: server.id,
      server: server.name,
      level: server.status === 'Warning' ? 'warning' : 'critical',
      message: server.cause,
      detail: server.recommendation
    }));
  return { servers, alerts, summary: summarize(servers) };
}
