// Every setting of the backend, read and checked once at start-up. A missing or
// weak secret stops the start instead of quietly weakening the running site.
import { existsSync } from 'node:fs';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

const text = z.string().trim().optional().transform((value) => value || undefined);
const flag = text.transform((value) => value === 'true');
const number = (fallback, minimum) =>
  text.transform((value) => (value === undefined ? fallback : Number(value))).pipe(z.number().min(minimum));

const environment = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: number(5001, 0),
  VERSION: text,
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  FRONTEND_ORIGIN: text.pipe(z.url().default('http://localhost:5173')),

  DATABASE_URL: text,
  DB_HOST: text,
  DB_PORT: number(5432, 1),
  DB_NAME: text,
  DB_USER: text,
  DB_PASSWORD: text,
  DB_SSL: flag,
  PGLITE_DIR: text,
  REDIS_URL: text,

  JWT_SECRET: text,
  GOOGLE_CLIENT_ID: text,
  GOOGLE_CLIENT_SECRET: text,
  GOOGLE_CALLBACK_URL: text,
  GITHUB_CLIENT_ID: text,
  GITHUB_CLIENT_SECRET: text,
  GITHUB_CALLBACK_URL: text,

  SMTP_HOST: text,
  SMTP_PORT: number(465, 1),
  SMTP_USER: text,
  SMTP_PASSWORD: text,
  MAIL_FROM: text,

  DEMO_LOGIN: flag,
  API_REQUESTS_PER_MINUTE: number(300, 1),
  OFFLINE_AFTER_SECONDS: number(40, 1),
  OFFLINE_ALERT_AFTER_SECONDS: number(300, 1),
  TELEMETRY_RETENTION_DAYS: number(30, 1)
});

const MIN_SECRET_LENGTH = 32;
const DEVELOPMENT_SECRET = 'only-for-development-never-in-production';

function secret(name, value, isProduction) {
  if (!isProduction) return value || DEVELOPMENT_SECRET;
  if (!value || value.length < MIN_SECRET_LENGTH || value === DEVELOPMENT_SECRET) {
    throw new Error(`${name} must be a random value of at least ${MIN_SECRET_LENGTH} characters. Create one with: openssl rand -hex 32`);
  }
  return value;
}

const signInWith = (clientID, clientSecret, callbackURL) =>
  clientID && clientSecret ? { clientID, clientSecret, callbackURL } : null;

// Any mail server works. With a Gmail address, only the two last settings are needed.
function mailServer({ SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, MAIL_FROM }) {
  const from = MAIL_FROM || SMTP_USER;
  if (!from || !(SMTP_HOST || SMTP_PASSWORD)) return null;
  return { host: SMTP_HOST || 'smtp.gmail.com', port: SMTP_PORT, user: SMTP_USER, password: SMTP_PASSWORD, from };
}

export function readConfig(source) {
  const parsed = environment.safeParse(source);
  if (!parsed.success) {
    const [{ path, message }] = parsed.error.issues;
    throw new Error(`The setting ${path.join('.')} is not valid: ${message}`);
  }
  const env = parsed.data;
  const isProduction = env.NODE_ENV === 'production';
  if (isProduction && !env.DATABASE_URL && !env.DB_HOST) {
    throw new Error('Set DATABASE_URL or DB_HOST: production needs a PostgreSQL server.');
  }

  return Object.freeze({
    isProduction,
    // The commit that this was built from, on a server.
    version: env.VERSION || 'development',
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    frontendOrigin: env.FRONTEND_ORIGIN.replace(/\/$/, ''),
    database: {
      url: env.DATABASE_URL,
      host: env.DB_HOST,
      port: env.DB_PORT,
      name: env.DB_NAME || 'sentinel_ai',
      user: env.DB_USER || 'postgres',
      password: env.DB_PASSWORD,
      ssl: env.DB_SSL,
      embeddedDir: env.PGLITE_DIR
    },
    redisUrl: env.REDIS_URL,
    jwtSecret: secret('JWT_SECRET', env.JWT_SECRET, isProduction),
    google: signInWith(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, env.GOOGLE_CALLBACK_URL || 'http://localhost:5001/auth/google/callback'),
    github: signInWith(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET, env.GITHUB_CALLBACK_URL || 'http://localhost:5001/auth/github/callback'),
    mail: mailServer(env),
    demoLogin: env.DEMO_LOGIN,
    apiRequestsPerMinute: env.API_REQUESTS_PER_MINUTE,
    offlineAfterSeconds: env.OFFLINE_AFTER_SECONDS,
    offlineAlertAfterSeconds: env.OFFLINE_ALERT_AFTER_SECONDS,
    retentionDays: env.TELEMETRY_RETENTION_DAYS
  });
}

export const config = readConfig(process.env);
