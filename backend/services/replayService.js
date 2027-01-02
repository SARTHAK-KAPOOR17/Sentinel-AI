import { listAlertsBetween } from '../models/alertModel.js';
import { listMinutes } from '../models/serverModel.js';
import { describeAlert } from './alertService.js';

const MINUTE = 60_000;
const LENGTH = 120;
const COLUMNS = ['cpu', 'ram', 'disk', 'temperature', 'network', 'latency', 'processes', 'uptimeHours'];

// Two hours of the past, minute by minute, for all servers at once. Each measured value
// is one list, because names that repeat in every minute would make the answer several
// times as large. A minute without readings is null. The pages work out the risk of each
// minute by the same rules as here.
export async function getReplay(userId, servers, from) {
  const start = Math.floor(from.getTime() / MINUTE) * MINUTE;
  const steps = Math.min(LENGTH, Math.ceil((Date.now() - start) / MINUTE));
  const period = [new Date(start), new Date(start + steps * MINUTE)];
  const [rows, alerts] = await Promise.all([listMinutes(servers.map(({ id }) => id), ...period), listAlertsBetween(userId, ...period)]);

  const readings = {};
  for (const { server_id: id, time, ...values } of rows) {
    readings[id] ??= Object.fromEntries(COLUMNS.map((name) => [name, Array(steps).fill(null)]));
    const minute = (new Date(time).getTime() - start) / MINUTE;
    for (const name of COLUMNS) readings[id][name][minute] = values[name];
  }
  return { from: period[0].toISOString(), stepSeconds: MINUTE / 1000, steps, servers: readings, alerts: alerts.map(describeAlert) };
}
