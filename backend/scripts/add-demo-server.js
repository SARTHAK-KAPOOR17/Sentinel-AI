// Usage: node scripts/add-demo-server.js <name>
// Prints the API key for a server that visitors see in the public demo.

// Standard output must hold the key alone, so that scripts can read it.
process.env.LOG_LEVEL = 'silent';
const { closeDatabase, initializeDatabase } = await import('../config/db.js');
const { addDemoServer } = await import('../services/demoService.js');
const { serverInput } = await import('../schemas.js');

const { data: input, error } = serverInput.safeParse({ name: process.argv[2] });
if (error) {
  console.error(`${error.issues[0].message}\nUsage: node scripts/add-demo-server.js <name>`);
  process.exit(1);
}

await initializeDatabase();
process.stdout.write(`${await addDemoServer(input)}\n`);
await closeDatabase();
