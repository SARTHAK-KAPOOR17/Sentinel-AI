// Rule-based risk score. It is a transparent baseline, not a trained model: a
// resource scores 60 at its warning threshold and 85 at its critical one, and
// the server's risk is that of its most stressed resource.
export const THRESHOLDS = {
  cpu: { label: 'CPU', unit: '%', warning: 75, critical: 90, advice: 'Find the busiest process, then reduce its load or add capacity.' },
  ram: { label: 'RAM', unit: '%', warning: 80, critical: 92, advice: 'Check for a memory leak and restart or resize the heaviest process.' },
  disk: { label: 'Disk', unit: '%', warning: 80, critical: 92, advice: 'Delete old logs and unused files, or extend the volume.' },
  temperature: { label: 'Temperature', unit: ' C', warning: 75, critical: 88, advice: 'Check the cooling and airflow, and reduce sustained load.' }
};

const WARNING_SCORE = 60;
const CRITICAL_SCORE = 85;

function pressure(value, { warning, critical }) {
  // Cubic, so ordinary use scores low and the score climbs near the threshold.
  if (value < warning) return Math.max(0, value / warning) ** 3 * WARNING_SCORE;
  if (value < critical) {
    return WARNING_SCORE + ((value - warning) / (critical - warning)) * (CRITICAL_SCORE - WARNING_SCORE);
  }
  return Math.min(100, CRITICAL_SCORE + (value - critical) * 1.5);
}

export function assessRisk(metrics) {
  const factors = Object.entries(THRESHOLDS)
    .filter(([key]) => Number.isFinite(metrics[key]))
    .map(([key, threshold]) => ({
      key,
      label: threshold.label,
      value: `${Number(metrics[key].toFixed(1))}${threshold.unit}`,
      score: pressure(metrics[key], threshold)
    }))
    .sort((a, b) => b.score - a.score);

  const top = factors[0];
  const score = top?.score ?? 0;
  const status = score >= CRITICAL_SCORE ? 'Critical' : score >= WARNING_SCORE ? 'Warning' : 'Healthy';
  const risk = Math.round(score);

  return {
    risk,
    healthScore: 100 - risk,
    status,
    cause: status === 'Healthy' ? 'All resources are below their warning thresholds' : `${top.label} is at ${top.value}`,
    recommendation: status === 'Healthy' ? 'No action needed.' : THRESHOLDS[top.key].advice,
    factors: factors.map(({ key: _key, ...factor }) => ({ ...factor, score: Math.round(factor.score) }))
  };
}
