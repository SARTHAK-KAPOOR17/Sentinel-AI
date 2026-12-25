import { listRecentReadings } from '../models/serverModel.js';
import { appendToList, forget, readLists, writeList } from './cache.js';

// The newest readings of each server, which every live dashboard shows. They stay
// in the cache, so that a dashboard does not read the database at all.
export const RECENT_READINGS = 60;
const KEEP = { length: RECENT_READINGS, seconds: 60 * 60 };
const keyFor = (serverId) => `recent:${serverId}`;

const byTime = (a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0);

export function rememberReadings(serverId, readings) {
  return appendToList(keyFor(serverId), [...readings].sort(byTime).slice(-RECENT_READINGS), KEEP);
}
export const forgetReadings = (serverId) => forget(keyFor(serverId));

// Returns the readings of each server by its ID, oldest first.
export async function getRecentReadings(serverIds) {
  const lists = await readLists(serverIds.map(keyFor));
  const readings = new Map(serverIds.map((id, index) => [id, lists[index]]));
  const missing = serverIds.filter((id) => !readings.get(id).length);
  if (missing.length) {
    const loaded = await listRecentReadings(missing, RECENT_READINGS);
    await Promise.all(missing.filter((id) => loaded.has(id)).map((id) => writeList(keyFor(id), loaded.get(id), KEEP)));
    missing.forEach((id) => readings.set(id, loaded.get(id) || []));
  }
  for (const [id, list] of readings) {
    // A reading that arrived while the list was being loaded can be in it twice.
    const times = new Set();
    const unique = list.filter(({ time }) => !times.has(time) && times.add(time));
    readings.set(id, unique.sort(byTime).slice(-RECENT_READINGS));
  }
  return readings;
}
