// Usage: node scripts/add-demo-server.js <name>
// Prints the API key for a server that visitors see in the public demo.
import { closeDatabase, initializeDatabase } from '../config/db.js';
import { addDemoServer } from '../services/demoService.js';
import { parseServerInput } from '../services/monitoringService.js';

const input = parseServerInput({ name: process.argv[2] });
if (input.error) {
  console.error(`${input.error}\nUsage: node scripts/add-demo-server.js <name>`);
  process.exit(1);
}

// Keep standard output to the key alone, so that scripts can read it.
console.log = console.error;
await initializeDatabase();
process.stdout.write(`${await addDemoServer(input)}\n`);
await closeDatabase();
