// Shows a dash when a machine does not report a metric, instead of a made-up 0.
export function formatMetric(value, unit = '') {
  return Number.isFinite(value) ? `${Math.round(value * 10) / 10}${unit}` : '–';
}

export function formatTime(value) {
  return value ? new Date(value).toLocaleTimeString('en-US', { hour12: false }) : 'Never';
}

export function statusClass(value = '') {
  return value.toLowerCase().replace(/\s+/g, '-');
}
