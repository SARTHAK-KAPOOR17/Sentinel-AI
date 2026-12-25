import { defineConfig, devices } from '@playwright/test';

const { CI, SITE_URL, TEST_BROWSER } = process.env;
if (!SITE_URL) throw new Error('Start these tests with: npm run test:pages');

// TEST_BROWSER=msedge or chrome uses the one that is installed already. Without it, run
// "npx playwright install chromium webkit" once. WebKit is the engine of Safari.
const desktop = { ...devices['Desktop Chrome'], channel: TEST_BROWSER };
const phone = TEST_BROWSER ? { ...devices['Pixel 7'], channel: TEST_BROWSER } : devices['iPhone 15'];

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  globalSetup: './demo-machines.js',
  forbidOnly: Boolean(CI),
  fullyParallel: true,
  retries: CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['github'], ['list'], ['html', { outputFolder: '../playwright-report', open: 'never' }]] : 'list',
  // Tests cannot click something that keeps moving. One of them checks the animations.
  use: { baseURL: SITE_URL, locale: 'en-US', trace: 'retain-on-failure', contextOptions: { reducedMotion: 'reduce' } },
  projects: [
    { name: 'desktop', use: desktop },
    { name: 'phone', use: phone }
  ]
});
