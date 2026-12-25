import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { APP_URL, sixOf, pause, READING, startBackend, startMailServer, until } from './helpers.js';

const mailServer = await startMailServer();
const backend = await startBackend({ SMTP_HOST: 'localhost', SMTP_PORT: mailServer.port, MAIL_FROM: 'alerts@sentinel.test' });
const { addServer, call, sendReadings, signUp } = backend;
const { query } = await import('../config/db.js');
const { checkSilentServers, findChanges, sendAlertEmails } = await import('../services/alertService.js');

after(async () => {
  await backend.stop();
  mailServer.stop();
});

const alertsOf = async (session, filter = '') => (await call('GET', `/api/alerts${filter}`, { session })).data;
// For users whose email address is confirmed. The confirmation email is left aside.
async function signUpVerified(name) {
  const session = await signUp(name);
  const { secret } = await mailServer.next(`${name}@example.test`);
  assert.equal((await call('POST', '/auth/verify-email', { body: { secret } })).status, 200);
  return session;
}
const goSilent = (id, minutes) => query('UPDATE servers SET last_seen_at = NOW() - make_interval(mins => $2) WHERE id = $1', [id, minutes]);

test('an alert opens, gets worse and closes, but does not flicker', () => {
  const disk = (reading) => [{ key: 'disk', reading, warning: 80, critical: 92 }];
  const open = (severity) => [{ cause: 'disk', severity }];
  const what = (reading, openAlerts) => findChanges(disk(reading), openAlerts).map(({ change, severity }) => [change, severity].join(' ').trim());

  assert.deepEqual(what(79.9, []), []);
  assert.deepEqual(what(80, []), ['open warning']);
  assert.deepEqual(what(92, []), ['open critical']);
  assert.deepEqual(what(85, open('warning')), []);
  assert.deepEqual(what(93, open('warning')), ['raise']);
  assert.deepEqual(what(93, open('critical')), []);
  // Just below the limit is not calm yet.
  assert.deepEqual(what(76, open('critical')), []);
  assert.deepEqual(what(74, open('critical')), ['close']);
  // A server that reports is not offline any more, whatever else is wrong.
  assert.deepEqual(findChanges([], [{ cause: 'offline', severity: 'critical' }]), [{ change: 'close', cause: 'offline' }]);
});

test('a lasting problem opens one alert, a short spike does not', async () => {
  const session = await signUp('watcher');
  const [busy, calm] = [await addServer(session, 'busy'), await addServer(session, 'calm')];
  assert.equal((await sendReadings(busy.apiKey, sixOf({ ram: 95 }))).status, 202);
  assert.equal((await sendReadings(calm.apiKey, [...sixOf({}).slice(0, 5), { ...READING, ram: 99 }])).status, 202);

  const [alert, ...others] = await alertsOf(session);
  assert.equal(others.length, 0);
  assert.deepEqual([alert.serverId, alert.cause, alert.severity, alert.message, alert.closedAt], [busy.id, 'ram', 'critical', 'Memory reached 95%', null]);
  assert.match(alert.advice, /memory leak/);

  // The problem continues, so nothing new opens. When it is over, the alert closes.
  await pause(1100);
  await sendReadings(busy.apiKey, sixOf({ ram: 96 }));
  assert.equal((await alertsOf(session)).length, 1);
  await pause(1100);
  await sendReadings(busy.apiKey, sixOf({ ram: 40 }));
  assert.deepEqual(await alertsOf(session, '?state=open'), []);
  assert.ok((await alertsOf(session, '?state=closed'))[0].closedAt);
});

test('a server with too few readings, or only old ones, opens no alert', async () => {
  const session = await signUp('beginner');
  const [fresh, late] = [await addServer(session, 'fresh'), await addServer(session, 'late')];
  await sendReadings(fresh.apiKey, sixOf({ cpu: 100 }).slice(3));
  // Collected while the connection was down.
  await sendReadings(late.apiKey, sixOf({ cpu: 100 }).map((reading) => ({ ...reading, ageSeconds: reading.ageSeconds + 3600 })));
  assert.deepEqual(await alertsOf(session), []);
});

