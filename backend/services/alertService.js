import { config } from '../config/env.js';
import * as alerts from '../models/alertModel.js';
import { cached, forget } from './cache.js';
import { isMailAvailable, sendMail } from './mailService.js';
import { assessRisk, averageRecent, ownLimitsOf, RESOURCES, SMOOTHING_POINTS } from './riskService.js';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const PAGE_SIZE = 50;
const EMAILS_PER_RUN = 20;
const RETRY_EMAILS_AFTER = 10 * MINUTE;
// A value has to fall this far below the warning limit before its alert closes.
// Otherwise one that moves around the limit would open a new alert every minute.
const CALM_MARGIN = 5;

// What is remembered of the alerts of a user: the open ones, and the newest of all.
const openAlertsOf = (userId) => `open-alerts:${userId}`;
const newestAlertsOf = (userId) => `newest-alerts:${userId}`;
export const alertsOf = (userId) => [openAlertsOf(userId), newestAlertsOf(userId)];

export const getOpenAlerts = (userId) => cached(openAlertsOf(userId), MINUTE, () => alerts.listOpenAlerts(userId));

function describeCause({ cause, value }) {
  if (cause === 'offline') return 'Stopped reporting';
  return `${RESOURCES[cause].label} reached ${value}${RESOURCES[cause].unit}`;
}

const adviceFor = (cause) => (cause === 'offline' ? 'Check that it is on and connected, and that the agent is running.' : RESOURCES[cause].advice);

export const describeAlert = (row) => ({
  id: row.id,
  serverId: row.server_id,
  cause: row.cause,
  severity: row.severity,
  message: describeCause(row),
  advice: adviceFor(row.cause),
  openedAt: row.opened_at,
  closedAt: row.closed_at
});

export async function listAlerts(userId, filter) {
  const load = async () => (await alerts.listAlerts(userId, { ...filter, limit: PAGE_SIZE })).map(describeAlert);
  // Every dashboard asks for the newest ones of all servers. Everything else is rare.
  const isFiltered = Object.values(filter).some((value) => value !== undefined);
  return isFiltered ? load() : cached(newestAlertsOf(userId), MINUTE, load);
}

// Compares the state of a server that is reporting with its open alerts, and
// returns what has to change.
export function findChanges(factors, openAlerts) {
  const changes = openAlerts.some(({ cause }) => cause === 'offline') ? [{ change: 'close', cause: 'offline' }] : [];
  for (const { key: cause, reading: value, warning, critical } of factors) {
    const open = openAlerts.find((alert) => alert.cause === cause);
    const severity = value >= critical ? 'critical' : value >= warning ? 'warning' : null;
    if (!open && severity) changes.push({ change: 'open', cause, severity, value });
    else if (open?.severity === 'warning' && severity === 'critical') changes.push({ change: 'raise', cause, value });
    else if (open && value < warning - CALM_MARGIN) changes.push({ change: 'close', cause });
  }
  return changes;
}

const APPLY = { open: alerts.openAlert, raise: alerts.raiseAlert, close: alerts.closeAlert };

// Called after each new reading. Most of the time nothing changes, and then this
// does not touch the database.
export async function updateAlerts(server, readings) {
  // Readings that were kept while the connection was down say nothing about now.
  const age = Date.now() - new Date(readings.at(-1)?.time ?? 0).getTime();
  if (age > config.offlineAfterSeconds * SECOND) return;

  // Alerts look at averages, and only once there are enough readings for them. So
  // a short spike does not wake anybody up.
  const factors = readings.length < SMOOTHING_POINTS ? [] : assessRisk(averageRecent(readings), ownLimitsOf(server)).factors;
  const openAlerts = (await getOpenAlerts(server.user_id)).filter((alert) => alert.server_id === server.id);
  const changes = findChanges(factors, openAlerts);
  if (!changes.length) return;
  for (const { change, ...alert } of changes) await APPLY[change]({ serverId: server.id, ...alert });
  await forget(...alertsOf(server.user_id));
}

// After the owner changed a limit, the next reading decides anew.
export async function restartAlerts(server, changes) {
  const causes = ['cpu', 'ram', 'disk'].filter((key) => {
    const limit = changes[`${key}Limit`];
    return limit !== undefined && limit !== server[`${key}_limit`];
  });
  if (changes.offlineAlerts === false) causes.push('offline');
  if (!causes.length) return;
  await alerts.closeQuietly(server.id, causes);
  await forget(...alertsOf(server.user_id));
}

// A silent server sends nothing, so somebody has to look for it. Returns the IDs of
// the users whose servers have just gone offline.
export async function checkSilentServers() {
  const userIds = await alerts.openOfflineAlerts(config.offlineAlertAfterSeconds);
  if (userIds.length) await forget(...userIds.flatMap(alertsOf));
  return userIds;
}

function writeEmail(alert) {
  const { server_name: name, owner_name: owner, server_id: id, cause } = alert;
  const isOffline = cause === 'offline';
  const problem = isOffline ? `${name} stopped reporting` : `${name}: ${describeCause(alert)}`;
  const solution = isOffline ? `${name} is reporting again` : `${name}: ${RESOURCES[cause]?.label} is back to normal`;
  return {
    subject: alert.closed_at ? `Resolved: ${solution}` : problem,
    paragraphs: [
      `Hello ${owner},`,
      alert.closed_at ? `${solution}.` : `${problem}. ${adviceFor(cause)}`,
      'You can switch these emails off on your account page.'
    ],
    button: { label: `Open ${name}`, url: `${config.frontendOrigin}/servers/${id}` }
  };
}

// Sends the emails that are due. They are looked up in the database, so none is lost
// when the backend restarts or the mail server is away.
let nextTry = 0;
export async function sendAlertEmails(now = Date.now()) {
  if (!isMailAvailable || now < nextTry) return;
  for (const alert of await alerts.listAlertsToEmail(EMAILS_PER_RUN)) {
    if (!(await alerts.claimEmail(alert))) continue;
    if (await sendMail(alert.email, writeEmail(alert))) continue;
    await alerts.releaseEmail(alert);
    nextTry = now + RETRY_EMAILS_AFTER;
  }
}
