import { formatValue } from './format.js';
import { assess, ownLimits, pointsFor, statusOf } from './score.js';

// What the 3D hall draws: one rack per server, and one unit per measured value. All of
// it is measured. A unit without a reading stays dark.
const UNITS = [
  { key: 'cpu', label: 'CPU', unit: 'percent' },
  { key: 'ram', label: 'Memory', unit: 'percent' },
  { key: 'disk', label: 'Disk', unit: 'percent' },
  { key: 'temperature', label: 'Temperature', unit: 'degrees' },
  { key: 'network', label: 'Network', unit: 'speed', full: 10_000 },
  { key: 'latency', label: 'Latency', unit: 'milliseconds', full: 1000 },
  { key: 'processes', label: 'Processes', unit: 'number', full: 2000 },
  { key: 'uptimeHours', label: 'Uptime', unit: 'hours', full: 9000 }
];
const TONES = { Healthy: 'good', Warning: 'warn', Critical: 'bad' };

// These differ a thousandfold between servers, so their bars grow with each factor of ten.
const shareOf = (value, full) => (full ? Math.log10(1 + Math.max(0, value)) / Math.log10(1 + full) : value / 100);
const clamp = (value) => Math.min(1, Math.max(0, value));

export function toRack(server) {
  const isOff = server.status === 'Offline' || server.status === 'Pending';
  const limits = Object.fromEntries((server.factors?.length ? server.factors : assess(server, ownLimits(server)).factors).map((factor) => [factor.key, factor]));
  const units = UNITS.map(({ key, label, unit, full }) => {
    const limit = limits[key];
    const value = limit && !isOff ? limit.reading : server[key];
    const isKnown = Number.isFinite(value) && !isOff;
    const points = limit && isKnown ? pointsFor(value, limit) : 0;
    return {
      key,
      label,
      text: isKnown ? formatValue(value, unit) : '–',
      share: isKnown ? clamp(shareOf(value, full)) : 0,
      marks: limit && isKnown ? [limit.warning / 100, limit.critical / 100] : [],
      tone: !isKnown ? 'off' : limit ? TONES[statusOf(points)] : 'info',
      load: points / 100
    };
  });
  return {
    id: server.id,
    name: server.name,
    risk: isOff ? null : server.risk,
    tone: isOff ? 'off' : TONES[server.status],
    units,
    spin: isOff ? 0 : clamp((server.cpu ?? 0) / 100),
    traffic: isOff ? 0 : units.find(({ key }) => key === 'network').share
  };
}
