import { addServer, chosenServer, expect, LAST_MINUTE, linkIn, PASSWORD, readKey, readMail, sendReadings, signIn, signUp, test, title } from './helpers.js';

test('a user connects a machine, and gets an email when it needs attention', async ({ page }) => {
  const email = await signUp(page);
  await page.goto(linkIn(await readMail(email, 'Confirm your email address')));
  await expect(title(page)).toHaveText('Your email address is confirmed');

  const key = await addServer(page, 'build-01');
  await sendReadings(key, {});
  // From here on, the page changes without being loaded again.
  await expect(title(page)).toHaveText('build-01 is connected');
  await page.getByRole('link', { name: 'See its readings' }).click();
  await expect(chosenServer(page)).toContainText('All resources are below their warning limits.');

  await sendReadings(key, { cpu: 99 }, LAST_MINUTE);
  await expect(chosenServer(page)).toContainText(/CPU is at 9\d/);
  await expect(page).toHaveTitle('build-01: Critical | Sentinel AI');
  await expect(page.getByRole('link', { name: 'Alerts 1 open' })).toBeVisible();
  await expect(page.locator('link[rel=icon]')).toHaveAttribute('href', '/icon-alert.svg');

  const mail = await readMail(email, 'build-01');
  expect(mail).toContain('CPU');
  await sendReadings(key, { cpu: 12 }, LAST_MINUTE);
  await expect(chosenServer(page)).toContainText('All resources are below their warning limits.');
  await page.getByRole('link', { name: 'All alerts of the last year' }).click();
  await expect(title(page)).toHaveText('No open alerts');
  await expect(page.getByRole('region', { name: 'Alerts' }).getByRole('listitem')).toContainText('Resolved');

  // The link in the email also works for someone who has to sign in first.
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(title(page)).toHaveText('Catch the failure before your users do.');
  await page.goto(linkIn(mail));
  await expect(page.getByText('Sign in to see this page.')).toBeVisible();
  await signIn(page, email, PASSWORD);
  await expect(chosenServer(page)).toContainText('build-01');
  await expect(page).toHaveURL(/\/servers\//);
});

test('a server can be changed, get a new key, and be deleted', async ({ page }) => {
  await signUp(page);
  const key = await addServer(page, 'old-name');
  await sendReadings(key, { cpu: 55 }, LAST_MINUTE);
  await page.getByRole('link', { name: 'See its readings' }).click();

  const change = page.getByRole('button', { name: 'Change settings' });
  await change.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Name')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(change).toBeFocused();

  await change.click();
  await dialog.getByLabel('Name').fill('new-name');
  await dialog.getByLabel('CPU').fill('50');
  await dialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(chosenServer(page)).toContainText('new-name');
  await expect(page.getByText('Warning from 35%, critical from 50%')).toBeVisible();
  await expect(chosenServer(page)).toContainText('CPU is at 55%.');

  await page.getByRole('button', { name: 'Replace API key' }).click();
  await dialog.getByRole('button', { name: 'Get a new key' }).click();
  await expect(dialog.locator('pre').first()).toBeVisible();
  const newKey = await readKey(page);
  expect(newKey).not.toBe(key);
  await sendReadings(newKey, {});
  await expect(sendReadings(key, {})).rejects.toThrow();
  await dialog.getByRole('button', { name: 'Done' }).click();

  await page.getByRole('button', { name: 'Delete server' }).click();
  await dialog.getByRole('button', { name: 'Keep it' }).click();
  await expect(chosenServer(page)).toContainText('new-name');
  await page.getByRole('button', { name: 'Delete server' }).click();
  await dialog.getByRole('button', { name: 'Delete the server' }).click();
  await expect(title(page)).toHaveText('No servers yet');
});

test('a user changes the name and password, and deletes the account', async ({ page }) => {
  const email = await signUp(page);
  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByLabel('Name').fill('Priya Sharma');
  await page.getByRole('button', { name: 'Save the name' }).click();
  await expect(title(page)).toHaveText('Priya Sharma');

  await page.getByLabel('Current password').fill('not-my-password');
  await page.getByLabel('New password').fill('another-password');
  await page.getByRole('button', { name: 'Change the password' }).click();
  await expect(page.getByRole('alert')).toHaveText('The current password is not correct.');
  await page.getByLabel('Current password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Change the password' }).click();
  await expect(page.getByText('Your password is changed.')).toBeVisible();

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(title(page)).toHaveText('Catch the failure before your users do.');
  await page.goto('/login');
  await signIn(page, email, PASSWORD);
  await expect(page.getByRole('alert')).toBeVisible();
  await signIn(page, email, 'another-password');
  await expect(title(page)).toHaveText('No servers yet');

  await page.goto('/account');
  await page.getByRole('button', { name: 'Delete the account' }).click();
  await page.getByLabel('Your password').fill('another-password');
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByText('Your account and everything in it is deleted.')).toBeVisible();
  await signIn(page, email, 'another-password');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('a forgotten password is replaced, which signs out all other devices at once', async ({ page, browser }) => {
  const email = await signUp(page);

  const elsewhere = await browser.newPage();
  await elsewhere.goto('/forgot-password');
  await elsewhere.getByLabel('Email address').fill(email);
  await elsewhere.getByRole('button', { name: 'Send the link' }).click();
  await expect(title(elsewhere)).toHaveText('Look into your inbox');
  const link = linkIn(await readMail(email, 'password'));
  await elsewhere.goto(link);
  await elsewhere.getByLabel('New password').fill('a-new-password');
  await elsewhere.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(title(elsewhere)).toHaveText('No servers yet');

  // Without anybody touching it, the first page notices that its session has ended.
  await expect(page.getByText('Sign in to see this page.')).toBeVisible();

  await elsewhere.goto('about:blank');
  await elsewhere.goto(link);
  await elsewhere.getByLabel('New password').fill('yet-another-one');
  await elsewhere.getByRole('button', { name: 'Save and sign in' }).click();
  await expect(elsewhere.getByRole('alert')).toContainText('This link has expired or was already used.');
  await elsewhere.close();
});
