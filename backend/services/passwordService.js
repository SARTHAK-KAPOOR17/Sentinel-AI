import { pbkdf2, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const runScrypt = promisify(scrypt);
const runPbkdf2 = promisify(pbkdf2);

// Settings that OWASP recommends. Every guess needs 16 MB of memory, which makes
// guessing with graphics cards expensive. The work happens in another thread, so
// other requests are answered meanwhile.
const COST = { N: 2 ** 14, r: 8, p: 5 };
const KEY_LENGTH = 32;
const PREFIX = `scrypt$${COST.N}$${COST.r}$${COST.p}$`;

const scryptKey = (password, salt, { N, r, p }) => runScrypt(password, salt, KEY_LENGTH, { N, r, p, maxmem: 256 * N * r });

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptKey(password, salt, COST);
  return `${PREFIX}${salt.toString('base64')}$${key.toString('base64')}`;
}

export const isOutdatedHash = (storedHash) => !storedHash.startsWith(PREFIX);

async function computeKeys(password, storedHash) {
  const [method, ...parts] = storedHash.split('$');
  if (method === 'scrypt') {
    const [N, r, p, salt, key] = parts;
    const cost = { N: Number(N), r: Number(r), p: Number(p) };
    return [Buffer.from(key, 'base64'), await scryptKey(password, Buffer.from(salt, 'base64'), cost)];
  }
  if (method === 'pbkdf2_sha256') {
    // From before December 2026. Such a hash is replaced at the next sign-in.
    const [iterations, salt, key] = parts;
    return [Buffer.from(key, 'hex'), await runPbkdf2(password, salt, Number(iterations), KEY_LENGTH, 'sha256')];
  }
  throw new Error(`Unknown password method: ${method}`);
}

// Used when there is no such account or it has no password. The answer then takes
// just as long, so it does not reveal which addresses have an account.
const hashOfNobody = await hashPassword(randomBytes(32).toString('hex'));

export async function verifyPassword(password, storedHash) {
  const [expected, actual] = await computeKeys(password, storedHash || hashOfNobody);
  return Boolean(storedHash) && expected.length === actual.length && timingSafeEqual(expected, actual);
}
