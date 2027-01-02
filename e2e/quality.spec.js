// What must be true on every page: it works for everybody, fits on the screen, and
// loads quickly.
import AxeBuilder from '@axe-core/playwright';
import { addServer, chosenServer, expect, fleet, openDemo, realServer, signUp, test, title } from './helpers.js';

const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

async function checkPage(page, name) {
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  const problems = violations.flatMap(({ id, nodes }) => nodes.map(({ target, failureSummary }) => `${id}: ${target} ${failureSummary}`));
  expect.soft(problems, name).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect.soft(overflow, `${name} sticks out of the screen`).toBeLessThanOrEqual(0);
}

test('pages for visitors', async ({ page }) => {
  const pages = {
    '/': 'Catch the failure before your users do.',
    '/login': 'Sign in',
    '/?error=google_auth': 'Sign in',
    '/sign-up': 'Create your account',
    '/forgot-password': 'Forgot your password?',
    '/reset-password': 'Choose a new password',
    '/verify-email': 'This link does not work',
    '/privacy': 'Privacy',
    '/no-such-page': 'There is no page here'
  };
  for (const [path, heading] of Object.entries(pages)) {
    await page.goto(path);
    await expect(title(page)).toHaveText(heading);
    if (path === '/') await expect(realServer(page, 'db-01')).toBeVisible();
    await checkPage(page, path);
  }
});

test('pages of the demo', async ({ page }) => {
  await openDemo(page);
  await expect(page.getByRole('img', { name: 'Highest CPU use' })).toHaveCount(3);
  await expect(page.getByRole('slider', { name: 'Resource use over time' })).toBeVisible();
  await checkPage(page, 'a server that needs attention');
  await fleet(page).getByRole('link', { name: 'laptop' }).click();
  await expect(chosenServer(page)).toContainText('These are its last values');
  await expect(page.getByRole('slider', { name: 'Resource use over time' })).toBeVisible();
  await checkPage(page, 'a server that is off');
  await page.getByRole('button', { name: 'Table' }).click();
  await checkPage(page, 'readings as a table');

  await page.goto('/alerts');
  await expect(page.getByRole('main').getByRole('listitem').first()).toBeVisible();
  await checkPage(page, 'alerts');

  for (const [path, part] of Object.entries({ '/parameters': 'The last 7 days', '/decisions': 'So what should happen?', '/lab': 'Practise a failure', '/replay': 'Problems to replay', '/how': 'Why it was built this way' })) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: part })).toBeVisible();
    await checkPage(page, path);
  }
  await page.getByRole('button', { name: 'Present' }).click();
  await expect(page.getByRole('complementary', { name: 'Walkthrough' })).toBeVisible();
  await expect(chosenServer(page)).toBeVisible();
  await checkPage(page, 'walkthrough');
});

test('pages of an account', async ({ page }) => {
  await signUp(page);
  await checkPage(page, 'dashboard without servers');
  await addServer(page, 'a-server-whose-name-is-as-long-as-the-form-allows-60-letters');
  await checkPage(page, 'setup commands');
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Live' }).click();
  await expect(chosenServer(page)).toContainText('Waiting for the first reading.');
  await checkPage(page, 'a server that has not reported yet');
  await page.getByRole('button', { name: 'Change settings' }).click();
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
  await measureJumps('start page', realServer(page, 'db-01'));
  await openDemo(page);
  await page.reload();
  await measureJumps('dashboard', page.getByRole('slider', { name: 'Resource use over time' }));
  await page.goto('/dashboard?range=24h');
  await measureJumps('dashboard with another range', page.getByRole('slider', { name: 'Resource use over time' }));
  await page.goto('/alerts');
  await measureJumps('alerts', page.getByRole('main').getByRole('listitem').first());
});

test('the start page is small', async ({ page }) => {
  await page.goto('/');
  await expect(realServer(page, 'db-01')).toBeVisible();
  const kilobytes = await page.evaluate(() => {
    const files = performance.getEntriesByType('resource').map(({ name, encodedBodySize }) => ({ name: new URL(name).pathname, size: encodedBodySize }));
    const is3D = ({ name }) => name.includes('/hall-');
    const sum = (wanted) => files.filter(wanted).reduce((total, { size }) => total + size, 0) / 1000;
    return { scripts: sum((file) => file.name.endsWith('.js') && !is3D(file)), everything: sum((file) => !is3D(file)), view: sum(is3D) };
  });
  // The first version needed 235 kB of scripts alone.
  expect(kilobytes.scripts).toBeLessThan(120);
  // 103 kB of this are the typeface, in every weight and width between narrow and wide.
  expect(kilobytes.everything).toBeLessThan(240);
  // The 3D view comes on top. It is asked for only after the page has been drawn.
  expect(kilobytes.view).toBeLessThan(160);
});
