// Runs in a container beside the test copy, started by run.mjs.
// Reads the users that seed.mjs created from standard input, and prints the results.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import autocannon from 'autocannon';

const APP = 'http://web';
const AGENT_INTERVAL_SECONDS = 10;
// Long enough for every server to report once. Until then, they count as offline.
const WARM_UP_SECONDS = AGENT_INTERVAL_SECONDS + 2;
const ROUNDS = 3;
const ROUND_SECONDS = 20;
// What the browser asks for when someone opens the overview of their servers.
const DASHBOARD = ['/api/servers', '/api/activity', '/api/alerts'];

const people = JSON.parse(readFileSync(0, 'utf8'));

// Every user must get exactly their own servers, with their state and last 24 hours.
async function checkDashboards() {
  for (const { cookie, servers } of people) {
    const [shown, activity, alerts] = await Promise.all(
      DASHBOARD.map(async (path) => (await fetch(APP + path, { headers: { cookie } })).json())
    );
    assert.deepEqual(shown.map(({ name }) => name), servers.map(({ name }) => name));
    assert.ok(shown.every(({ status }) => status === 'Healthy'));
    assert.deepEqual(Object.keys(activity.servers).sort(), shown.map(({ id }) => id).sort());
    assert.deepEqual(alerts, []);
  }
}

// Each connection is one signed-in user, who opens their own dashboard again as soon
// as the last answer has arrived.
function openDashboards(seconds) {
  let next = 0;
  return autocannon({
    url: APP,
    connections: people.length,
    duration: seconds,
    setupClient(client) {
      const headers = { cookie: people[next++].cookie, 'accept-encoding': 'gzip' };
      client.setRequests(DASHBOARD.map((path) => ({ method: 'GET', path, headers })));
    }
  });
}

// Meanwhile, every server keeps reporting at the agent's normal pace.
function reportReadings(seconds) {
  const body = JSON.stringify({
    readings: [{ ageSeconds: 0, cpu: 31.5, ram: 52.1, disk: 55.2, network: 80.4, latency: 25.3, processes: 200 }]
  });
  const requests = people.flatMap(({ servers }) => servers).map(({ key }) => ({
    method: 'POST',
    path: '/ingest/telemetry',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body
  }));
  let next = 0;
  return autocannon({
    url: APP,
    connections: requests.length / AGENT_INTERVAL_SECONDS,
    connectionRate: 1,
    duration: seconds,
    setupClient: (client) => client.setRequests(requests.slice(next, (next += AGENT_INTERVAL_SECONDS)))
  });
}

const summarize = ({ requests, latency, non2xx, errors, timeouts }) => ({
  Requests: requests.total,
  'Per second': Math.round(requests.average),
  'Median ms': latency.p50,
  'p99 ms': latency.p99,
  'Slowest ms': latency.max,
  Failed: non2xx + errors + timeouts
});

const reporting = reportReadings(WARM_UP_SECONDS + ROUNDS * ROUND_SECONDS);
await openDashboards(WARM_UP_SECONDS);
await checkDashboards();
const results = {};
for (let round = 1; round <= ROUNDS; round += 1) {
  const result = await openDashboards(ROUND_SECONDS);
  results[`Round ${round}`] = { ...summarize(result), 'Dashboards per second': Math.round(result.requests.average / DASHBOARD.length) };
}
results['New readings'] = summarize(await reporting);
await checkDashboards();
console.table(results);
