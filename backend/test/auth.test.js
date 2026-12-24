import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

// Not production on purpose: these rules must hold in every environment.
Object.assign(process.env, {
  NODE_ENV: 'development',
  DATABASE_URL: '',
  DB_HOST: '',
  PGLITE_DIR: 'memory://',
  FRONTEND_ORIGIN: 'http://dashboard.test',
  GOOGLE_CLIENT_ID: '',
  GOOGLE_CLIENT_SECRET: '',
  GITHUB_CLIENT_ID: 'test-id',
  GITHUB_CLIENT_SECRET: 'test-secret'
});

const { closeDatabase, initializeDatabase } = await import('../config/db.js');
const { authenticateCredentialUser, findOrCreateGithubUser, findOrCreateGoogleUser, registerCredentialUser } =
  await import('../services/authService.js');
const { findUserByEmail } = await import('../models/userModel.js');
const { findServerByKeyHash } = await import('../models/serverModel.js');
const { addDemoServer, getDemoUser } = await import('../services/demoService.js');
const { hashApiKey } = await import('../services/monitoringService.js');
const { default: express } = await import('express');
const { default: session } = await import('express-session');
const { default: passport } = await import('passport');
const { default: authRoutes } = await import('../routes/authRoutes.js');

const PASSWORD = 'owner-password-1';
const ATTACKER_PASSWORD = 'attacker-password-1';
const signUp = (email, password = PASSWORD) => registerCredentialUser({ name: 'Owner', email, password });
const signIn = (email, password = PASSWORD) => authenticateCredentialUser({ email, password });
const google = (email, googleId) => findOrCreateGoogleUser({ googleId, name: 'G', email, picture: null, isVerified: true });
const github = (email, githubId) => findOrCreateGithubUser({ githubId, name: 'H', email, picture: null, isVerified: true });

before(initializeDatabase);
after(closeDatabase);

test('a wrong password is refused and changes nothing', async () => {
  await signUp('wrong@example.test');
  const attempt = await signIn('wrong@example.test', ATTACKER_PASSWORD);
  assert.equal(attempt.success, false);
  assert.equal(attempt.status, 401);
  assert.equal((await signIn('wrong@example.test')).success, true);
  assert.equal((await signIn('wrong@example.test', ATTACKER_PASSWORD)).success, false);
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
  assert.equal(await findServerByKeyHash(hashApiKey(first)), null);
  assert.equal((await findServerByKeyHash(hashApiKey(second))).user_id, (await getDemoUser()).id);
});

test('the demo is off unless it is switched on', async () => {
  let response;
  const res = { status: (code) => ({ json: (body) => { response = { code, ...body }; } }) };
  const { demoLogin } = await import('../controllers/authController.js');
  delete process.env.DEMO_LOGIN;
  await demoLogin({}, res);
  assert.equal(response.code, 404);
  assert.equal(response.token, undefined);
});

test('the sign-in page is told only about sign-in methods that are set up', async () => {
  let body;
  const { options } = await import('../controllers/authController.js');
  delete process.env.DEMO_LOGIN;
  options({}, { json: (value) => { body = value; } });
  assert.deepEqual(body, { success: true, demo: false, google: false, github: true });
});

test('the GitHub callback signs in new users and refuses an email already in use', async () => {
  await signUp('taken@example.test');
  let profile;
  // Stands in for github.com; everything after its reply is the real code.
  const strategy = passport._strategy('github');
  strategy._oauth2.getOAuthAccessToken = (_code, _params, done) => done(null, 'token', null, {});
  strategy.userProfile = (_token, done) => done(null, profile);

  const app = express();
  app.use(session({ secret: 'test', resave: false, saveUninitialized: false }));
  app.use(passport.initialize(), passport.session());
  app.use('/auth', authRoutes);
  const server = app.listen(0);
  const callback = async (id, email) => {
    profile = { id, username: id, emails: [{ value: email }] };
    const url = `http://localhost:${server.address().port}/auth/github/callback?code=x`;
    const response = await fetch(url, { redirect: 'manual' });
    return { location: response.headers.get('location'), cookies: response.headers.getSetCookie().join() };
  };

  try {
    const refused = await callback('h-10', 'taken@example.test');
    assert.equal(refused.location, 'http://dashboard.test/?error=email_in_use');
    assert.doesNotMatch(refused.cookies, /sentinel_auth_token/);
    const accepted = await callback('h-11', 'new@example.test');
    assert.match(accepted.location, /^http:\/\/dashboard\.test\/dashboard\?login=github&token=/);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
