import { createHash, randomBytes } from 'crypto';
import { listServersWithReadings } from '../models/serverModel.js';
import { assessRisk } from './riskService.js';

const HISTORY_POINTS = 60;
// CPU is averaged over this many readings so a momentary spike is not an alert.
const CPU_SMOOTHING_POINTS = 6;
const MAX_READINGS_PER_REQUEST = 500;
const MAX_READING_AGE_SECONDS = 24 * 60 * 60;

export const OFFLINE_AFTER_SECONDS = Number(process.env.OFFLINE_AFTER_SECONDS || 40);

export function createApiKey() {
  return `sentinel_${randomBytes(32).toString('base64url')}`;
}

// Keys are long and random, so a fast hash is enough; only the hash is stored.
export function hashApiKey(apiKey) {
  return createHash('sha256').update(apiKey).digest('hex');
}

const READING_FIELDS = {
  ageSeconds: { min: 0, max: MAX_READING_AGE_SECONDS, required: true },
  cpu: { min: 0, max: 100, required: true },
  ram: { min: 0, max: 100, required: true },
  disk: { min: 0, max: 100, required: true },
  temperature: { min: -50, max: 150 },
  network: { min: 0, max: 1e9 },
  latency: { min: 0, max: 1e6 },
  processes: { min: 0, max: 1e7, integer: true },
  uptimeHours: { min: 0, max: 1e7 }
};

function parseFields(source, fields) {
  const parsed = {};
  for (const [key, rule] of Object.entries(fields)) {
    const value = source?.[key];
    if (value === undefined || value === null) {
      if (rule.required) return { error: `${key} is required` };
      parsed[key] = null;
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < rule.min || value > rule.max) {
      return { error: `${key} must be a number from ${rule.min} to ${rule.max}` };
    }
    if (rule.integer && !Number.isInteger(value)) return { error: `${key} must be a whole number` };
    parsed[key] = value;
  }
  return { parsed };
}

function optionalText(value) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null;
}

export function parseIngestBody(body) {
  const readings = body?.readings;
  if (!Array.isArray(readings) || !readings.length || readings.length > MAX_READINGS_PER_REQUEST) {
    return { error: `readings must be a list of 1 to ${MAX_READINGS_PER_REQUEST} items` };
  }

  const parsedReadings = [];
  for (const [index, reading] of readings.entries()) {
    const { parsed, error } = parseFields(reading, READING_FIELDS);
    if (error) return { error: `readings[${index}]: ${error}` };
    parsedReadings.push(parsed);
  }

  return {
    host: { hostname: optionalText(body.host?.hostname), os: optionalText(body.host?.os) },
    readings: parsedReadings
  };
}

export function parseScenario(body) {
  const { cpu, ram, disk, temperature } = READING_FIELDS;
  return parseFields(body, { cpu, ram, disk, temperature });
}

export function parseServerInput(body) {
  const name = optionalText(body?.name);
  if (!name || name.length > 60) return { error: 'Server name must be 1 to 60 characters' };
  return {
    name,
    role: (optionalText(body.role) || 'Application').slice(0, 40),
    environment: (optionalText(body.environment) || 'production').slice(0, 40)
  };
}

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
  if (silentSeconds > OFFLINE_AFTER_SECONDS) {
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
