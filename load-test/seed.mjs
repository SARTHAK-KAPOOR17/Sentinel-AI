// Runs inside the test copy's backend container, started by run.mjs.
// Creates made-up users, servers and readings, then prints the users' tokens and keys.
import { randomBytes } from 'crypto';
import { closeDatabase, initializeDatabase, query, transaction } from './config/db.js';
import { createServer } from './models/serverModel.js';
import { registerCredentialUser } from './services/authService.js';
import { createAuthToken } from './services/jwtService.js';
import { createApiKey } from './services/monitoringService.js';

const [users, serversPerUser, readingsPerServer] = process.argv.slice(2).map(Number);

await initializeDatabase();

const people = [];
for (let number = 1; number <= users; number += 1) {
  const { user } = await registerCredentialUser({
    name: `User ${number}`,
    email: `user-${number}@example.test`,
    password: randomBytes(16).toString('hex')
  });
  const person = { token: createAuthToken(user), servers: [] };
  for (let index = 1; index <= serversPerUser; index += 1) {
    const name = `user-${number}-server-${index}`;
    const { key, keyHash } = createApiKey();
    await createServer({ userId: user.id, name, role: 'Application', environment: 'production', apiKeyHash: keyHash });
    person.servers.push({ name, key });
  }
  people.push(person);
}

await transaction(async () => {
  // The app stops its own queries after 20 seconds, but this one is far bigger.
  await query('SET LOCAL statement_timeout = 0');
  // One reading every 10 seconds, rounded like the agent's own.
  await query(
    `INSERT INTO telemetry (server_id, recorded_at, cpu, ram, disk, network, latency, processes, uptime_hours)
     SELECT s.id, NOW() - make_interval(secs => 10 * n), round((10 + 40 * random())::numeric, 1),
            round((40 + 20 * random())::numeric, 1), 55.2, round((200 * random())::numeric, 1),
            round((20 + 30 * random())::numeric, 1), 180 + (40 * random())::int, round((500 - n / 360.0)::numeric, 2)
     FROM servers s CROSS JOIN generate_series(1, $1::int) n`,
    [readingsPerServer]
  );
  await query('UPDATE servers SET last_seen_at = NOW()');
});
await query('ANALYZE');

process.stdout.write(JSON.stringify(people));
await closeDatabase();
