import { count } from './format.js';

// A computer that is switched off now and then is no problem while it is off. Its
// owner says so by turning its offline alerts off.
const isUnexpectedlyOffline = ({ status, offlineAlerts }) => status === 'Offline' && offlineAlerts;

export function toneOf(server) {
  if (server.status === 'Critical' || isUnexpectedlyOffline(server)) return 'bad';
  return server.status === 'Warning' ? 'warn' : 'quiet';
}

// The most urgent server comes first, wherever servers are listed.
const TONES = ['bad', 'warn', 'quiet'];
const STATES = ['Critical', 'Offline', 'Warning', 'Pending', 'Healthy'];
export const byUrgency = (a, b) =>
  TONES.indexOf(toneOf(a)) - TONES.indexOf(toneOf(b)) || STATES.indexOf(a.status) - STATES.indexOf(b.status) || a.name.localeCompare(b.name);

// The same for one measured value, given its limits.
export const toneOfReading = ({ reading, warning, critical }) => (reading >= critical ? 'bad' : reading >= warning ? 'warn' : 'quiet');

const problemOf = (server) => (server.status === 'Offline' ? 'It stopped reporting' : server.cause);

// Sums up all servers in one sentence, and says what to do if there is a problem.
export function describeServers(servers) {
  const troubled = servers.filter((server) => toneOf(server) !== 'quiet').sort(byUrgency);
  const tone = troubled.some((server) => toneOf(server) === 'bad') ? 'bad' : troubled.length ? 'warn' : 'quiet';

  if (troubled.length === 1) {
    const [server] = troubled;
    const title = server.status === 'Offline' ? `${server.name} is offline.` : `${server.name} needs attention.`;
    return { tone, title, text: `${problemOf(server)}. ${server.recommendation}` };
  }
  if (troubled.length) {
    const title = `${troubled.length} of ${count(servers.length, 'server')} need attention.`;
    return { tone, title, text: troubled.slice(0, 3).map((server) => `${server.name}: ${problemOf(server)}.`).join(' ') };
  }

  const named = (status) => servers.filter((server) => server.status === status).map(({ name }) => name);
  const [healthy, offline, pending] = [named('Healthy'), named('Offline'), named('Pending')];
  const notes = [
    offline.length && healthy.length && `${joinNames(offline)} ${offline.length === 1 ? 'is' : 'are'} switched off.`,
    pending.length && healthy.length && `Still waiting for ${joinNames(pending)}.`
  ];
  const text = notes.filter(Boolean).join(' ');
  if (!healthy.length && offline.length) return { tone, title: `${joinNames(offline)} ${offline.length === 1 ? 'is' : 'are'} switched off.`, text };
  if (!healthy.length) return { tone, title: `Waiting for ${joinNames(pending)}.`, text: 'The first reading arrives a few seconds after the agent has started.' };
  if (servers.length === 1) return { tone, title: `${healthy[0]} is fine.`, text };
  if (healthy.length === servers.length) return { tone, title: `All ${servers.length} servers are fine.`, text };
  return { tone, title: healthy.length === 1 ? `${healthy[0]} is fine.` : `${healthy.length} servers are running, all fine.`, text };
}

function joinNames(names) {
  if (names.length > 3) return count(names.length, 'server');
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}
