const average = (values) => {
  const known = values.filter(Number.isFinite);
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
};

export const isReporting = ({ status }) => status !== 'Offline' && status !== 'Pending';

// The opposite of the risk, because a full bar should be a good sign.
export const healthOf = ({ risk }) => (Number.isFinite(risk) ? 100 - risk : null);

// Old values of silent servers do not count in the averages.
export function summarize(servers) {
  const count = (status) => servers.filter((server) => server.status === status).length;
  const reporting = servers.filter(isReporting);
  return {
    healthy: count('Healthy'),
    warning: count('Warning'),
    critical: count('Critical'),
    offline: count('Offline'),
    pending: count('Pending'),
    health: average(reporting.map(healthOf)),
    cpu: average(reporting.map(({ cpu }) => cpu)),
    ram: average(reporting.map(({ ram }) => ram)),
    highestRisk: reporting.length ? Math.max(...reporting.map(({ risk }) => risk)) : null
  };
}
