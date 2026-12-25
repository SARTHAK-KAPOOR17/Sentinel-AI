import { createClient } from 'redis';
import { config } from '../config/env.js';
import { logger } from './logger.js';
import { cacheLookups } from './metrics.js';

// A fast memory for data that is read far more often than it changes, shared by
// all backends. Everything in it also exists in PostgreSQL or is short-lived, so
// losing it costs time, never data. Without REDIS_URL, one backend uses its own
// memory instead, which is enough for development and tests.

const REPLY_LIMIT_MS = 500;

export function createMemoryStore() {
  const entries = new Map();
  const listeners = new Map();
  const find = (key) => {
    const entry = entries.get(key);
    if (entry && entry.expires > Date.now()) return entry;
    entries.delete(key);
    return null;
  };
  const put = (key, value, milliseconds) => entries.set(key, { value, expires: Date.now() + milliseconds });
  const cleaning = setInterval(() => [...entries.keys()].forEach(find), 60_000).unref();

  return {
    get: async (key) => find(key)?.value ?? null,
    set: async (key, value, seconds) => void put(key, value, seconds * 1000),
    delete: async (keys) => keys.forEach((key) => entries.delete(key)),
    async increment(key, seconds) {
      const entry = find(key) || (put(key, 0, seconds * 1000), find(key));
      entry.value += 1;
      return entry.value;
    },
    async claim(key, milliseconds) {
      if (find(key)) return false;
      put(key, '1', milliseconds);
      return true;
    },
    async appendToList(key, values, { length, seconds }) {
      const entry = find(key);
      if (entry) put(key, [...entry.value, ...values].slice(-length), seconds * 1000);
    },
    writeList: async (key, values, { seconds }) => void put(key, values, seconds * 1000),
    readLists: async (keys) => keys.map((key) => find(key)?.value ?? []),
    async publish(channel, message) {
      const receivers = listeners.get(channel) || [];
      receivers.forEach((listener) => listener(message));
      return receivers.length;
    },
    subscribe: async (channel, listener) => void listeners.set(channel, [...(listeners.get(channel) || []), listener]),
    isReady: () => true,
    async close() {
      clearInterval(cleaning);
      entries.clear();
    }
  };
}

export async function createRedisStore(url) {
  const client = createClient({
    url,
    // Fail at once instead of waiting for the connection to come back.
    disableOfflineQueue: true,
    socket: { connectTimeout: 2000, reconnectStrategy: (attempt) => Math.min(attempt * 200, 5000) }
  });
  const subscriber = client.duplicate({ disableOfflineQueue: false });

  let isDown = false;
  client.on('error', (error) => {
    if (!isDown) logger.warn({ err: error }, 'The cache is unavailable. Reading from the database until it is back');
    isDown = true;
  });
  subscriber.on('error', () => {});
  client.on('ready', () => {
    // Changes may have been missed while the connection was down, so start empty.
    client.flushDb().catch(() => {});
    logger.info('Cache connected');
    isDown = false;
  });
  // Not awaited: the app starts, and works, without the cache.
  client.connect().catch(() => {});
  subscriber.connect().catch(() => {});

  return {
    get: (key) => client.get(key),
    set: (key, value, seconds) => client.set(key, value, { EX: seconds }),
    delete: (keys) => client.del(keys),
    async increment(key, seconds) {
      const [count] = await client.multi().incr(key).expire(key, seconds, 'NX').exec();
      return count;
    },
    claim: async (key, milliseconds) => (await client.set(key, '1', { NX: true, PX: milliseconds })) === 'OK',
    // Adds to a list only if it exists. A missing one is loaded in full when needed.
    appendToList: (key, values, { length, seconds }) =>
      client.multi().rPushX(key, values).lTrim(key, -length, -1).expire(key, seconds).exec(),
    writeList: (key, values, { seconds }) => client.multi().del(key).rPush(key, values).expire(key, seconds).exec(),
    readLists(keys) {
      const batch = client.multi();
      keys.forEach((key) => batch.lRange(key, 0, -1));
      return batch.execAsPipeline();
    },
    publish: (channel, message) => client.publish(channel, message),
    subscribe: (channel, listener) => subscriber.subscribe(channel, listener),
    isReady: () => client.isReady,
    async close() {
      client.destroy();
      subscriber.destroy();
    }
  };
}

let store = createMemoryStore();

export async function connectCache() {
  if (config.redisUrl) store = await createRedisStore(config.redisUrl);
}
export const closeCache = () => store.close();
export const isCacheReady = () => store.isReady();

// Runs one cache operation. If it fails or takes too long, the caller goes on
// with the other value, as if the cache were empty.
async function attempt(operation, otherwise) {
  let timer;
  try {
    const tooSlow = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error('The cache did not answer in time')), REPLY_LIMIT_MS);
    });
    return await Promise.race([operation(), tooSlow]);
  } catch (error) {
    if (store.isReady()) logger.warn({ err: error }, 'A cache operation failed');
    return otherwise;
  } finally {
    clearTimeout(timer);
  }
}

// Returns the remembered value, or loads and remembers it. "Nothing found" is not
// remembered, so new things show up at once. When many requests miss the same
// value together, only the first one loads it and the others wait for that.
const loading = new Map();
export async function cached(key, seconds, load) {
  const found = await attempt(() => store.get(key), null);
  cacheLookups.inc({ result: found === null ? 'miss' : 'hit' });
  if (found !== null) return JSON.parse(found);

  if (!loading.has(key)) {
    const work = async () => {
      const value = await load();
      if (value !== null) await attempt(() => store.set(key, JSON.stringify(value), seconds));
      return value;
    };
    loading.set(key, work().finally(() => loading.delete(key)));
  }
  return loading.get(key);
}

export const forget = (...keys) => attempt(() => store.delete(keys));

// How many times this was called for the key in the current period.
export const countUse = (key, seconds) => attempt(() => store.increment(key, seconds), 0);

// True for the first caller in the period, false for everyone after that.
export const claim = (key, milliseconds) => attempt(() => store.claim(key, milliseconds), true);

const asText = (values) => values.map((value) => JSON.stringify(value));
export const appendToList = (key, values, options) => attempt(() => store.appendToList(key, asText(values), options));
export const writeList = (key, values, options) => attempt(() => store.writeList(key, asText(values), options));
export async function readLists(keys) {
  if (!keys.length) return [];
  const lists = await attempt(() => store.readLists(keys), keys.map(() => []));
  lists.forEach((list) => cacheLookups.inc({ result: list.length ? 'hit' : 'miss' }));
  return lists.map((list) => list.map((item) => JSON.parse(item)));
}

// Messages to all backends. Publishing returns how many of them received it.
export const publish = (channel, message) => attempt(() => store.publish(channel, message), 0);
export const subscribe = (channel, listener) => store.subscribe(channel, listener);
