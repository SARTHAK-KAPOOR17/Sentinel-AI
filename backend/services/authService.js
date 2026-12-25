import {
  createCredentialUser,
  createGithubUser,
  createGoogleUser,
  findUserByEmail,
  findUserByGithubId,
  findUserByGoogleId,
  findUserById,
  updateUserPassword
} from '../models/userModel.js';
import crypto from 'crypto';

export { findUserByEmail, findUserByGithubId, findUserByGoogleId, findUserById };

const PASSWORD_ALGORITHM = 'pbkdf2_sha256';
const PASSWORD_ITERATIONS = 120000;
const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_DIGEST = 'sha256';
const EMAIL_IN_USE_MESSAGE = 'An account already exists for this email. Sign in the way you first signed up.';

function publicUser(user) {
  if (!user) return null;
  const { password: _password, ...safeUser } = user;
  return safeUser;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto
    .pbkdf2Sync(String(password), salt, PASSWORD_ITERATIONS, PASSWORD_KEY_LENGTH, PASSWORD_DIGEST)
    .toString('hex');

  return `${PASSWORD_ALGORITHM}$${PASSWORD_ITERATIONS}$${salt}$${hash}`;
}

export function verifyPassword(password, storedHash = '') {
  const [algorithm, iterationsText, salt, hash] = storedHash.split('$');

  if (algorithm !== PASSWORD_ALGORITHM || !iterationsText || !salt || !hash) {
    const passwordBuffer = Buffer.from(String(password));
    const storedBuffer = Buffer.from(String(storedHash));
    return passwordBuffer.length === storedBuffer.length && crypto.timingSafeEqual(passwordBuffer, storedBuffer);
  }

  const computed = crypto
    .pbkdf2Sync(String(password), salt, Number(iterationsText), PASSWORD_KEY_LENGTH, PASSWORD_DIGEST)
    .toString('hex');
  const computedBuffer = Buffer.from(computed, 'hex');
  const hashBuffer = Buffer.from(hash, 'hex');

  return computedBuffer.length === hashBuffer.length && crypto.timingSafeEqual(computedBuffer, hashBuffer);
}

export async function registerCredentialUser({ name, email, password }) {
  // Any existing account blocks sign-up, including Google and GitHub ones:
  // typing an email address does not prove that you own it.
  if (await findUserByEmail(email)) {
    return { success: false, status: 409, message: EMAIL_IN_USE_MESSAGE };
  }

  const user = await createCredentialUser(name, email, hashPassword(password), 'operator');

  return { success: true, user: publicUser(user) };
}

export async function authenticateCredentialUser({ email, password }) {
  const user = await findUserByEmail(email);
  if (!user?.password || !verifyPassword(password, user.password)) {
    return { success: false, status: 401, message: 'Invalid email or password.' };
  }

  if (!String(user.password).startsWith(`${PASSWORD_ALGORITHM}$`)) {
    const passwordHash = hashPassword(password);
    await updateUserPassword(user.id, passwordHash);
  }

  return { success: true, user: publicUser(user) };
}

// Both return null when another account already uses the email. Attaching to it
// would let whoever registered the address first share the account.
export async function findOrCreateGoogleUser({ googleId, name, email, picture, isVerified }) {
  const userByGoogleId = await findUserByGoogleId(googleId);
  if (userByGoogleId) {
    return userByGoogleId;
  }

  if (await findUserByEmail(email)) {
    return null;
  }

  return createGoogleUser(name, email, googleId, 'google', picture, isVerified, 'viewer');
}

export async function findOrCreateGithubUser({ githubId, name, email, picture, isVerified }) {
  const userByGithubId = await findUserByGithubId(githubId);
  if (userByGithubId) {
    return userByGithubId;
  }

  if (await findUserByEmail(email)) {
    return null;
  }

  return createGithubUser(name, email, githubId, 'github', picture, isVerified, 'viewer');
}