test('alerts can be filtered and paged, and strangers see none', async () => {
  const session = await signUp('reader');
  const [one, two] = [await addServer(session, 'one'), await addServer(session, 'two')];
  await sendReadings(one.apiKey, sixOf({ ram: 95, disk: 95 }));
  await sendReadings(two.apiKey, sixOf({ ram: 85 }));
  const all = await alertsOf(session);
  assert.deepEqual(all.map(({ serverId, severity }) => [serverId, severity]), [[two.id, 'warning'], [one.id, 'critical'], [one.id, 'critical']]);
  assert.equal((await alertsOf(session, `?server=${two.id}`)).length, 1);
  assert.equal((await alertsOf(session, '?state=closed')).length, 0);
  assert.deepEqual((await alertsOf(session, `?before=${all[0].id}`)).map(({ id }) => id), [all[1].id, all[2].id]);

  const stranger = await signUp('prying');
  assert.deepEqual(await alertsOf(stranger), []);
  assert.deepEqual(await alertsOf(stranger, `?server=${one.id}`), []);
  assert.equal((await call('GET', '/api/alerts?state=maybe', { session })).status, 400);
  assert.equal((await call('GET', '/api/alerts?server=1', { session })).status, 400);

  // The alerts of a deleted server are gone with it.
  await call('DELETE', `/api/servers/${two.id}`, { session });
  assert.deepEqual((await alertsOf(session)).map(({ serverId }) => serverId), [one.id, one.id]);
});

test('a silent server opens an alert, unless its owner does not want that', async () => {
  const session = await signUp('sleeper');
  const [tower, laptop, unused] = [await addServer(session, 'tower'), await addServer(session, 'laptop'), await addServer(session, 'unused')];
  for (const { apiKey } of [tower, laptop]) await sendReadings(apiKey, [READING]);
  assert.equal((await call('PATCH', `/api/servers/${laptop.id}`, { session, body: { offlineAlerts: false } })).status, 200);

  await goSilent(tower.id, 4);
  await checkSilentServers();
  assert.deepEqual(await alertsOf(session), [], 'a short break is no reason for an alert');
  for (const { id } of [tower, laptop]) await goSilent(id, 6);
  assert.equal((await checkSilentServers()).length, 1);
  assert.equal((await checkSilentServers()).length, 0, 'the same alert opens only once');
  assert.deepEqual((await alertsOf(session)).map(({ serverId, message }) => [serverId, message]), [[tower.id, 'Stopped reporting']]);
  assert.deepEqual(await alertsOf(session, `?server=${unused.id}`), []);

  await pause(1100);
  await sendReadings(tower.apiKey, [READING]);
  assert.deepEqual(await alertsOf(session, '?state=open'), []);
});

test('a server can have limits of its own, and only what is given changes', async () => {
  const session = await signUp('editor');
  const { id, apiKey } = await addServer(session, 'cache-1');
  await sendReadings(apiKey, sixOf({ ram: 95 }));
  const show = async () => (await call('GET', `/api/servers/${id}`, { session })).data;
  const change = (body, by = session) => call('PATCH', `/api/servers/${id}`, { session: by, body });
  assert.equal((await show()).status, 'Critical');
  assert.equal((await alertsOf(session, '?state=open')).length, 1);

  // This machine is meant to use nearly all of its memory.
  assert.equal((await change({ ramLimit: 99 })).status, 200);
  const changed = await show();
  assert.deepEqual([changed.status, changed.ramLimit, changed.cpuLimit, changed.name, changed.role], ['Warning', 99, null, 'cache-1', 'Application']);
  assert.deepEqual(await alertsOf(session, '?state=open'), []);

  assert.equal((await change({ name: ' cache-2 ', role: 'Cache' })).status, 200);
  assert.equal((await change({ ramLimit: null })).status, 200);
  const again = await show();
  assert.deepEqual([again.status, again.ramLimit, again.name, again.role, again.environment], ['Critical', null, 'cache-2', 'Cache', 'production']);

  for (const wrong of [{}, { cpuLimit: 5 }, { cpuLimit: '90' }, { diskLimit: 101 }, { name: '' }, { role: ' ' }]) {
    assert.equal((await change(wrong)).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await change({ name: 'taken' }, await signUp('intruder'))).status, 404);
});

