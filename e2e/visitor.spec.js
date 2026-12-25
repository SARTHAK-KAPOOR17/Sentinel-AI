import { chosenServer, expect, fleet, openDemo, test, title } from './helpers.js';

test('a visitor sees live servers, and looks around the demo without changing it', async ({ page }) => {
  await page.goto('/');
  await expect(title(page)).toHaveText('Welcome back');
  await expect(page.getByRole('button', { name: 'View the live demo' })).toContainText('db-01 needs attention.');

  await openDemo(page);
  await expect(title(page)).toHaveText('Server health, live');
  await expect(chosenServer(page)).toContainText('Memory is at 95.5%. Check for a memory leak');
  await expect(page.getByRole('link', { name: 'Add server' })).toHaveCount(0);

  await fleet(page).getByRole('link', { name: 'web-01' }).click();
  await expect(chosenServer(page)).toContainText('web-01');
  await expect(chosenServer(page)).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Change settings' })).toHaveCount(0);
  await expect(chosenServer(page).getByRole('slider', { name: 'over time' })).toHaveCount(4);
  await page.getByRole('button', { name: '7 days' }).click();
  await expect(page).toHaveURL(/range=7d/);
  await page.getByRole('button', { name: 'Table' }).click();
  await expect(page.getByRole('region', { name: 'Readings as a table' }).getByRole('row')).toHaveCount(169);

  await page.getByRole('link', { name: 'Alerts', exact: false }).first().click();
  await expect(page.getByRole('main').getByRole('listitem').first()).toContainText('Memory reached 95.5%');

  await page.goto('/servers/new');
  await expect(title(page)).toHaveText('Watch your own machines');
  await page.getByRole('button', { name: 'Leave the demo' }).click();
  await expect(title(page)).toHaveText('Welcome back');
});

test('a visitor tries out what more load would do, and takes a report along', async ({ page }) => {
  await openDemo(page);
  await fleet(page).getByRole('link', { name: 'web-01' }).click();
  await expect(chosenServer(page)).toContainText('All resources are below their warning limits.');
  await page.getByRole('slider', { name: 'Extra CPU' }).fill('60');
  await page.getByRole('button', { name: 'Calculate' }).click();
  await expect(chosenServer(page).getByText('CPU is at 91%.')).toBeVisible();
  // It was only a question: the server itself is as fine as before.
  await expect(chosenServer(page)).toContainText('All resources are below their warning limits.');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download PDF report' }).click();
  expect((await download).suggestedFilename()).toBe('web-01-report.pdf');

  await page.getByRole('button', { name: 'Generate incident report' }).click();
  await expect(page.getByRole('log')).toContainText('INCIDENT REPORT: web-01');
  await expect(page.getByRole('log')).toContainText('Prepared for');
});

test('charts can be read with the keyboard, and show breaks', async ({ page }) => {
  await openDemo(page);
  await fleet(page).getByRole('link', { name: 'web-01' }).click();
  await page.getByRole('button', { name: '24 hours' }).click();
  const chart = page.getByRole('slider', { name: 'Resource use over time' });
  // Until the day has loaded, the chart still shows the last minutes.
  await expect(chart).toHaveAttribute('aria-valuemax', '143');
  await chart.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /^\d\d:\d\d: CPU [\d.]+%, at most [\d.]+%; Memory [\d.]+%/);
  // Ten hours back, the machine did not report.
  for (let step = 0; step < 60; step += 1) await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /: CPU no reading; Memory no reading/);
  await page.keyboard.press('Escape');
  await expect(chart).toHaveAttribute('aria-valuetext', /: CPU [\d.]+%/);
});

test('pages move, but hold still for people who want less motion', async ({ page }) => {
  const picture = () => page.evaluate(() => document.querySelector('canvas').toDataURL());
  const movesOnItsOwn = async () => {
    const before = await picture();
    await page.waitForTimeout(500);
    return (await picture()) !== before;
  };
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  // The picture is drawn again when the card gets its final size, but then it rests.
  await expect.poll(movesOnItsOwn).toBe(false);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await expect(page.locator('canvas')).toBeVisible();
  await expect.poll(movesOnItsOwn).toBe(true);
  expect(await page.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0);
});

test('pages that do not exist say so', async ({ page }) => {
  await page.goto('/no-such-page');
  await expect(title(page)).toHaveText('There is no page here');
  await openDemo(page);
  await page.goto('/servers/00000000-0000-4000-8000-000000000000');
  await expect(title(page)).toHaveText('This server does not exist');
});

test('a failed sign-in with Google or GitHub is explained', async ({ page }) => {
  await page.goto('/?error=email_in_use');
  await expect(page.getByRole('alert')).toContainText('There is already an account with this email address.');
});
