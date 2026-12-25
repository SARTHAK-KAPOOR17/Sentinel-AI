import { expect, openDemo, test, title } from './helpers.js';

test('a visitor sees live servers, and looks around the demo without changing it', async ({ page }) => {
  await page.goto('/');
  await expect(title(page)).toHaveText('Know when a server needs you.');
  const demo = page.getByRole('region', { name: 'The demo, right now' });
  await expect(demo.getByRole('listitem')).toHaveCount(3);
  await expect(demo.getByRole('listitem').first()).toContainText('db-01');

  await openDemo(page);
  await expect(page.getByText('Memory is at 95.5%. Check for a memory leak')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add a server' })).toHaveCount(0);

  await page.getByRole('link', { name: 'web-01' }).first().click();
  await expect(title(page)).toHaveText('web-01');
  await expect(page.getByRole('button', { name: 'Change' })).toHaveCount(0);
  await expect(page.getByRole('slider')).toHaveCount(6);
  await page.getByRole('button', { name: '7 days' }).click();
  await expect(page).toHaveURL(/range=7d/);
  await page.getByRole('button', { name: 'Table' }).click();
  await expect(page.getByRole('region', { name: 'Readings as a table' }).getByRole('row')).toHaveCount(169);

  await page.getByRole('link', { name: 'Alerts' }).click();
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('db-01: Memory reached 95.5%');

  await page.goto('/servers/new');
  await expect(title(page)).toHaveText('Watch your own machines');
  await page.getByRole('button', { name: 'Leave the demo' }).click();
  await expect(title(page)).toHaveText('Know when a server needs you.');
});

test('charts can be read with the keyboard, and show breaks', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('link', { name: 'web-01' }).first().click();
  const chart = page.getByRole('slider', { name: 'CPU over time' });
  await chart.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /^\d+:\d\d\s[AP]M: average \d+%, highest \d+%$/);
  // Ten hours back, the machine did not report.
  for (let step = 0; step < 60; step += 1) await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /: no readings$/);
  await page.keyboard.press('Escape');
  await expect(chart).toHaveAttribute('aria-valuetext', /^average/);
});

test('the colours follow the system until someone changes them', async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/privacy');
  const dark = await background();
  await page.getByRole('button', { name: 'Use light colours' }).click();
  expect(await background()).not.toBe(dark);
  await page.reload();
  expect(await background()).not.toBe(dark);
  await page.getByRole('button', { name: 'Use dark colours' }).click();
  expect(await background()).toBe(dark);
  await page.emulateMedia({ colorScheme: 'light' });
  expect(await background()).not.toBe(dark);
  await expect(page.getByRole('button', { name: 'Use dark colours' })).toBeVisible();
});

test('pages that do not exist say so', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(title(page)).toHaveText('There is no page here.');
  await openDemo(page);
  await page.goto('/servers/00000000-0000-4000-8000-000000000000');
  await expect(title(page)).toHaveText('This server does not exist.');
});

test('a failed sign-in with Google or GitHub is explained', async ({ page }) => {
  await page.goto('/?error=email_in_use');
  await expect(page.getByRole('alert')).toContainText('There is already an account with this email address.');
});
