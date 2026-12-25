// What the API accepts. Anything else is refused before it reaches the database.
import { z } from 'zod';
import { AppError } from './middleware/errors.js';

const MAX_READINGS_PER_REQUEST = 500;
const MAX_READING_AGE_SECONDS = 24 * 60 * 60;

const percent = z.number().min(0).max(100);
const orNull = (schema) => schema.nullish().transform((value) => value ?? null);
const temperature = orNull(z.number().min(-50).max(150));
const hostText = orNull(z.string().transform((value) => value.trim().slice(0, 200) || null));

const reading = z.object({
  // Agents send a reading's age rather than a clock time, so a wrong clock on
  // the monitored machine cannot corrupt the history.
  ageSeconds: z.number().min(0).max(MAX_READING_AGE_SECONDS),
  cpu: percent,
  ram: percent,
  disk: percent,
  temperature,
  network: orNull(z.number().min(0).max(1e9)),
  latency: orNull(z.number().min(0).max(1e6)),
  processes: orNull(z.int().min(0).max(1e7)),
  uptimeHours: orNull(z.number().min(0).max(1e7))
});

export const telemetryInput = z.object({
  host: z.object({ hostname: hostText, os: hostText }).default({ hostname: null, os: null }),
  readings: z.array(reading).min(1).max(MAX_READINGS_PER_REQUEST)
});

// The length is checked first, because the check of the format is slow for a text
// of a hundred thousand characters. No real address is longer than 254.
const email = z
  .string('Enter your email address.')
  .trim()
  .toLowerCase()
  .max(254, 'Enter a valid email address.')
  .pipe(z.email('Enter a valid email address.'));
const password = z.string('Enter a password.').max(200, 'Use at most 200 characters for the password.');

const newPassword = password.min(8, 'Password must be at least 8 characters.');
const personName = z
  .string('Enter your name.')
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(80, 'Use at most 80 characters for the name.');
const secret = z.string('This link is incomplete.').regex(/^[\w-]{43}$/, 'This link is incomplete. Open it from the email again.');

export const signUpInput = z.object({ name: personName, email, password: newPassword });

export const signInInput = z.object({ email, password: password.min(1, 'Enter your password.') });

export const emailInput = z.object({ email });

export const linkInput = z.object({ secret });

export const resetPasswordInput = z.object({ secret, password: newPassword });

export const nameInput = z.object({ name: personName });

export const newPasswordInput = z.object({ currentPassword: password.min(1, 'Enter your current password.'), newPassword });

export const deleteAccountInput = z.object({ confirmation: z.string('Confirm that you want to delete your account.').max(254) });

export const scenarioInput = z.object({ cpu: percent, ram: percent, disk: percent, temperature });

const label = (fallback) => z.string().trim().max(40, 'Use at most 40 characters.').default(fallback).transform((value) => value || fallback);

export const serverInput = z.object({
  name: z
    .string('Give the server a name.')
    .trim()
    .min(1, 'Give the server a name.')
    .max(60, 'A server name can have at most 60 characters.'),
  role: label('Application'),
  environment: label('production')
});

export const serverId = z.uuid('This server does not exist.').toLowerCase();

// Returns the cleaned values, or answers the request with what is wrong. With
// showField, the message also names the field, for callers that are programs.
export function parse(schema, value, { showField = false } = {}) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const [{ path, message }] = result.error.issues;
  throw new AppError(400, showField && path.length ? `${path.join('.')}: ${message}` : message);
}
