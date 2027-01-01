// The backend's scoring rules, for questions that the pages ask many times a second,
// such as "what if this slider were here?". score.test.js compares both, so they cannot
// drift apart. What a server really scores always comes from the backend.
export const RULES = {
  cpu: { label: 'CPU', unit: 'percent', warning: 75, critical: 90 },
  ram: { label: 'Memory', unit: 'percent', warning: 80, critical: 92 },
  disk: { label: 'Disk', unit: 'percent', warning: 80, critical: 92 },
  temperature: { label: 'Temperature', unit: 'degrees', warning: 75, critical: 88 }
};
export const WARNING_SCORE = 60;
export const CRITICAL_SCORE = 85;

// A server can have critical limits of its own, and its warning limits move along.
export function limitsOf(key, ownLimit) {
  const { warning, critical } = RULES[key];
  return ownLimit ? { warning: ownLimit - (critical - warning), critical: ownLimit } : { warning, critical };
}
export const ownLimits = ({ cpuLimit, ramLimit, diskLimit } = {}) => ({ cpu: cpuLimit, ram: ramLimit, disk: diskLimit });

export function pointsFor(value, { warning, critical }) {
  if (value < warning) return Math.max(0, value / warning) ** 3 * WARNING_SCORE;
  if (value < critical) return WARNING_SCORE + ((value - warning) / (critical - warning)) * (CRITICAL_SCORE - WARNING_SCORE);
  return Math.min(100, CRITICAL_SCORE + (value - critical) * 1.5);
}

export const statusOf = (points) => (points >= CRITICAL_SCORE ? 'Critical' : points >= WARNING_SCORE ? 'Warning' : 'Healthy');

// The server gets the points of its most stressed resource.
export function assess(values, own = {}) {
  const factors = Object.keys(RULES)
    .filter((key) => Number.isFinite(values[key]))
    .map((key) => {
      const limits = limitsOf(key, own[key]);
      const points = pointsFor(values[key], limits);
      return { key, label: RULES[key].label, unit: RULES[key].unit, reading: values[key], ...limits, points, score: Math.floor(points) };
    })
    .sort((a, b) => b.points - a.points);
  const points = factors[0]?.points ?? 0;
  return { risk: factors.length ? Math.floor(points) : null, status: statusOf(points), factors };
}
