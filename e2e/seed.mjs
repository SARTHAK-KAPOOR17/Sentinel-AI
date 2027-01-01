// Runs inside the test copy's backend container, started by run.mjs.
// Gives the demo three machines with a day of readings, and prints their keys.
import { closeDatabase, initializeDatabase, query } from './config/db.js';
import { addDemoServer } from './services/demoService.js';

const MACHINES = { 'web-01': 'Web server', 'db-01': 'Database', laptop: 'Workstation' };

await initializeDatabase();
const keys = {};
for (const [name, role] of Object.entries(MACHINES)) keys[name] = await addDemoServer({ name, role });

// The laptop was switched off two hours ago, which is no problem.
await query("UPDATE servers SET offline_alerts = false WHERE name = 'laptop'");
await query(
  `INSERT INTO telemetry (server_id, recorded_at, cpu, ram, disk, temperature, network, latency, processes, uptime_hours)
   SELECT s.id, NOW() - make_interval(secs => 10 * n), round((25 + 12 * sin(n / 900.0) + 6 * random())::numeric, 1),
          round((52 + 4 * random())::numeric, 1), 47.5, CASE WHEN s.name = 'laptop' THEN NULL ELSE 48.5 END,
          round((300 * random())::numeric, 1), round((20 + 10 * random())::numeric, 1), 190, 200
   FROM servers s CROSS JOIN generate_series(CASE WHEN s.name = 'laptop' THEN 720 ELSE 7 END, 8640) n
   -- A break of three hours, which charts must show as one.
   WHERE NOT (s.name = 'web-01' AND n BETWEEN 3000 AND 4080)`
);
await query(
  `UPDATE servers SET created_at = NOW() - interval '1 month', last_seen_at = NOW() - interval '2 hours',
          hostname = name || '.internal', os = 'Ubuntu 24.04 LTS'`
);

// Three hours ago, the database ran out of memory for a while. Its replay is tested.
await query(
  `UPDATE telemetry SET ram = round((52 + 44 * (1 - abs(extract(epoch FROM recorded_at - (NOW() - interval '165 minutes'))) / 2400))::numeric, 1)
   WHERE server_id = (SELECT id FROM servers WHERE name = 'db-01') AND recorded_at BETWEEN NOW() - interval '205 minutes' AND NOW() - interval '125 minutes'`
);
await query(
  `INSERT INTO alerts (server_id, cause, severity, value, opened_at, closed_at)
   SELECT id, 'ram', 'critical', 93.4, NOW() - interval '178 minutes', NOW() - interval '145 minutes' FROM servers WHERE name = 'db-01'`
);

process.stdout.write(JSON.stringify(keys));
await closeDatabase();
