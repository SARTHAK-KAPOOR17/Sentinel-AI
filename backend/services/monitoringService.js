import { createHash, randomBytes } from 'crypto';
import { config } from '../config/env.js';
import { findServerByKeyHash, listServersWithReadings } from '../models/serverModel.js';
import { assessRisk } from './riskService.js';

const HISTORY_POINTS = 60;
// CPU is averaged over this many readings so a momentary spike is not an alert.
const CPU_SMOOTHING_POINTS = 6;

// Only the hash of a key is stored. A key is 256 random bits, which nobody can
// guess, so a fast hash is enough. Passwords are different: people choose them.
const hash = (key) => createHash('sha256').update(key).digest('hex');

export function createApiKey() {
  const key = `sentinel_${randomBytes(32).toString('base64url')}`;
  return { key, keyHash: hash(key) };
}

export const findServerByApiKey = (key) => findServerByKeyHash(hash(key));

function describeServer(row, now) {
  const { readings, last_seen_at: lastSeenAt, created_at: createdAt, ...details } = row;
  const base = { ...details, lastSeen: lastSeenAt, createdAt };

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

  const { recorded_at: _recordedAt, uptime_hours: uptimeHours, ...latest } = readings.at(-1);
  const recentCpu = readings.slice(-CPU_SMOOTHING_POINTS).map((reading) => reading.cpu);
  const averageCpu = recentCpu.reduce((sum, value) => sum + value, 0) / recentCpu.length;
  const server = {
    ...base,
    ...latest,
    uptimeHours,
    ...assessRisk({ ...latest, cpu: averageCpu }),
    history: readings.map(({ recorded_at: time, uptime_hours: _uptime, ...reading }) => ({ time, ...reading }))
  };

  const silentSeconds = Math.round((now - new Date(lastSeenAt).getTime()) / 1000);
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
  const rows = await listServersWithReadings(userId, HISTORY_POINTS);
  const now = Date.now();
  const servers = rows.map((row) => describeServer(row, now));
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
