import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { PASSWORD, startBackend } from './helpers.js';

const backend = await startBackend({ GITHUB_CLIENT_ID: 'test-id', GITHUB_CLIENT_SECRET: 'test-secret' });
const { authenticateCredentialUser, findOrCreateGithubUser, findOrCreateGoogleUser, registerCredentialUser } =
  await import('../services/authService.js');
const { findUserByEmail } = await import('../models/userModel.js');
const { addDemoServer, getDemoUser } = await import('../services/demoService.js');
const { findServerByApiKey } = await import('../services/monitoringService.js');
const { default: passport } = await import('passport');

const ATTACKER_PASSWORD = 'attacker-password-1';
const signUp = (email, password = PASSWORD) => registerCredentialUser({ name: 'Owner', email, password });
const signIn = (email, password = PASSWORD) => authenticateCredentialUser({ email, password });
const google = (email, googleId) => findOrCreateGoogleUser({ googleId, name: 'G', email, picture: null, isVerified: true });
const github = (email, githubId) => findOrCreateGithubUser({ githubId, name: 'H', email, picture: null, isVerified: true });

after(() => backend.stop());

test('a wrong password is refused and changes nothing', async () => {
  await signUp('wrong@example.test');
  const attempt = await signIn('wrong@example.test', ATTACKER_PASSWORD);
  assert.equal(attempt.success, false);
  assert.equal(attempt.status, 401);
  assert.equal((await signIn('wrong@example.test')).success, true);
  assert.equal((await signIn('wrong@example.test', ATTACKER_PASSWORD)).success, false);
});

test('what a visitor types in is checked and cleaned', async () => {
  const signUpWith = async (changes) => {
    const body = { name: 'New User', email: 'new-user@example.test', password: PASSWORD, ...changes };
    const { status, data } = await backend.call('POST', '/auth/signup', { body });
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
});

test('a password cannot be added to a Google or GitHub account', async () => {
  await google('google@example.test', 'g-1');
  await github('github@example.test', 'h-1');
  for (const email of ['google@example.test', 'github@example.test']) {
    assert.equal((await signUp(email, ATTACKER_PASSWORD)).status, 409);
    assert.equal((await signIn(email, ATTACKER_PASSWORD)).status, 401);
    assert.equal((await findUserByEmail(email)).password, null);
  }
});

test('Google or GitHub sign-in does not attach to an existing account by email', async () => {
  await signUp('first@example.test');
  assert.equal(await google('first@example.test', 'g-2'), null);
  assert.equal(await github('first@example.test', 'h-2'), null);
  const user = await findUserByEmail('first@example.test');
  assert.equal(user.google_id, null);
  assert.equal(user.github_id, null);
  assert.equal((await signIn('first@example.test')).success, true);

  await google('crossed@example.test', 'g-3');
  assert.equal(await github('crossed@example.test', 'h-3'), null);
});

test('returning Google and GitHub users reach their own account', async () => {
  const [googleUser, githubUser] = [await google('back-g@example.test', 'g-4'), await github('back-h@example.test', 'h-4')];
  assert.equal((await google('back-g@example.test', 'g-4')).id, googleUser.id);
  assert.equal((await github('renamed@example.test', 'h-4')).id, githubUser.id);
});

test('adding a demo server again replaces its key', async () => {
  const [first, second] = [await addDemoServer({ name: 'cloud' }), await addDemoServer({ name: 'cloud' })];
  assert.equal(await findServerByApiKey(first), null);
  assert.equal((await findServerByApiKey(second)).user_id, (await getDemoUser()).id);
});

test('the demo is off unless it is switched on', async () => {
  const { status, data } = await backend.call('POST', '/auth/demo');
  assert.equal(status, 404);
  assert.equal(data.token, undefined);
});

test('the sign-in page is told only about sign-in methods that are set up', async () => {
  const { data } = await backend.call('GET', '/auth/options');
  assert.deepEqual(data, { success: true, demo: false, google: false, github: true });
});

test('the GitHub callback signs in new users and refuses an email already in use', async () => {
  await signUp('taken@example.test');
  let profile;
  // Stands in for github.com; everything after its reply is the real code.
  const strategy = passport._strategy('github');
  strategy._oauth2.getOAuthAccessToken = (_code, _params, done) => done(null, 'token', null, {});
  strategy.userProfile = (_token, done) => done(null, profile);

  const callback = async (id, email, { keepCookie = true } = {}) => {
    profile = { id, username: id, emails: [{ value: email }] };
    const start = await backend.call('GET', '/auth/github');
    const state = new URL(start.headers.get('location')).searchParams.get('state');
    const [cookie] = start.headers.getSetCookie()[0].split(';');
    const { headers } = await backend.call('GET', `/auth/github/callback?code=x&state=${state}`, { headers: keepCookie ? { Cookie: cookie } : {} });
    return { location: headers.get('location'), cookies: headers.getSetCookie().join() };
  };

  const refused = await callback('h-10', 'taken@example.test');
  assert.equal(refused.location, 'http://dashboard.test/?error=email_in_use');
  assert.doesNotMatch(refused.cookies, /sentinel_auth_token/);
  const accepted = await callback('h-11', 'new@example.test');
  assert.match(accepted.location, /^http:\/\/dashboard\.test\/dashboard\?login=github&token=/);

  // A link from somebody else, opened in a browser that did not start this sign-in.
  const foreign = await callback('h-12', 'victim@example.test', { keepCookie: false });
  assert.equal(foreign.location, 'http://dashboard.test/?error=github_auth');
  assert.doesNotMatch(foreign.cookies, /sentinel_auth_token/);
});

test('guessing a password is slowed down, but only for that account', async () => {
  const attempt = (email, password) => backend.call('POST', '/auth/login', { body: { email, password } });
  await signUp('guessed@example.test');
  await signUp('calm@example.test');
  // Spelling the address differently does not give more guesses.
  for (let guess = 0; guess < 10; guess += 1) {
    const email = guess % 2 ? 'Guessed@example.test' : 'guessed@example.test';
    assert.equal((await attempt(email, `wrong-password-${guess}`)).status, 401);
  }
  const refused = await attempt('guessed@example.test', PASSWORD);
  assert.equal(refused.status, 429);
  assert.match(refused.data.message, /Wait 15 minutes/);
  assert.ok(Number(refused.headers.get('retry-after')) > 60);
  for (let visit = 0; visit < 12; visit += 1) assert.equal((await attempt('calm@example.test', PASSWORD)).status, 200);
});
