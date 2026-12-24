// Runs in a container beside the test copy, started by run.mjs.
// Reads the users that seed.mjs created from standard input, and prints the results.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import autocannon from 'autocannon';

const APP = 'http://web';
const WARM_UP_SECONDS = 5;
const ROUNDS = 3;
const ROUND_SECONDS = 20;
const AGENT_INTERVAL_SECONDS = 10;

const people = JSON.parse(readFileSync(0, 'utf8'));
const bearer = (token) => ({ authorization: `Bearer ${token}` });

// Every user must get exactly their own servers, with their history.
async function checkDashboards() {
  for (const { token, servers } of people) {
    const response = await fetch(`${APP}/api/dashboard`, { headers: bearer(token) });
    const dashboard = await response.json();
    assert.deepEqual(dashboard.servers.map(({ name }) => name), servers.map(({ name }) => name));
    assert.ok(dashboard.servers.every(({ status, history }) => status === 'Healthy' && history.length === 60));
  }
}

// Each connection is one signed-in user, who asks for their own dashboard
// again as soon as the last one has arrived.
function openDashboards(seconds) {
  let next = 0;
  return autocannon({
    url: `${APP}/api/dashboard`,
    connections: people.length,
    duration: seconds,
    setupClient: (client) => client.setHeaders({ ...bearer(people[next++].token), 'accept-encoding': 'gzip' })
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
    headers: { ...bearer(key), 'content-type': 'application/json' },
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

await checkDashboards();
const reporting = reportReadings(WARM_UP_SECONDS + ROUNDS * ROUND_SECONDS);
await openDashboards(WARM_UP_SECONDS);
const results = {};
for (let round = 1; round <= ROUNDS; round += 1) {
  results[`Dashboards, round ${round}`] = summarize(await openDashboards(ROUND_SECONDS));
}
results['New readings'] = summarize(await reporting);
await checkDashboards();
console.table(results);
