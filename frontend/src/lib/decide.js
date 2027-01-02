import { assess, ownLimits, WARNING_SCORE } from './score.js';
import { toneOf } from './words.js';

// Turns the state of a server into one decision, with every step that led to it.
const FIXES = {
  cpu: { title: 'Take load off the CPU', to: 'CPU' },
  ram: { title: 'Free memory', to: 'memory' },
  disk: { title: 'Clear the disk', to: 'the disk' },
  temperature: { title: 'Cool it down', to: 'the temperature' }
};
// What a fix is assumed to reach if nothing is known about the usual level.
const BELOW_WARNING = 10;

export function decide(server, usual = {}) {
  const { status, factors, risk } = server;
  if (status === 'Pending') return { kind: 'wait', title: 'Start the agent', reason: 'This server has not reported yet.', options: [] };
  if (status === 'Offline') {
    const isExpected = toneOf(server) === 'quiet';
    return { kind: isExpected ? 'wait' : 'act', title: isExpected ? 'Nothing to do' : 'Check the machine', reason: isExpected ? 'It is switched off, and its owner said that this is fine.' : server.recommendation, options: [] };
  }
  const values = Object.fromEntries(factors.map(({ key, reading }) => [key, reading]));
  // Each fix is scored by the same rules, as if only that reading had changed. It is
  // compared with the score of these rounded readings, which can be a point off.
  const before = assess(values, ownLimits(server)).risk;
  const options = factors
    .map(({ key, reading, warning }) => {
      const target = Math.floor(Math.min(reading, usual[key]?.high ?? warning - BELOW_WARNING, warning - BELOW_WARNING));
      const after = assess({ ...values, [key]: target }, ownLimits(server));
      const drop = Math.max(0, before - after.risk);
      return { key, title: FIXES[key].title, name: FIXES[key].to, from: reading, target, riskAfter: drop ? after.risk : risk, next: after.factors[0], drop };
    })
    .sort((a, b) => b.drop - a.drop);
  const [best] = options;
  if (status === 'Healthy') {
    const [top] = factors;
    return { kind: 'wait', title: 'Nothing to do', reason: top ? `${top.label} is the closest to its limit, and still ${Math.round(top.warning - top.reading)} points below it.` : 'All is well.', options };
  }
  const isEnough = best.riskAfter < WARNING_SCORE;
  return {
    kind: status === 'Critical' ? 'act' : 'plan',
    title: best.title,
    action: best.key,
    reason: isEnough ? `That alone brings the score from ${risk} to ${best.riskAfter}.` : `It helps, but ${best.next.label} then keeps the score at ${best.riskAfter}. Fix that next.`,
    options
  };
}
