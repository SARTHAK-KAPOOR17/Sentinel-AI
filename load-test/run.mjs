// Load test: 100 signed-in users at once, measured with autocannon.
// Usage: npm run load-test (Docker must be running)
// Tests a separate copy of the app with made-up data, and removes it afterwards.
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { prepareTestCopy } from '../scripts/test-copy.mjs';

const PROJECT = 'sentinel-load-test';
const USERS = 100;
const SERVERS_PER_USER = 3;
const READINGS_PER_SERVER = 8 * 360; // 8 hours, one every 10 seconds

const pathTo = (name) => fileURLToPath(new URL(name, import.meta.url));
const copy = await prepareTestCopy(PROJECT, {
  // These users never pause, so the normal limits would stop them.
  settings: { DEMO_LOGIN: 'false', API_REQUESTS_PER_MINUTE: '1000000' }
});

// PostgreSQL's own count of finished transactions. Every query here is one.
const COUNT = "SELECT pg_stat_clear_snapshot(), xact_commit FROM pg_stat_database WHERE datname = 'sentinel_ai'";
const countQueries = () =>
  Number(copy.compose(['exec', '-T', 'db', 'psql', '-U', 'sentinel', '-d', 'sentinel_ai', '-Atc', COUNT]).split('|').at(-1));

try {
  console.log('Starting a separate copy of the app...');
  copy.start();

  const servers = USERS * SERVERS_PER_USER;
  const readings = (servers * READINGS_PER_SERVER).toLocaleString('en');
  console.log(`Adding ${USERS} users, ${servers} servers and ${readings} readings...`);
  const people = copy.runInBackend(readFileSync(pathTo('seed.mjs')), [`${USERS}`, `${SERVERS_PER_USER}`, `${READINGS_PER_SERVER}`]);

  console.log('Measuring for about a minute...');
  const queriesBefore = countQueries();
  // autocannon runs in the app's own Docker network. From outside, Docker
  // Desktop's port forwarding would slow down the result.
  const report = copy.docker(
    [
      'run', '--rm', '--interactive', '--network', `${PROJECT}_default`, '--workdir', '/test',
      '--mount', `type=bind,source=${pathTo('../node_modules')},target=/test/node_modules,readonly`,
      '--mount', `type=bind,source=${pathTo('measure.mjs')},target=/test/measure.mjs,readonly`,
      'node:26-alpine', 'node', 'measure.mjs'
    ],
    people
  );
  const queries = (countQueries() - queriesBefore).toLocaleString('en');
  console.log(`${report}\nDatabase queries during the test: ${queries}.\nThe app and the test shared one computer: ${cpus()[0].model.trim()}.`);
} finally {
  copy.remove();
}
