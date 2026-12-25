import db from '../config/db.js';
import { config } from '../config/env.js';
import { AppError } from '../middleware/errors.js';
import { createEmailLink, redeemEmailLink } from '../models/emailLinkModel.js';
import { listServerKeys } from '../models/serverModel.js';
import * as users from '../models/userModel.js';
import { announceSignOut } from './liveUpdates.js';
import { isMailAvailable, sendMail } from './mailService.js';
import { forgetServer } from './monitoringService.js';
import { hashPassword, isOutdatedHash, verifyPassword } from './passwordService.js';
import { forgetUser } from './sessionService.js';

const UNIQUE_VIOLATION = '23505';
const VERIFY = { purpose: 'verify-email', minutes: 24 * 60 };
const RESET = { purpose: 'reset-password', minutes: 30 };

const emailInUse = () => new AppError(409, 'An account already exists for this email. Sign in the way you first signed up.');
const linkExpired = () => new AppError(400, 'This link has expired or was already used. Ask for a new one.');

// The secret follows a "#", which browsers do not send along. So it appears in no
// server's log.
const linkTo = (page, secret) => `${config.frontendOrigin}/${page}#${secret}`;

// What a user's own browser gets to see.
export const describeUser = (user) =>
  user && {
    id: user.id,
    name: user.name,
    email: user.email,
    picture: user.picture,
    role: user.role,
    isVerified: user.is_verified,
    emailAlerts: user.email_alerts,
    createdAt: user.created_at,
    signsInWith: { password: user.has_password, google: user.has_google, github: user.has_github }
  };

export async function sendVerification(user) {
  if (user.is_verified || !isMailAvailable) return;
  const secret = await createEmailLink(user.id, VERIFY.purpose, VERIFY.minutes);
  sendMail(user.email, {
    subject: 'Confirm your email address',
    paragraphs: [
      `Hello ${user.name},`,
      'please confirm that this address is yours. Sentinel AI then sends you an email when one of your servers needs attention.',
      'The link works for 24 hours. If you did not create an account, you can ignore this email.'
    ],
    button: { label: 'Confirm email address', url: linkTo('verify-email', secret) }
  });
}

export async function signUp({ name, email, password }) {
  // Typing an address does not prove that you own it. So every existing account
  // blocks this, including those of Google and GitHub users.
  if (await users.findUserByEmail(email)) throw emailInUse();
  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await users.createUser({ name, email, passwordHash });
  } catch (error) {
    // Two sign-ups with the same address arrived at the same moment.
    if (error.code === UNIQUE_VIOLATION) throw emailInUse();
    throw error;
  }
  await sendVerification(user);
  return user;
}

export async function signIn({ email, password }) {
  const user = await users.findUserByEmail(email);
  const storedHash = user && (await users.findPasswordHash(user.id));
  if (!(await verifyPassword(password, storedHash))) throw new AppError(401, 'Invalid email or password.');
  if (isOutdatedHash(storedHash)) await users.renewPasswordHash(user.id, await hashPassword(password));
  return user;
}

// Signs in someone whom Google or GitHub has identified. The email address must be
// one that the provider has verified. Returns null if another account uses it.
export async function signInWithProvider(provider, { accountId, name, email, picture }) {
  const known = await users.findUserByProvider(provider, accountId);
  if (known) {
    if (known.is_verified || known.email !== email) return known;
    const verified = await users.markVerified(known.id);
    await forgetUser(known.id);
    return verified;
  }

  const sameEmail = await users.findUserByEmail(email);
  if (!sameEmail) return users.createUser({ name, email, picture, isVerified: true, [`${provider}Id`]: accountId });

  // Both accounts have proven that they own this address, so it is one person. An
  // unverified one could belong to somebody who only typed the address in.
  if (!sameEmail.is_verified || sameEmail.role === 'demo') return null;
  const connected = await users.connectProvider(sameEmail.id, provider, { accountId, picture });
  await forgetUser(sameEmail.id);
  return connected;
}

export async function changeAccount(user, changes) {
  const updated = await users.updateUser(user.id, changes);
  await forgetUser(user.id);
  return updated;
}

export async function signOutEverywhere(user) {
  const updated = await users.endAllSessions(user.id);
  await forgetUser(user.id);
  await announceSignOut(user.id);
  return updated;
}

async function saveNewPassword(userId, password) {
  const updated = await users.changePassword(userId, await hashPassword(password));
  await forgetUser(userId);
  await announceSignOut(userId);
  return updated;
}

export async function changePassword(user, { currentPassword, newPassword }) {
  if (!user.has_password) throw new AppError(400, 'This account has no password yet. Use "Forgot password?" to set one.');
  if (!(await verifyPassword(currentPassword, await users.findPasswordHash(user.id)))) {
    throw new AppError(403, 'The current password is not correct.');
  }
  return saveNewPassword(user.id, newPassword);
}

// Whoever finds an unlocked computer must not be able to delete the account, so the
// password is asked for again. Accounts without one repeat their email address.
export async function deleteAccount(user, { confirmation }) {
  if (user.has_password) {
    const isRight = await verifyPassword(confirmation, await users.findPasswordHash(user.id));
    if (!isRight) throw new AppError(403, 'The password is not correct.');
  } else if (confirmation.trim().toLowerCase() !== user.email) {
    throw new AppError(403, 'This is not the email address of your account.');
  }

  const servers = await db.transaction(async () => {
    const list = await listServerKeys(user.id);
    await users.deleteUser(user.id);
    return list;
  });
  await Promise.all([forgetUser(user.id), ...servers.map(forgetServer)]);
  await announceSignOut(user.id);
}

export async function verifyEmail(secret) {
  const userId = await redeemEmailLink(secret, VERIFY.purpose);
  if (!userId) throw linkExpired();
  await users.markVerified(userId);
  await forgetUser(userId);
}

// Never says whether the account exists. The email is sent either way of signing up,
// because it proves who owns the address.
export async function requestPasswordReset(email) {
  const user = await users.findUserByEmail(email);
  if (!user || user.role === 'demo') return;
  const secret = await createEmailLink(user.id, RESET.purpose, RESET.minutes);
  sendMail(user.email, {
    subject: 'Set a new password',
    paragraphs: [
      `Hello ${user.name},`,
      'somebody asked for a new password for your Sentinel AI account.',
      'The link works once, for 30 minutes. If this was not you, ignore this email and nothing changes.'
    ],
    button: { label: 'Set a new password', url: linkTo('reset-password', secret) }
  });
}

export async function resetPassword({ secret, password }) {
  const userId = await redeemEmailLink(secret, RESET.purpose);
  if (!userId) throw linkExpired();
  // The link was sent to this address, so opening it also proves who owns it.
  await users.markVerified(userId);
  return saveNewPassword(userId, password);
}
