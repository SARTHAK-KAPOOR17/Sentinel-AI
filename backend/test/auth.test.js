import assert from 'node:assert/strict';
import { pbkdf2Sync } from 'node:crypto';
import { after, mock, test } from 'node:test';
import { APP_URL, pause, PASSWORD, READING, sessionOf, startBackend, startMailServer, until } from './helpers.js';

const mailServer = await startMailServer();
const backend = await startBackend({
  GITHUB_CLIENT_ID: 'test-id',
  GITHUB_CLIENT_SECRET: 'test-secret',
  SMTP_HOST: 'localhost',
  SMTP_PORT: mailServer.port,
  MAIL_FROM: 'alerts@sentinel.test'
});
const { call, signUp } = backend;
const { default: passport } = await import('passport');
const { query } = await import('../config/db.js');
const { addDemoServer, getDemoUser } = await import('../services/demoService.js');
const { findServerByApiKey } = await import('../services/monitoringService.js');
const { createSessionCookie } = await import('../services/sessionService.js');

after(async () => {
  await backend.stop();
  mailServer.stop();
});

const signIn = (email, password = PASSWORD) => call('POST', '/auth/login', { body: { email, password } });
const whoIs = async (session) => (await call('GET', '/auth/me', { session })).data.user;

// Stands in for github.com. Everything after its reply is the real code.
let profile;
const strategy = passport._strategy('github');
strategy._oauth2.getOAuthAccessToken = (_code, _params, done) => done(null, 'token', null, {});
strategy.userProfile = (_token, done) => done(null, profile);

async function signInWithGithub(id, email, { verified = true, keepCookie = true } = {}) {
  profile = { id, username: id, emails: [{ value: 'other@example.test', verified: true }, { value: email, primary: true, verified }] };
  const start = await call('GET', '/auth/github');
  const state = new URL(start.headers.get('location')).searchParams.get('state');
  const [cookie] = start.headers.getSetCookie()[0].split(';');
  const answer = await call('GET', `/auth/github/callback?code=x&state=${state}`, { headers: keepCookie ? { Cookie: cookie } : {} });
  return { location: answer.headers.get('location'), session: sessionOf(answer) };
}

test('what a visitor types in is checked and cleaned', async () => {
  const signUpWith = async (changes) => {
    const body = { name: 'New User', email: 'new-user@example.test', password: PASSWORD, ...changes };
    const { status, data } = await call('POST', '/auth/signup', { body });
    return status === 201 ? data.user : data.message;
  };
  assert.match(await signUpWith({ name: ' x ' }), /at least 2 characters/);
  assert.match(await signUpWith({ email: 'not an address' }), /valid email address/);
  assert.match(await signUpWith({ email: { $ne: '' } }), /email address/);
  assert.match(await signUpWith({ password: 'short' }), /at least 8 characters/);

  // Made to be slow for a check that tries every way to split the text.
  const start = Date.now();
  assert.match(await signUpWith({ email: `!@!.${'!.'.repeat(100_000)}` }), /valid email address/);
  assert.ok(Date.now() - start < 500);

  const user = await signUpWith({ name: '  New User ', email: ' New-User@Example.test ' });
  assert.deepEqual([user.name, user.email], ['New User', 'new-user@example.test']);
  assert.match(await signUpWith({ email: 'NEW-USER@example.test' }), /already exists/);
});

test('a session is a cookie that scripts cannot read, and nothing else reveals it', async () => {
  const answer = await call('POST', '/auth/signup', { body: { name: 'Cookie', email: 'cookie@example.test', password: PASSWORD } });
  const [cookie] = answer.headers.getSetCookie();
  assert.match(cookie, /; Path=\/; .*HttpOnly; SameSite=Lax/);
  assert.deepEqual(Object.keys(answer.data), ['success', 'user']);
  assert.doesNotMatch(JSON.stringify(answer.data), /password"?:"|scrypt|session/);

  const session = sessionOf(answer);
  assert.equal((await whoIs(session)).email, 'cookie@example.test');
  assert.equal(await whoIs(`${session}x`), null);
  assert.equal(await whoIs(''), null);
  assert.equal((await call('GET', '/api/servers')).status, 401);
  assert.equal(sessionOf(await call('POST', '/auth/logout', { session })), 'sentinel_session=');
});

test('a session is renewed once a day, and not by every request, which could undo a sign-out', async () => {
  const { user } = (await call('POST', '/auth/signup', { body: { name: 'Regular', email: 'regular@example.test', password: PASSWORD } })).data;
  const { rows: [row] } = await query('SELECT * FROM users WHERE id = $1', [user.id]);
  const visit = async (daysAgo) => {
    mock.timers.enable({ apis: ['Date'], now: Date.now() - daysAgo * 24 * 60 * 60 * 1000 });
    const session = createSessionCookie(row);
    mock.timers.reset();
    const answer = await call('GET', '/auth/me', { session });
    return [answer.data.user?.name, answer.headers.getSetCookie().length];
  };
  assert.deepEqual(await visit(0), ['Regular', 0]);
  assert.deepEqual(await visit(2), ['Regular', 1]);
  assert.deepEqual(await visit(8), [undefined, 0]);
});

