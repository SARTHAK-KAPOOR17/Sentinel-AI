// Rule-based risk score. It is a transparent baseline, not a trained model: a
// resource scores 60 at its warning limit and 85 at its critical one, and the
// server's risk is that of its most stressed resource.
export const RESOURCES = {
  cpu: { label: 'CPU', unit: '%', warning: 75, critical: 90, advice: 'Find the busiest process, then reduce its load or add capacity.' },
  ram: { label: 'Memory', unit: '%', warning: 80, critical: 92, advice: 'Check for a memory leak and restart or resize the heaviest process.' },
  disk: { label: 'Disk', unit: '%', warning: 80, critical: 92, advice: 'Delete old logs and unused files, or extend the volume.' },
  temperature: { label: 'Temperature', unit: ' °C', warning: 75, critical: 88, advice: 'Check the cooling and airflow, and reduce sustained load.' }
};

const WARNING_SCORE = 60;
const CRITICAL_SCORE = 85;

// Averages cover this many readings, about a minute, so a short spike hardly counts.
export const SMOOTHING_POINTS = 6;

export function averageRecent(readings) {
  const recent = readings.slice(-SMOOTHING_POINTS);
  const average = (key) => {
    const values = recent.map((reading) => reading[key]).filter(Number.isFinite);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  };
  return Object.fromEntries(Object.keys(RESOURCES).map((key) => [key, average(key)]));
}

// A server can have critical limits of its own. Its warning limits then move along.
export const ownLimitsOf = (server) => ({ cpu: server.cpu_limit, ram: server.ram_limit, disk: server.disk_limit });

function limitsFor(key, ownLimit) {
  const { warning, critical } = RESOURCES[key];
  return ownLimit ? { warning: ownLimit - (critical - warning), critical: ownLimit } : { warning, critical };
}

function pressure(value, { warning, critical }) {
  // Cubic, so ordinary use scores low and the score climbs near the limit.
  if (value < warning) return Math.max(0, value / warning) ** 3 * WARNING_SCORE;
  if (value < critical) {
    return WARNING_SCORE + ((value - warning) / (critical - warning)) * (CRITICAL_SCORE - WARNING_SCORE);
  }
  return Math.min(100, CRITICAL_SCORE + (value - critical) * 1.5);
}

export function assessRisk(metrics, ownLimits = {}) {
  const factors = Object.entries(RESOURCES)
    .filter(([key]) => Number.isFinite(metrics[key]))
    .map(([key, { label, unit }]) => {
      const reading = Number(metrics[key].toFixed(1));
      const limits = limitsFor(key, ownLimits[key]);
      return { key, label, reading, value: `${reading}${unit}`, ...limits, score: pressure(metrics[key], limits) };
    })
    .sort((a, b) => b.score - a.score);

  const top = factors[0];
  const score = top?.score ?? 0;
  const status = score >= CRITICAL_SCORE ? 'Critical' : score >= WARNING_SCORE ? 'Warning' : 'Healthy';
  // Rounded down, so that 60 and 85 appear only when a limit is really reached.
  const risk = Math.floor(score);

  return {
    risk,
    status,
    cause: status === 'Healthy' ? 'All resources are below their warning limits' : `${top.label} is at ${top.value}`,
    recommendation: status === 'Healthy' ? 'No action needed.' : RESOURCES[top.key].advice,
    factors: factors.map((factor) => ({ ...factor, score: Math.floor(factor.score) }))
  };
}

// How the risk would change if a server had more to do. "extra" is in percentage points.
export function assessExtraLoad({ factors, cpuLimit, ramLimit, diskLimit }, extra) {
  const load = factors.map(({ key, reading }) => [key, extra[key] ? Math.min(100, reading + extra[key]) : reading]);
  return assessRisk(Object.fromEntries(load), { cpu: cpuLimit, ram: ramLimit, disk: diskLimit });
}
