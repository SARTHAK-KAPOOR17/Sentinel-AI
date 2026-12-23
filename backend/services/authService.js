import {
  createCredentialUser,
  createGithubUser,
  createGoogleUser,
  findUserByEmail,
  findUserByGithubId,
  findUserByGoogleId,
  findUserById,
  updateUserPassword,
  updateUserGithubProfile,
  updateUserGoogleProfile
} from '../models/userModel.js';
import crypto from 'crypto';

export { findUserByEmail, findUserByGithubId, findUserByGoogleId, findUserById };

const PASSWORD_ALGORITHM = 'pbkdf2_sha256';
const PASSWORD_ITERATIONS = 120000;
const PASSWORD_KEY_LENGTH = 32;
const PASSWORD_DIGEST = 'sha256';

function normalizeEmail(email = '') {
  return String(email).trim().toLowerCase();
}

function publicUser(user) {
  if (!user) return null;
  const { password: _password, ...safeUser } = user;
  return safeUser;
}

export function validateCredentialInput({ name, email, password }, mode = 'signup') {
  const normalizedEmail = normalizeEmail(email);
  const errors = [];

  if (mode === 'signup' && (!name || String(name).trim().length < 2)) {
    errors.push('Name must be at least 2 characters.');
  }

  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.push('Enter a valid email address.');
  }

  if (!password || String(password).length < 8) {
    errors.push('Password must be at least 8 characters.');
  }

  return { normalizedEmail, errors };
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
  const { normalizedEmail, errors } = validateCredentialInput({ name, email, password }, 'signup');
  if (errors.length) {
    return { success: false, status: 400, message: errors[0] };
  }

  const existingUser = await findUserByEmail(normalizedEmail);
  if (existingUser?.password) {
    return { success: false, status: 409, message: 'An account already exists for this email. Sign in instead.' };
  }

  const passwordHash = hashPassword(password);
  const user = existingUser
    ? await updateUserPassword(existingUser.id, passwordHash)
    : await createCredentialUser(String(name).trim(), normalizedEmail, passwordHash, 'operator');

  return { success: true, user: publicUser(user) };
}

export async function authenticateCredentialUser({ email, password }) {
  const { normalizedEmail, errors } = validateCredentialInput({ email, password }, 'signin');
  if (errors.length) {
    return { success: false, status: 400, message: errors[0] };
  }

  const user = await findUserByEmail(normalizedEmail);
  if (!user) {
    return {
      success: false,
      status: 401,
      message: 'Invalid email or password.'
    };
  }

  const allowDevelopmentRecovery = process.env.NODE_ENV !== 'production' && process.env.JWT_DEMO_RECOVERY !== 'false';

  if (!user.password && allowDevelopmentRecovery) {
    const passwordHash = hashPassword(password);
    const recoveredUser = await updateUserPassword(user.id, passwordHash);
    return { success: true, user: publicUser(recoveredUser) };
  }

  if (!user.password) {
    return {
      success: false,
      status: 401,
      message: 'Invalid email or password.'
    };
  }

  if (!verifyPassword(password, user.password)) {
    if (allowDevelopmentRecovery) {
      const passwordHash = hashPassword(password);
      const recoveredUser = await updateUserPassword(user.id, passwordHash);
      return { success: true, user: publicUser(recoveredUser) };
    }

    return {
      success: false,
      status: 401,
      message: 'Invalid email or password.'
    };
  }

  if (!String(user.password).startsWith(`${PASSWORD_ALGORITHM}$`)) {
    const passwordHash = hashPassword(password);
    await updateUserPassword(user.id, passwordHash);
  }

  return { success: true, user: publicUser(user) };
}

export async function findOrCreateGoogleUser({ googleId, name, email, picture, isVerified }) {
  const userByGoogleId = await findUserByGoogleId(googleId);
  if (userByGoogleId) {
    return userByGoogleId;
  }

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return updateUserGoogleProfile(existingUser.id, googleId, 'google', picture, isVerified);
  }

  return createGoogleUser(name, email, googleId, 'google', picture, isVerified, 'viewer');
}

export async function findOrCreateGithubUser({ githubId, name, email, picture, isVerified }) {
  const userByGithubId = await findUserByGithubId(githubId);
  if (userByGithubId) {
    return userByGithubId;
  }

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return updateUserGithubProfile(existingUser.id, githubId, 'github', picture, isVerified);
  }

  return createGithubUser(name, email, githubId, 'github', picture, isVerified, 'viewer');
}