test('a wrong password is refused, and says no more than an unknown address', async () => {
  await signUp('wrong');
  const [wrong, unknown] = [await signIn('wrong@example.test', 'attacker-password'), await signIn('nobody@example.test')];
  assert.deepEqual([wrong.status, unknown.status], [401, 401]);
  assert.equal(wrong.data.message, unknown.data.message);
  assert.equal(sessionOf(wrong), undefined);
  assert.equal((await signIn('wrong@example.test')).status, 200);
});

test('guessing a password is slowed down, but only for that account', async () => {
  await signUp('guessed');
  await signUp('calm');
  // Spelling the address differently does not give more guesses.
  for (let guess = 0; guess < 10; guess += 1) {
    assert.equal((await signIn(guess % 2 ? 'Guessed@example.test' : 'guessed@example.test', `wrong-password-${guess}`)).status, 401);
  }
  const refused = await signIn('guessed@example.test');
  assert.equal(refused.status, 429);
  assert.match(refused.data.message, /Wait 15 minutes/);
  assert.ok(Number(refused.headers.get('retry-after')) > 60);
  assert.equal((await signIn('calm@example.test')).status, 200);
});

test('a password from the old method still works, and is stored in the new one', async () => {
  await signUp('veteran');
  const salt = 'ab'.repeat(16);
  const old = `pbkdf2_sha256$120000$${salt}$${pbkdf2Sync(PASSWORD, salt, 120_000, 32, 'sha256').toString('hex')}`;
  const stored = async () => (await query("SELECT password FROM users WHERE email = 'veteran@example.test'")).rows[0].password;
  await query("UPDATE users SET password = $1 WHERE email = 'veteran@example.test'", [old]);
  assert.equal((await signIn('veteran@example.test', 'not-the-password')).status, 401);
  assert.equal(await stored(), old);
  assert.equal((await signIn('veteran@example.test')).status, 200);
  assert.match(await stored(), /^scrypt\$16384\$8\$5\$/);
  assert.equal((await signIn('veteran@example.test')).status, 200);
});

test('a new password ends all other sessions, and their open dashboards', async () => {
  const session = await signUp('mover');
  const elsewhere = sessionOf(await signIn('mover@example.test'));
  const dashboard = backend.watch(elsewhere);
  await until(dashboard.countUpdates);

  const change = (body) => call('POST', '/api/account/password', { session, body });
  assert.equal((await change({ currentPassword: 'not-the-password', newPassword: 'new-password-1' })).status, 403);
  assert.equal((await change({ currentPassword: PASSWORD, newPassword: 'short' })).status, 400);
  const changed = await change({ currentPassword: PASSWORD, newPassword: 'new-password-1' });
  assert.equal(changed.status, 200);

  assert.equal(await whoIs(elsewhere), null);
  assert.equal(await whoIs(session), null);
  assert.equal((await whoIs(sessionOf(changed))).name, 'mover');
  await until(dashboard.isClosed);
  assert.equal((await signIn('mover@example.test')).status, 401);
  assert.equal((await signIn('mover@example.test', 'new-password-1')).status, 200);
});

test('signing out everywhere keeps only the current session', async () => {
  const session = await signUp('traveller');
  const elsewhere = sessionOf(await signIn('traveller@example.test'));
  const renewed = sessionOf(await call('POST', '/api/account/sign-out-everywhere', { session }));
  assert.equal(await whoIs(elsewhere), null);
  assert.equal((await whoIs(renewed)).name, 'traveller');
});

test('a forgotten password is replaced through a link that works once', async () => {
  const session = await signUp('forgetful');
  await mailServer.next('forgetful@example.test');
  const ask = (email) => call('POST', '/auth/forgot-password', { body: { email } });
  assert.equal((await ask('nobody@example.test')).status, 202);
  assert.equal((await ask('forgetful@example.test')).status, 202);
  const { text, secret } = await mailServer.next('forgetful@example.test');
  assert.ok(text.includes(`${APP_URL}/reset-password#${secret}`));
  const { rows } = await query('SELECT token_hash FROM email_links');
  assert.ok(rows.every(({ token_hash: hash }) => hash !== secret));

  const reset = (password) => call('POST', '/auth/reset-password', { body: { secret, password } });
  assert.equal((await reset('short')).status, 400);
  const done = await reset('brand-new-password');
  assert.equal(done.status, 200);
  assert.equal(done.data.user.isVerified, true);
  assert.equal((await whoIs(sessionOf(done))).name, 'forgetful');
  assert.equal(await whoIs(session), null);
  assert.match((await reset('another-password')).data.message, /expired or was already used/);
  assert.equal((await signIn('forgetful@example.test', 'brand-new-password')).status, 200);

  // The first request counts too, so the fourth one is refused.
  assert.equal((await ask('forgetful@example.test')).status, 202);
  assert.equal((await ask('forgetful@example.test')).status, 202);
  assert.equal((await ask('forgetful@example.test')).status, 429);
  await pause(50);
  assert.equal(mailServer.countFor('nobody@example.test'), 0);
});

