import { test as base, expect } from '@playwright/test';

export { expect };
export const PASSWORD = 'page-test-password';
const { SITE_URL, MAIL_URL } = process.env;

// Every test fails if the browser reports an error on a page, for example because
// the security rules of the site have blocked something. Refused requests, such as a
// wrong password, are not errors.
export const test = base.extend({
  page: async ({ page }, use) => {
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/status of 4\d\d/.test(message.text())) errors.push(message.text());
    });
    await use(page);
    expect(errors, 'errors in the browser').toEqual([]);
  }
});

export const title = (page) => page.getByRole('heading', { level: 1 });
// The parts of the dashboard that show the chosen server, and all servers.
export const chosenServer = (page) => page.getByRole('region', { name: 'Selected server' });
// A server of the demo, on the start page.
export const realServer = (page, name) => page.getByRole('listitem').filter({ hasText: name });
// The same server in short, beside the 3D view.
export const inShort = (page) => page.getByRole('region', { name: 'In short' });
export const fleet = (page) => page.getByRole('region', { name: 'Server fleet' });

let count = 0;
export async function signUp(page) {
  count += 1;
  const email = `user-${process.pid}-${Date.now()}-${count}@example.test`;
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill('Priya Test');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(title(page)).toHaveText('No servers yet');
  return email;
}

export async function signIn(page, email, password) {
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

export async function openDemo(page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open the live demo' }).first().click();
  await expect(chosenServer(page)).toContainText('db-01');
}

// Reports like the agent of a machine. A server is judged by the average of its last
// minute, so a problem needs more than one reading.
export const LAST_MINUTE = Array.from({ length: 12 }, (_, index) => 55 - 5 * index);
export async function sendReadings(key, values, ages = [0]) {
  const readings = ages.map((ageSeconds) => ({ ageSeconds, cpu: 22, ram: 48, disk: 40, network: 35, latency: 18, processes: 180, uptimeHours: 90, ...values }));
  const send = () =>
    fetch(`${SITE_URL}/ingest/telemetry`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ host: { hostname: 'test-machine', os: 'Linux 6.8' }, readings })
    });
  let response = await send();
  if (response.status === 429) {
    // An agent may report once per second.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    response = await send();
  }
  expect(response.status, await response.text()).toBe(202);
}

export const readKey = async (page) => (await page.locator('pre').first().textContent()).match(/SENTINEL_API_KEY=([\w-]+)/)[1];

// Adds a server through the form, and returns its key.
export async function addServer(page, name) {
  await page.goto('/servers/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Add the server' }).click();
  await expect(title(page)).toHaveText(`Connect ${name}`);
  return readKey(page);
}

// Waits for an email in the test mailbox, and returns its text.
export async function readMail(to, subject) {
  let found;
  await expect
    .poll(
      async () => {
        const response = await fetch(`${MAIL_URL}/api/v1/search?query=${encodeURIComponent(`to:"${to}" subject:"${subject}"`)}`);
        [found] = (await response.json()).messages;
        return Boolean(found);
      },
      { message: `an email about "${subject}"`, timeout: 40_000 }
    )
    .toBe(true);
  return (await (await fetch(`${MAIL_URL}/api/v1/message/${found.ID}`)).json()).Text;
}
export const linkIn = (mail) => mail.match(/https?:\S+/)[0];