test('a serious alert is emailed once, and so is its end', async () => {
  const session = await signUpVerified('mailed');
  const { id, apiKey } = await addServer(session, 'web <1>');
  await sendReadings(apiKey, sixOf({ disk: 95, ram: 85 }));
  // As if two backends did this at the same moment.
  await Promise.all([sendAlertEmails(), sendAlertEmails()]);
  await sendAlertEmails();
  const { text } = await mailServer.next('mailed@example.test');
  assert.match(text, /Subject: web <1>: Disk reached 95%/);
  assert.ok(text.includes(`${APP_URL}/servers/${id}`));
  assert.ok(text.includes('Open web &#60;1&#62;'), 'names are harmless in the HTML version');
  assert.equal(mailServer.countFor('mailed@example.test'), 0, 'neither twice nor for a mere warning');

  await pause(1100);
  await sendReadings(apiKey, sixOf({}));
  await sendAlertEmails();
  assert.match((await mailServer.next('mailed@example.test')).text, /Subject: Resolved: web <1>: Disk is back to normal/);

  // The problem is back within the hour: no email yet, but it is not forgotten.
  await pause(1100);
  await sendReadings(apiKey, sixOf({ disk: 95 }));
  await sendAlertEmails();
  assert.equal(mailServer.countFor('mailed@example.test'), 0);
  await query("UPDATE alerts SET opened_email_at = opened_email_at - INTERVAL '61 minutes' WHERE server_id = $1", [id]);
  await sendAlertEmails();
  assert.match((await mailServer.next('mailed@example.test')).text, /Disk reached 95%/);
});

test('no email goes to unconfirmed addresses, or to users who do not want it', async () => {
  const [unconfirmed, quiet] = [await signUp('unconfirmed'), await signUpVerified('quiet')];
  const changed = await call('PATCH', '/api/account', { session: quiet, body: { emailAlerts: false } });
  assert.deepEqual([changed.data.user.emailAlerts, changed.data.user.name], [false, 'quiet']);
  await mailServer.next('unconfirmed@example.test');

  for (const session of [unconfirmed, quiet]) await sendReadings((await addServer(session)).apiKey, sixOf({ disk: 95 }));
  await sendAlertEmails();
  await pause(100);
  assert.deepEqual([mailServer.countFor('unconfirmed@example.test'), mailServer.countFor('quiet@example.test')], [0, 0]);
});

test('an email waits while the mail server is away', async () => {
  const session = await signUpVerified('patient');
  await sendReadings((await addServer(session)).apiKey, sixOf({ cpu: 99 }));
  mailServer.setAway(true);
  await sendAlertEmails();
  mailServer.setAway(false);
  await sendAlertEmails();
  assert.equal(mailServer.countFor('patient@example.test'), 0, 'the mail server gets a rest first');
  await sendAlertEmails(Date.now() + 11 * 60_000);
  assert.match((await mailServer.next('patient@example.test')).text, /Subject: web-1: CPU reached 99%/);
});

test('a new alert shows up on open dashboards at once', async () => {
  const session = await signUp('live');
  const { apiKey } = await addServer(session);
  const dashboard = backend.watch(session);
  await until(dashboard.countUpdates);
  await sendReadings(apiKey, sixOf({ disk: 95 }));
  await until(() => dashboard.servers()[0].alerts.length === 1);
  assert.equal(dashboard.servers()[0].alerts[0].message, 'Disk reached 95%');
  dashboard.close();
});
