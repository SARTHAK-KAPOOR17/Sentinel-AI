// Tests the pages in real browsers, with a separate copy of the app in Docker.
// Usage: npm run test:pages (Docker must be running)
// Options of Playwright can follow, for example: npm run test:pages -- --headed
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { prepareTestCopy } from '../scripts/test-copy.mjs';

const pathTo = (name) => fileURLToPath(new URL(name, import.meta.url));
const copy = await prepareTestCopy('sentinel-page-test', {
  settings: { DEMO_LOGIN: 'true', MAIL_PORT: '127.0.0.1:0' },
  files: ['e2e/compose.mail.yml']
});

try {
  console.log('Starting a separate copy of the app...');
  copy.start();
  const { status } = spawnSync(process.execPath, [pathTo('../node_modules/@playwright/test/cli.js'), 'test', '--config', pathTo('playwright.config.js'), ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: {
      ...process.env,
      SITE_URL: copy.url,
      MAIL_URL: `http://${copy.compose(['port', 'mail', '8025']).trim()}`,
      DEMO_KEYS: copy.runInBackend(readFileSync(pathTo('seed.mjs')))
    }
  });
  process.exitCode = status ?? 1;
  if (status) {
    mkdirSync(pathTo('../test-results'), { recursive: true });
    writeFileSync(pathTo('../test-results/containers.log'), copy.compose(['logs', '--no-color']));
    console.log('Traces of the pages and the logs of the containers are in test-results/.');
  }
} finally {
  copy.remove();
}