test('an email address is confirmed through a link, which expires', async () => {
  const session = await signUp('unproven');
  const { secret } = await mailServer.next('unproven@example.test');
  assert.equal((await whoIs(session)).isVerified, false);
  const open = (link) => call('POST', '/auth/verify-email', { body: { secret: link } });

  await query("UPDATE email_links SET expires_at = NOW() - interval '1 second'");
  assert.equal((await open(secret)).status, 400);
  assert.equal((await call('POST', '/api/account/verification', { session })).status, 202);
  const { secret: fresh } = await mailServer.next('unproven@example.test');
  // A link for one purpose does not work for another.
  assert.equal((await call('POST', '/auth/reset-password', { body: { secret: fresh, password: 'stolen-password' } })).status, 400);
  assert.equal((await open(fresh)).status, 200);
  assert.equal((await whoIs(session)).isVerified, true);
});

test('GitHub sign-in creates an account and finds it again', async () => {
  const first = await signInWithGithub('h-1', 'octo@example.test');
  assert.equal(first.location, `${APP_URL}/dashboard`);
  const user = await whoIs(first.session);
  assert.deepEqual([user.email, user.isVerified], ['octo@example.test', true]);
  assert.deepEqual(user.signsInWith, { password: false, google: false, github: true });
  assert.equal((await whoIs((await signInWithGithub('h-1', 'renamed@example.test')).session)).id, user.id);

  const unconfirmed = await signInWithGithub('h-2', 'unconfirmed@example.test', { verified: false });
  assert.deepEqual(unconfirmed, { location: `${APP_URL}/?error=email_not_verified`, session: undefined });
  // A link from somebody else, opened in a browser that did not start this sign-in.
  const foreign = await signInWithGithub('h-3', 'victim@example.test', { keepCookie: false });
  assert.deepEqual(foreign, { location: `${APP_URL}/?error=github_auth`, session: undefined });
});

test('GitHub sign-in joins an account only if both have proven to own the address', async () => {
  const session = await signUp('joined');
  const { secret } = await mailServer.next('joined@example.test');
  const refused = await signInWithGithub('h-4', 'joined@example.test');
  assert.deepEqual(refused, { location: `${APP_URL}/?error=email_in_use`, session: undefined });

  await call('POST', '/auth/verify-email', { body: { secret } });
  const joined = await whoIs((await signInWithGithub('h-4', 'joined@example.test')).session);
  assert.equal(joined.id, (await whoIs(session)).id);
  assert.deepEqual(joined.signsInWith, { password: true, google: false, github: true });
});

test('a password cannot be added to a GitHub account by signing up', async () => {
  await signInWithGithub('h-5', 'hub@example.test');
  assert.equal((await call('POST', '/auth/signup', { body: { name: 'Taker', email: 'hub@example.test', password: PASSWORD } })).status, 409);
  assert.equal((await signIn('hub@example.test')).status, 401);
});

test('an account can be renamed and deleted, with everything in it', async () => {
  const session = await signUp('leaver');
  const renamed = await call('PATCH', '/api/account', { session, body: { name: ' Ada Lovelace ' } });
  assert.equal(renamed.data.user.name, 'Ada Lovelace');
  assert.equal((await whoIs(session)).name, 'Ada Lovelace');

  const { id, apiKey } = await backend.addServer(session);
  assert.equal((await backend.sendReadings(apiKey, [READING])).status, 202);
  const remove = (confirmation) => call('DELETE', '/api/account', { session, body: { confirmation } });
  assert.equal((await remove('leaver@example.test')).status, 403);
  assert.equal((await remove(PASSWORD)).status, 200);

  assert.equal(await whoIs(session), null);
  assert.equal((await backend.sendReadings(apiKey, [READING])).status, 401);
  assert.equal((await signIn('leaver@example.test')).status, 401);
  assert.equal((await query('SELECT 1 FROM telemetry WHERE server_id = $1', [id])).rows.length, 0);

  // Without a password, the email address is repeated instead.
  const { session: hubSession } = await signInWithGithub('h-6', 'brief@example.test');
  const removeHub = (confirmation) => call('DELETE', '/api/account', { session: hubSession, body: { confirmation } });
  assert.equal((await removeHub('something else')).status, 403);
  assert.equal((await removeHub('Brief@example.test')).status, 200);
});

test('adding a demo server again replaces its key', async () => {
  const [first, second] = [await addDemoServer({ name: 'cloud' }), await addDemoServer({ name: 'cloud' })];
  assert.equal(await findServerByApiKey(first), null);
  assert.equal((await findServerByApiKey(second)).user_id, (await getDemoUser()).id);
});

test('the sign-in page is told only about what is set up', async () => {
  assert.deepEqual((await call('GET', '/auth/options')).data, { success: true, demo: false, google: false, github: true, email: true });
  const demo = await call('POST', '/auth/demo');
  assert.deepEqual([demo.status, sessionOf(demo)], [404, undefined]);
  assert.equal((await call('GET', '/auth/google')).headers.get('location'), `${APP_URL}/?error=google_not_configured`);
});
