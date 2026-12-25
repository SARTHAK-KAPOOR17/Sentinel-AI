import { config } from '../config/env.js';
import { findWorstMinutes, listRecentReadings, measureSilence, summarizeReadings } from '../models/serverModel.js';
import { cached } from './cache.js';
import { assessRisk, ownLimitsOf } from './riskService.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// A long period has hundreds of thousands of readings. So it is cut into equal
// steps, and each step becomes one point with its average and its highest value.
export const RANGES = {
  '1h': { length: HOUR, step: MINUTE, remember: 15 * SECOND },
  '24h': { length: DAY, step: 10 * MINUTE, remember: MINUTE },
  '7d': { length: 7 * DAY, step: HOUR, remember: 5 * MINUTE },
  '30d': { length: 30 * DAY, step: 4 * HOUR, remember: 15 * MINUTE }
};

// The newest readings themselves, about ten minutes, for charts that move along with
// each new one.
const LIVE_READINGS = 60;
function getLiveReadings({ id }) {
  return cached(`history:${id}:live`, 5 * SECOND, async () => {
    const readings = await listRecentReadings([id], LIVE_READINGS);
    return { range: 'live', points: readings.get(id) ?? [] };
  });
}

// The share of the period in which the server was reporting, from 0 to 1.
async function measureAvailability(server, start, now) {
  if (!server.last_seen_at) return null;
  const since = Math.max(start, new Date(server.created_at).getTime());
  const { first, last, silence } = await measureSilence(server.id, new Date(since), config.offlineAfterSeconds);
  if (!first) return 0;
  // The time before the first reading and after the last one can be silent too.
  const edges = [new Date(first).getTime() - since, now - new Date(last).getTime()];
  const silentEdges = edges.filter((gap) => gap > config.offlineAfterSeconds * SECOND);
  const silent = silentEdges.reduce((sum, gap) => sum + gap, silence * SECOND);
  return Math.min(1, Math.max(0, 1 - silent / Math.max(1, now - since)));
}

// The steps of a period that ends with the current one.
const startOf = ({ length, step }, now) => Math.ceil(now / step) * step - length;

export function getHistory(server, range) {
  if (range === 'live') return getLiveReadings(server);
  const { length, step, remember } = RANGES[range];
  return cached(`history:${server.id}:${range}`, remember, async () => {
    const now = Date.now();
    const start = startOf(RANGES[range], now);
    const [rows, availability] = await Promise.all([
      summarizeReadings(server.id, new Date(start), step / SECOND),
      measureAvailability(server, start, now)
    ]);
    const measured = new Map(rows.map(({ time, ...values }) => [new Date(time).getTime(), values]));
    // Steps without a reading are listed too. So a chart shows a break there, and
    // not a line that was never measured.
    const points = Array.from({ length: length / step }, (_, index) => {
      const time = start + index * step;
      return { time: new Date(time).toISOString(), ...measured.get(time) };
    });
    return { range, stepSeconds: step / SECOND, availability, points };
  });
}

// The last 24 hours of all servers in one small answer, for the strips on the
// overview. Each step shows its worst minute, so that a problem of a few minutes is
// not averaged away. Levels: 0 is fine, 1 a warning, 2 critical, null no reading.
const LEVELS = { Healthy: 0, Warning: 1, Critical: 2 };

export function getActivity(userId, servers) {
  const { length, step, remember } = RANGES['24h'];
  return cached(`activity:${userId}`, remember, async () => {
    const start = startOf(RANGES['24h'], Date.now());
    const empty = () => Array(length / step).fill(null);
    const activity = Object.fromEntries(servers.map(({ id }) => [id, { cpu: empty(), level: empty() }]));
    const limits = new Map(servers.map((server) => [server.id, ownLimitsOf(server)]));
    for (const { server_id: id, time, ...values } of await findWorstMinutes([...limits.keys()], new Date(start), step / SECOND)) {
      const index = (new Date(time).getTime() - start) / step;
      activity[id].cpu[index] = Math.round(values.cpu);
      activity[id].level[index] = LEVELS[assessRisk(values, limits.get(id)).status];
    }
    return { start: new Date(start).toISOString(), stepSeconds: step / SECOND, servers: activity };
  });
}
