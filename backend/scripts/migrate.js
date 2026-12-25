// Usage: node scripts/migrate.js
// Brings the tables up to date without starting the app.
import { closeDatabase, initializeDatabase } from '../config/db.js';

await initializeDatabase();
await closeDatabase();
