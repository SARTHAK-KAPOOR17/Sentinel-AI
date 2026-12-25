import { createHash, randomBytes } from 'crypto';
import { config } from '../config/env.js';
import { findServerByKeyHash, listServers } from '../models/serverModel.js';
import { alertsOf, describeAlert, getOpenAlerts } from './alertService.js';
import { cached, forget } from './cache.js';
import { getRecentReadings } from './recentReadings.js';
import { assessRisk, averageRecent, ownLimitsOf } from './riskService.js';

const SECOND = 1000;
// Changes clear these at once. The limit is for the rare case that a change
// happens in the same instant as a value is being loaded.
const REMEMBER = 60 * SECOND;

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
export const forgetServer = ({ user_id: userId, api_key_hash: keyHash }) => forget(listOf(userId), serverWith(keyHash), ...alertsOf(userId));

// A user's servers as they are stored, without their current state.
export const listOwnServers = (userId) => cached(listOf(userId), REMEMBER, () => listServers(userId));

// Returns undefined for a server that does not exist or belongs to somebody else.
export async function findOwnServer(userId, serverId) {
  return (await listOwnServers(userId)).find(({ id }) => id === serverId);
}

function describeServer(row, readings, alerts, now) {
  const { time: lastSeen = row.last_seen_at, ...latest } = readings.at(-1) ?? {};
  const server = {
    id: row.id,
    name: row.name,
    role: row.role,
    environment: row.environment,
    hostname: row.hostname,
    os: row.os,
    cpuLimit: row.cpu_limit,
    ramLimit: row.ram_limit,
    diskLimit: row.disk_limit,
    offlineAlerts: row.offline_alerts,
    createdAt: row.created_at,
    lastSeen,
    alerts: alerts.map(describeAlert),
    ...latest
  };

  if (!readings.length) {
    const recommendation = 'Start the agent on this machine.';
    return { ...server, status: 'Pending', risk: null, cause: 'No data received yet', recommendation, factors: [] };
  }
  if (now - new Date(lastSeen).getTime() > config.offlineAfterSeconds * SECOND) {
    // The last reading says nothing about the present, so no score is given.
    const recommendation = 'Check that the machine is on, connected, and running the agent.';
    return { ...server, status: 'Offline', risk: null, cause: 'The agent stopped reporting', recommendation, factors: [] };
  }
  // The CPU jumps around all the time, so its average is judged.
  return { ...server, ...assessRisk({ ...latest, cpu: averageRecent(readings).cpu }, ownLimitsOf(row)) };
}

async function describeServers(userId, rows) {
  const [readings, alerts] = await Promise.all([getRecentReadings(rows.map(({ id }) => id)), getOpenAlerts(userId)]);
  const now = Date.now();
  return rows.map((row) => {
    const own = alerts.filter(({ server_id: serverId }) => serverId === row.id);
    return describeServer(row, readings.get(row.id), own, now);
  });
}

export const getServers = async (userId) => describeServers(userId, await listOwnServers(userId));

export async function getServer(userId, serverId) {
  const row = await findOwnServer(userId, serverId);
  return row && (await describeServers(userId, [row]))[0];
}
