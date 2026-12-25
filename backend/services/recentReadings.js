import { listRecentReadings } from '../models/serverModel.js';
import { appendToList, readLists, writeList } from './cache.js';

// The newest readings of each server, from which its current state is worked out.
// They stay in the cache, so that an open page does not read the database at all.
export const RECENT_READINGS = 12;
const KEEP = { length: RECENT_READINGS, period: 60 * 60 * 1000 };
const keyFor = (serverId) => `recent:${serverId}`;

const byTime = (a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0);

export function rememberReadings(serverId, readings) {
  return appendToList(keyFor(serverId), [...readings].sort(byTime).slice(-RECENT_READINGS), KEEP);
}

// Returns the readings of each server by its ID, oldest first.
export async function getRecentReadings(serverIds) {
  const lists = await readLists(serverIds.map(keyFor));
  const readings = new Map(serverIds.map((id, index) => [id, lists[index]]));

  const missing = serverIds.filter((id) => !readings.get(id).length);
  if (missing.length) {
    const loaded = await listRecentReadings(missing, RECENT_READINGS);
    await Promise.all([...loaded].map(([id, list]) => writeList(keyFor(id), list, KEEP)));
    loaded.forEach((list, id) => readings.set(id, list));
  }

  for (const [id, list] of readings) {
    // A reading that arrived while the list was being loaded can be in it twice.
    const times = new Set();
    const unique = list.filter(({ time }) => !times.has(time) && times.add(time));
    readings.set(id, unique.sort(byTime).slice(-RECENT_READINGS));
  }
  return readings;
}
