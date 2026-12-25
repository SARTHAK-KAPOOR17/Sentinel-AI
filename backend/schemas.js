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
