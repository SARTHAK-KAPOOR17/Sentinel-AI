// Keeps two machines of the demo reporting while the tests run: one is fine, and the
// memory of the other is almost full.
import { LAST_MINUTE, sendReadings } from './helpers.js';

const STATES = { 'web-01': { cpu: 31, ram: 55 }, 'db-01': { cpu: 44, ram: 95.5 } };

export default async function reportDemoMachines() {
  const keys = JSON.parse(process.env.DEMO_KEYS);
  const report = (ages) => Promise.all(Object.entries(STATES).map(([name, state]) => sendReadings(keys[name], state, ages)));
  await report(LAST_MINUTE);
  const timer = setInterval(() => report([0]).catch((error) => console.error(error.message)), 10_000);
  return () => clearInterval(timer);
}
