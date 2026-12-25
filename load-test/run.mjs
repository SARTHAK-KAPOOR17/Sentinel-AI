// Load test: 100 signed-in users at once, measured with autocannon.
// Usage: npm run load-test (Docker must be running)
// Tests a separate copy of the app with made-up data, and removes it afterwards.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';

const PROJECT = 'sentinel-load-test';
const USERS = 100;
const SERVERS_PER_USER = 3;
const READINGS_PER_SERVER = 8 * 360; // 8 hours, one every 10 seconds

const pathTo = (name) => fileURLToPath(new URL(name, import.meta.url));
const secret = () => randomBytes(32).toString('hex');
const environment = {
  ...process.env,
  POSTGRES_PASSWORD: secret(),
  JWT_SECRET: secret(),
  SESSION_SECRET: secret(),
  APP_PORT: '127.0.0.1:0', // any free port
  DEMO_LOGIN: 'false',
  // These users never pause, so the normal limit per user would stop them.
  API_REQUESTS_PER_MINUTE: '1000000'
};

function docker(args, input) {
  const { status, stdout, error } = spawnSync('docker', args, {
    cwd: pathTo('..'),
    env: environment,
    input,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'inherit']
  });
  if (error || status !== 0) throw error || new Error(`"docker ${args[0]}" failed. Is Docker running?`);
  return stdout;
}

const compose = (args, input) =>
  docker(['compose', '--project-name', PROJECT, '--file', 'docker-compose.yml', '--progress', 'quiet', ...args], input);
// PostgreSQL's own count of finished transactions. Every query here is one.
const countQueries = () =>
  Number(compose(['exec', '-T', 'db', 'psql', '-U', 'sentinel', '-d', 'sentinel_ai', '-Atc', "SELECT pg_stat_clear_snapshot(), sum(xact_commit) FROM pg_stat_database WHERE datname = 'sentinel_ai'"]).split('|').at(-1));
const removeTestCopy = () => compose(['down', '--volumes', '--rmi', 'local']);

process.once('SIGINT', () => {
  removeTestCopy();
  process.exit(130);
});

try {
  console.log('Starting a separate copy of the app...');
  removeTestCopy();
  compose(['up', '--build', '--detach', '--wait']);

  const servers = USERS * SERVERS_PER_USER;
  const readings = (servers * READINGS_PER_SERVER).toLocaleString('en');
  console.log(`Adding ${USERS} users, ${servers} servers and ${readings} readings...`);
  const people = compose(
    ['exec', '-T', '--env', 'LOG_LEVEL=silent', 'backend', 'node', '--input-type=module', '-', `${USERS}`, `${SERVERS_PER_USER}`, `${READINGS_PER_SERVER}`],
    readFileSync(pathTo('seed.mjs'))
  );

  console.log('Measuring for about a minute...');
  const queriesBefore = countQueries();
  // autocannon runs in the app's own Docker network. From outside, Docker
  // Desktop's port forwarding would slow down the result.
  const report = docker(
    [
      'run', '--rm', '--interactive', '--network', `${PROJECT}_default`, '--workdir', '/test',
      '--mount', `type=bind,source=${pathTo('../node_modules')},target=/test/node_modules,readonly`,
      '--mount', `type=bind,source=${pathTo('measure.mjs')},target=/test/measure.mjs,readonly`,
      'node:26-alpine', 'node', 'measure.mjs'
    ],
    people
  );
  const queries = countQueries() - queriesBefore;
  const requests = [...report.matchAll(/round \d' +│ (\d+)/g)].reduce((sum, [, count]) => sum + Number(count), 0);
  console.log(`${report}\nDatabase queries during the test: ${queries.toLocaleString('en')} for ${requests.toLocaleString('en')} measured dashboards.\nThe app and the test shared one computer: ${cpus()[0].model.trim()}.`);
} finally {
  removeTestCopy();
}
