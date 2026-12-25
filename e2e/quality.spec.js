// What must be true on every page: it works for everybody, fits on the screen, and
// loads quickly.
import AxeBuilder from '@axe-core/playwright';
import { addServer, expect, openDemo, signUp, test, title } from './helpers.js';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];
// Other colours can only change the contrast.
const CHECKS = {
  light: (axe) => axe.withTags(RULES),
  dark: (axe) => axe.withRules(['color-contrast'])
};

async function checkPage(page, name) {
  for (const [colorScheme, choose] of Object.entries(CHECKS)) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await choose(new AxeBuilder({ page })).analyze();
    const problems = violations.flatMap(({ id, nodes }) => nodes.map(({ target, failureSummary }) => `${id}: ${target} ${failureSummary}`));
    expect.soft(problems, `${name} in ${colorScheme} colours`).toEqual([]);
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(overflow, `${name} sticks out of the screen`).toBeLessThanOrEqual(0);
}

test('pages for visitors', async ({ page }) => {
  const pages = {
    '/': 'Know when a server needs you.',
    '/?error=google_auth': 'Know when a server needs you.',
    '/sign-up': 'Create your account',
    '/forgot-password': 'Forgot your password?',
    '/reset-password': 'Choose a new password',
    '/verify-email': 'This link does not work.',
    '/privacy': 'Privacy',
    '/no-such-page': 'There is no page here.'
  };
  for (const [path, heading] of Object.entries(pages)) {
    await page.goto(path);
    await expect(title(page)).toHaveText(heading);
    if (path === '/') await expect(page.getByRole('region', { name: 'The demo, right now' })).toBeVisible();
    await checkPage(page, path);
  }
});

test('pages of the demo', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByRole('img', { name: 'Highest CPU use' })).toHaveCount(3);
  await checkPage(page, 'overview');

  for (const name of ['db-01', 'laptop']) {
    await page.goto('/dashboard');
    await page.getByRole('link', { name }).first().click();
    await expect(page.getByRole('slider', { name: 'CPU over time' })).toBeVisible();
    await checkPage(page, name);
  }
  await page.getByRole('button', { name: 'Table' }).click();
  await checkPage(page, 'readings as a table');

  await page.goto('/alerts');
  await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();
  await checkPage(page, 'alerts');
});

test('pages of an account', async ({ page }) => {
  await signUp(page);
  await checkPage(page, 'overview without servers');
  await addServer(page, 'a-server-whose-name-is-as-long-as-the-form-allows-60-letters');
  await checkPage(page, 'setup commands');
  await page.getByRole('link', { name: 'Do this later' }).click();
  await checkPage(page, 'overview of a waiting server');
  await page.getByRole('link', { name: /^a-server/ }).first().click();
  await checkPage(page, 'waiting server');
  await page.getByRole('button', { name: 'Change' }).click();
  await checkPage(page, 'dialog');
  await page.keyboard.press('Escape');
  await page.goto('/account');
  await expect(page.getByRole('heading', { name: 'Alert emails' })).toBeVisible();
  await checkPage(page, 'account');
});

test('pages do not jump while they load', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium measures this');
  // Like on a slow connection, so that everything arrives one after the other.
  await page.route(/\/(api|auth)\//, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 250));
    await route.continue();
  });
  const measureJumps = async (name, lastPart) => {
    await expect(lastPart).toBeVisible();
    const jumps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let sum = 0;
          new PerformanceObserver((list) => {
            for (const { hadRecentInput, value } of list.getEntries()) if (!hadRecentInput) sum += value;
          }).observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => resolve(sum), 600);
        })
    );
    // Google counts pages below 0.1 as good.
    expect.soft(jumps, name).toBeLessThan(0.1);
  };

  await page.goto('/');
  await measureJumps('start page', page.getByRole('region', { name: 'The demo, right now' }));
  await openDemo(page);
  await page.reload();
  await measureJumps('overview', page.getByRole('img', { name: 'Highest CPU use' }).first());
  await page.getByRole('link', { name: 'web-01' }).first().click();
  await expect(title(page)).toHaveText('web-01');
  await page.reload();
  await measureJumps('server', page.getByRole('region', { name: 'Alerts' }));
  await page.goto('/alerts');
  await measureJumps('alerts', page.getByRole('main').getByRole('listitem').first());
});

test('the start page is small', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'The demo, right now' })).toBeVisible();
  const kilobytes = await page.evaluate(() => {
    const sizes = performance.getEntriesByType('resource').map(({ name, encodedBodySize }) => [new URL(name).pathname.split('.').at(-1), encodedBodySize]);
    const sum = (wanted) => sizes.filter(([type]) => wanted(type)).reduce((total, [, size]) => total + size, 0) / 1000;
    return { scripts: sum((type) => type === 'js'), everything: sum(() => true) };
  });
  // The old version needed 235 kB of scripts alone.
  expect(kilobytes.scripts).toBeLessThan(120);
  expect(kilobytes.everything).toBeLessThan(200);
});
