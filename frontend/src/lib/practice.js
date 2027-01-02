import { formatValue } from './format.js';
import { assess, ownLimits, RULES } from './score.js';

// Made-up failures to practise with. They run only in the browser, are always labelled
// as practice, and are scored by the same rules as real servers.
export const LENGTH = 60;
export const CALM = { cpu: 32, ram: 54, disk: 46, temperature: 51, network: 420, latency: 14, processes: 182, uptimeHours: 760 };

// From one value to another between two minutes, in a straight line.
const climb = (minute, from, to, start, end) => from + Math.max(0, to - from) * Math.min(1, Math.max(0, (minute - start) / (end - start)));

export const PRACTICE = {
  leak: {
    title: 'Memory leak',
    text: 'One process keeps asking for memory and never gives it back.',
    lesson: 'The slope gives it away long before the limit does. Restart the process before memory runs out.',
    at: (minute, base) => ({ ram: climb(minute, base.ram, 98, 6, 58), latency: base.latency + climb(minute, 0, 200, 40, 60) })
  },
  runaway: {
    title: 'Runaway process',
    text: 'A job hangs in a loop and takes every processor core.',
    lesson: 'The jump is sudden, so no trend warns you. Find the busiest process and stop it.',
    at: (minute, base) => (minute < 15 ? {} : { cpu: 97, temperature: climb(minute, base.temperature, base.temperature + 24, 15, 32), latency: base.latency + 150 })
  },
  disk: {
    title: 'Disk fills up',
    text: 'A log file grows without a limit.',
    lesson: 'This is the easiest failure to prevent: the disk fills in a straight line. Delete old logs and rotate them.',
    at: (minute, base) => ({ disk: climb(minute, base.disk, 98, 5, 58), network: base.network + climb(minute, 0, 2200, 5, 58) })
  },
  cooling: {
    title: 'Cooling fails',
    text: 'A fan stops while the machine is busy.',
    lesson: 'Use stays normal and only the temperature climbs, so the fault is in the cooling and not in the load.',
    at: (minute, base) => ({ temperature: climb(minute, base.temperature, 97, 8, 50) })
  }
};

// Small waves, so that it looks like a machine and not like a ruler. The same minute
// always gives the same values.
const wave = (minute, size, pace) => Math.sin(minute * pace) * size;
const round = (value) => (Number.isFinite(value) ? Math.round(Math.min(Math.max(0, value), 99.4) * 10) / 10 : value);

// The readings that a machine like "base" would have at this minute of a failure.
export function practiceReadings(key, minute, base = CALM) {
  const values = { ...base, ...PRACTICE[key].at(minute, base) };
  return {
    ...values,
    cpu: round(values.cpu + wave(minute, 2.2, 1.7)),
    ram: round(values.ram + wave(minute, 0.5, 2.3)),
    disk: round(values.disk),
    temperature: Number.isFinite(base.temperature) ? round(values.temperature + wave(minute, 0.6, 1.1)) : null
  };
}

export function practiceServer(key, minute) {
  const readings = practiceReadings(key, minute);
  return { id: `practice-${key}`, name: PRACTICE[key].title, ...readings, ...assess(readings) };
}

// A copy of a real server on which something fails. A fix that is tried out on it takes
// one reading back to a safe value. Without a failure, it shows only what the fix does.
export function breakServer(server, { key, minute, fix }) {
  const known = Object.keys(CALM).filter((name) => Number.isFinite(server[name]));
  const base = { ...CALM, ...Object.fromEntries(known.map((name) => [name, server[name]])) };
  if (!Number.isFinite(server.temperature) && key !== 'cooling') base.temperature = null;
  const before = key ? practiceReadings(key, minute, base) : { ...base, ...Object.fromEntries(server.factors.map((factor) => [factor.key, factor.reading])) };
  const readings = { ...before, ...(fix ? { [fix.key]: fix.target } : {}) };
  const result = assess(readings, ownLimits(server));
  const [top] = result.factors;
  return {
    ...server,
    ...readings,
    ...result,
    cause: result.status === 'Healthy' ? 'All resources are below their warning limits' : `${top.label} is at ${formatValue(top.reading, RULES[top.key].unit)}`,
    recommendation: key ? PRACTICE[key].lesson : server.recommendation
  };
}

// A hall full of made-up servers for the start page. One of them fails.
const SAMPLES = [
  { id: 'web', name: 'Web server', cpu: 41, ram: 48, disk: 37, temperature: 52, network: 2100, latency: 9, processes: 131, uptimeHours: 920 },
  { id: 'api', name: 'API gateway', cpu: 47, ram: 42, disk: 44, temperature: 56, network: 3400, latency: 12, processes: 124, uptimeHours: 1020 },
  { id: 'cache', name: 'Cache', cpu: 29, ram: 61, disk: 30, temperature: 50, network: 5200, latency: 4, processes: 106, uptimeHours: 980 },
  { id: 'queue', name: 'Job queue', cpu: 52, ram: 39, disk: 51, temperature: 57, network: 800, latency: 11, processes: 148, uptimeHours: 410 },
  { id: 'backup', name: 'Backup', cpu: 18, ram: 33, disk: 58, temperature: 46, network: 300, latency: 17, processes: 92, uptimeHours: 1300 }
];
export const FAILING = 'shop';
export function practiceHall(key, minute) {
  const others = SAMPLES.map((sample, i) => {
    const readings = { ...sample, cpu: round(sample.cpu + wave(minute + i * 7, 3.5, 0.9)), ram: round(sample.ram + wave(minute + i * 3, 1.2, 0.5)), network: Math.round(sample.network * (1 + wave(minute + i, 0.15, 1.3))) };
    return { ...readings, ...assess(readings) };
  });
  return [...others.slice(0, 2), { ...practiceServer(key, minute), id: FAILING, name: 'Shop database' }, ...others.slice(2)];
}
