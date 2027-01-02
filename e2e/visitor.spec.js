import { chosenServer, expect, fleet, inShort, openDemo, realServer, test, title } from './helpers.js';

test('a visitor sees live servers, and looks around the demo without changing it', async ({ page }) => {
  await page.goto('/');
  await expect(title(page)).toHaveText('Catch the failure before your users do.');
  await expect(realServer(page, 'db-01')).toContainText('Critical');

  await openDemo(page);
  await expect(title(page)).toHaveText('db-01 needs attention.');
  await expect(chosenServer(page)).toContainText('Memory is at 95.5%. Check for a memory leak');
  await expect(page.getByRole('link', { name: 'Add server' })).toHaveCount(0);

  await fleet(page).getByRole('link', { name: 'web-01' }).click();
  await expect(chosenServer(page)).toContainText('web-01');
  await expect(inShort(page)).toContainText('web-01');
  await expect(inShort(page)).toContainText('Nothing to do');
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
  await expect(title(page)).toHaveText('Catch the failure before your users do.');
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
  await page.getByRole('button', { name: 'Download report for web-01' }).click();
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
  // The newest ten minutes may just have begun, without a reading, so this goes one further.
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /^\d\d:\d\d: CPU [\d.]+%, at most [\d.]+%; Memory [\d.]+%/);
  // Ten hours back, the machine did not report.
  for (let step = 0; step < 60; step += 1) await page.keyboard.press('ArrowLeft');
  await expect(chart).toHaveAttribute('aria-valuetext', /: CPU no reading; Memory no reading/);
  await page.keyboard.press('Escape');
  await expect(chart).toHaveAttribute('aria-valuenow', '143');
});

test.describe('pictures of the page', () => {
  // To take a picture, Playwright adds a style to the page in Safari's engine, and the
  // site's security rules refuse it. Every other test runs with those rules.
  test.use({ bypassCSP: true });

  test('pages move, but hold still for people who want less motion', async ({ page }) => {
    const canvas = page.locator('canvas');
    const movesOnItsOwn = async () => {
      const before = await canvas.screenshot();
      await page.waitForTimeout(700);
      return !before.equals(await canvas.screenshot());
    };
    await page.goto('/');
    const cannotDraw = page.getByText('This browser cannot draw the 3D view.');
    await expect(canvas.or(cannotDraw)).toBeVisible();
    test.skip(await cannotDraw.isVisible(), 'this browser has no WebGL');
    // The picture is drawn again when the servers and the typeface arrive, but then it rests.
    await expect.poll(movesOnItsOwn).toBe(false);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.reload();
    await expect(canvas).toBeVisible();
    // A computer without a graphics chip may be too slow. Then the hall has to notice it.
    const isTooSlow = async () => (await canvas.getAttribute('data-motion')) === 'too slow';
    await expect.poll(async () => (await movesOnItsOwn()) || isTooSlow(), { timeout: 30_000 }).toBe(true);
  });
});

test('a visitor sees what is usual, how a decision is made, and practises a failure', async ({ page }) => {
  await openDemo(page);
  const menu = page.getByRole('navigation', { name: 'Main' });
  await menu.getByRole('link', { name: 'Parameters' }).click();
  await expect(title(page)).toContainText('Memory');
  await page.getByRole('button', { name: /^CPU/ }).click();
  await expect(page.getByRole('region', { name: 'On db-01 CPU' })).toContainText('Warning from75%');
  await page.getByRole('group', { name: 'Server' }).getByRole('button', { name: 'web-01' }).click();
  await expect(page).toHaveURL(/server=/);
  await expect(title(page)).toContainText('web-01');

  // The chosen server comes along to the next page.
  await menu.getByRole('link', { name: 'Decisions' }).click();
  await expect(title(page)).toHaveText('db-01: free memory.');
  const decision = page.getByRole('region', { name: 'How it decided for' });
  await expect(decision).toContainText('So nothing is wrong.');
  await page.getByRole('button', { name: 'db-01' }).click();
  await expect(decision).toContainText('Free memory (chosen)');
  await expect(decision).toContainText(/That alone brings the score from \d+ to \d+/);

  await menu.getByRole('link', { name: 'Lab' }).click();
  const practice = page.getByRole('region', { name: 'Practise a failure', exact: true });
  await expect(practice).toContainText('Healthy');
  await practice.getByRole('slider', { name: 'Minute' }).fill('60');
  await expect(practice).toContainText('Critical');
  await expect(practice).toContainText('What to learn:');
  await page.getByRole('button', { name: 'Full disk' }).click();
  await expect(page.getByRole('region', { name: 'Your server', exact: true })).toContainText('91');
  // None of that has touched a real server.
  await menu.getByRole('link', { name: 'Live' }).click();
  await expect(fleet(page).getByRole('link', { name: 'web-01' })).toContainText('Healthy');
});

test('a visitor watches a past problem build up again', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Replay' }).click();
  await page.getByRole('link', { name: 'Replay db-01, Memory reached 93.4%' }).click();
  await expect(page).toHaveURL(/at=/);
  await expect(title(page)).toHaveText('Replay of db-01');

  // It opens ten minutes before the alert, when nothing was wrong yet.
  const moment = page.getByRole('slider', { name: 'Moment' });
  await expect(moment).toHaveValue('20');
  await expect(moment).toHaveAttribute('aria-valuetext', /^\d\d:\d\d: risk \d+, Healthy$/);
  await page.getByRole('button', { name: 'Fast' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('region', { name: 'At this moment' })).toContainText('Critical', { timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Again' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('region', { name: 'At this moment' })).toContainText('Healthy');

  const story = page.getByRole('region', { name: 'What happened to db-01' });
  await expect(story).toContainText(/Memory rose from [\d.]+% to 9[\d.]+% within \d+ minutes/);
  await story.getByRole('button', { name: /The worst moment/ }).click();
  await expect(moment).toHaveAttribute('aria-valuetext', /Critical$/);

  // The address leads back to the same moment, and other servers can be seen there too.
  await page.reload();
  await expect(moment).toHaveValue('20');
  await fleet(page).getByRole('link', { name: 'web-01' }).click();
  await expect(title(page)).toHaveText('Replay of web-01');
  await expect(moment).toHaveValue('20');
});

test('the walkthrough leads through the pages', async ({ page, isMobile }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Present' }).click();
  const guide = page.getByRole('complementary', { name: 'Walkthrough' });
  await expect(guide).toContainText('1 of 9');
  const next = guide.getByRole('button', { name: 'Next' });
  for (let step = 2; step <= 9; step += 1) {
    if (isMobile || step % 2) await next.click();
    else await page.keyboard.press('ArrowRight');
    await expect(guide).toContainText(`${step} of 9`);
    await expect(page.locator('.tour-target')).toBeInViewport();
  }
  await expect(title(page)).toHaveText('From a machine to this page.');
  await guide.getByRole('button', { name: 'Finish' }).click();
  await expect(guide).toHaveCount(0);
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
