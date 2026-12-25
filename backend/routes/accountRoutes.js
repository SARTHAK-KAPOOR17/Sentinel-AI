import express from 'express';
import { HOUR, limitRequests, MINUTE } from '../middleware/rateLimit.js';
import { deleteAccountInput, nameInput, newPasswordInput, parse } from '../schemas.js';
import { changeName, changePassword, deleteAccount, describeUser, sendVerification, signOutEverywhere } from '../services/accountService.js';
import { endSession, startSession } from '../services/sessionService.js';

// What signed-in users can do with their own account.
export const accountRouter = express.Router();

const byUser = (req) => String(req.user.id);
const limitPasswordGuesses = limitRequests({
  name: 'confirm-password',
  max: 10,
  period: 15 * MINUTE,
  by: byUser,
  onlyFailures: true,
  message: 'Too many attempts. Wait 15 minutes and try again.'
});
const limitVerificationMails = limitRequests({
  name: 'verification-mail',
  max: 3,
  period: HOUR,
  by: byUser,
  message: 'We have already sent you several emails. Check your spam folder, or try again in an hour.'
});

accountRouter.patch('/', async (req, res) => {
  const { name } = parse(nameInput, req.body);
  res.json({ success: true, user: describeUser(await changeName(req.user, name)) });
});

// Both of these sign out all other devices, and renew the session of this one.
accountRouter.post('/password', limitPasswordGuesses, async (req, res) => {
  startSession(res, await changePassword(req.user, parse(newPasswordInput, req.body)));
  res.json({ success: true });
});

accountRouter.post('/sign-out-everywhere', async (req, res) => {
  startSession(res, await signOutEverywhere(req.user));
  res.json({ success: true });
});

accountRouter.post('/verification', limitVerificationMails, async (req, res) => {
  await sendVerification(req.user);
  res.status(202).json({ success: true });
});

accountRouter.delete('/', limitPasswordGuesses, async (req, res) => {
  await deleteAccount(req.user, parse(deleteAccountInput, req.body));
  endSession(res);
  res.json({ success: true });
});
