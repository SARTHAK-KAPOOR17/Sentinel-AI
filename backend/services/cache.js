import { createClient } from 'redis';
import { config } from '../config/env.js';
import { logger } from './logger.js';
import { cacheLookups } from './metrics.js';

// A fast memory for data that is read far more often than it changes, shared by
// all backends. Everything in it also exists in PostgreSQL or is short-lived, so
// losing it costs time, never data. Without REDIS_URL, a backend uses its own
// memory instead, which is enough for development and tests.

const REPLY_LIMIT_MS = 500;
const RETRY_AFTER_MS = 2000;

export function createMemoryStore() {
  const entries = new Map();
  const listeners = new Map();
  const find = (key) => {
    const entry = entries.get(key);
    if (entry && entry.expires > Date.now()) return entry;
    entries.delete(key);
    return null;
  };
  const put = (key, value, period) => entries.set(key, { value, expires: Date.now() + period });
  const cleaning = setInterval(() => [...entries.keys()].forEach(find), 60_000).unref();

  return {
    get: async (key) => find(key)?.value ?? null,
    set: async (key, value, period) => void put(key, value, period),
    delete: async (keys) => keys.forEach((key) => entries.delete(key)),
    clear: async () => entries.clear(),
    async increment(key, period) {
      if (!find(key)) put(key, 0, period);
      const entry = find(key);
      entry.value += 1;
      return { count: entry.value, remaining: entry.expires - Date.now() };
    },
    async decrement(key) {
      const entry = find(key);
      if (entry) entry.value -= 1;
    },
    async appendToList(key, values, { length, period }) {
      const entry = find(key);
      if (entry) put(key, [...entry.value, ...values].slice(-length), period);
    },
    writeList: async (key, values, { period }) => void put(key, values, period),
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

export function createRedisStore(url) {
  const client = createClient({
    url,
    // Fail at once while disconnected, instead of waiting for the connection.
    disableOfflineQueue: true,
    socket: { connectTimeout: 2000, reconnectStrategy: (attempt) => Math.min(attempt * 200, 5000) }
  });
  // A connection that listens for messages cannot be used for anything else.
  const subscriber = client.duplicate({ disableOfflineQueue: false });
  subscriber.on('error', () => {});

  let isDown = false;
  client.on('error', (error) => {
    if (!isDown) logger.warn({ err: error }, 'The cache is unavailable. Reading from the database until it is back');
    isDown = true;
  });
  client.on('ready', () => {
    logger.info('Cache connected');
    isDown = false;
  });
  // Not awaited: the app also starts without the cache.
  client.connect().catch(() => {});
  subscriber.connect().catch(() => {});

  return {
    get: (key) => client.get(key),
    set: (key, value, period) => client.set(key, value, { PX: period }),
    delete: (keys) => client.del(keys),
    clear: () => client.flushDb(),
    async increment(key, period) {
      const [count, , remaining] = await client.multi().incr(key).pExpire(key, period, 'NX').pTTL(key).exec();
      return { count, remaining };
    },
    decrement: (key) => client.decr(key),
    // Adds to a list only if it exists. A missing one is loaded in full when needed.
    appendToList: (key, values, { length, period }) =>
      client.multi().rPushX(key, values).lTrim(key, -length, -1).pExpire(key, period).exec(),
    writeList: (key, values, { period }) => client.multi().del(key).rPush(key, values).pExpire(key, period).exec(),
    readLists(keys) {
      const batch = client.multi();
      keys.forEach((key) => batch.lRange(key, 0, -1));
      return batch.execAsPipeline();
    },
    publish: (channel, message) => client.publish(channel, message),
    // Not awaited either: while Redis is away, this waits for it to come back.
    subscribe: async (channel, listener) => void subscriber.subscribe(channel, listener).catch(() => {}),
    isReady: () => client.isReady,
    async close() {
      client.destroy();
      subscriber.destroy();
    }
  };
}

const ownMemory = createMemoryStore();
let store = ownMemory;
// After a failure the cache may have missed a change, such as a deleted API key.
// So it is emptied before its next use, and also after an update of the app.
let mayBeOutdated = false;
let nextTry = 0;

export function connectCache() {
  if (!config.redisUrl) return;
  store = createRedisStore(config.redisUrl);
  mayBeOutdated = true;
}
export const closeCache = () => store.close();
export const isCacheReady = () => store.isReady();

function withinTimeLimit(work) {
  let timer;
  const tooSlow = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('The cache did not answer in time')), REPLY_LIMIT_MS);
  });
  return Promise.race([work, tooSlow]).finally(() => clearTimeout(timer));
}

// Runs one cache operation. If that fails or takes too long, the caller gets the
// other result instead, and the cache is left alone for a moment.
async function attempt(operation, otherwise = () => null) {
  if (Date.now() < nextTry) return otherwise();
  try {
    if (mayBeOutdated) {
      await withinTimeLimit(store.clear());
      mayBeOutdated = false;
    }
    return await withinTimeLimit(operation(store));
  } catch (error) {
    if (store.isReady()) logger.warn({ err: error }, 'A cache operation failed');
    mayBeOutdated = true;
    nextTry = Date.now() + RETRY_AFTER_MS;
    return otherwise();
  }
}

// Returns the remembered value, or loads and remembers it. "Nothing found" is not
// remembered, so new things show up at once. When many requests miss the same
// value together, only the first one loads it and the others wait for that.
const loading = new Map();
export async function cached(key, period, load) {
  const found = await attempt((cache) => cache.get(key));
  cacheLookups.inc({ result: found === null ? 'miss' : 'hit' });
  if (found !== null) return JSON.parse(found);

  if (!loading.has(key)) {
    const work = async () => {
      const value = await load();
      if (value !== null) await attempt((cache) => cache.set(key, JSON.stringify(value), period));
      return value;
    };
    loading.set(key, work().finally(() => loading.delete(key)));
  }
  return loading.get(key);
}

export const forget = (...keys) => attempt((cache) => cache.delete(keys));

// Counts the uses of a key in the current period, for all backends together. While
// the cache is away, each backend counts on its own, so limits still work.
export const countUse = (key, period) => attempt((cache) => cache.increment(key, period), () => ownMemory.increment(key, period));
export const uncountUse = (key) => attempt((cache) => cache.decrement(key), () => ownMemory.decrement(key));

// True for one backend per period, so that a regular job runs only once.
export const isFirst = async (key, period) => (await countUse(key, period)).count === 1;

const asText = (values) => values.map((value) => JSON.stringify(value));
export const appendToList = (key, values, options) => attempt((cache) => cache.appendToList(key, asText(values), options));
export const writeList = (key, values, options) => attempt((cache) => cache.writeList(key, asText(values), options));
export async function readLists(keys) {
  if (!keys.length) return [];
  const lists = await attempt((cache) => cache.readLists(keys), () => keys.map(() => []));
  lists.forEach((list) => cacheLookups.inc({ result: list.length ? 'hit' : 'miss' }));
  return lists.map((list) => list.map((item) => JSON.parse(item)));
}

// Sends a message to all backends, and returns how many of them received it.
export const publish = (channel, message) => attempt((cache) => cache.publish(channel, message), () => 0);
export const subscribe = (channel, listener) => store.subscribe(channel, listener);
