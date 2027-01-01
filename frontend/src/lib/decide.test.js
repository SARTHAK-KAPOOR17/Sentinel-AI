import { expect, test } from 'vitest';
import { decide } from './decide.js';
import { assess } from './score.js';
import { isUnusual, usualRange } from './usual.js';

const server = (values, more) => ({ id: '1', name: 'db-01', offlineAlerts: true, recommendation: 'Check it.', ...assess(values), ...more });

test('the fix that lowers the score most is chosen', () => {
  const decision = decide(server({ cpu: 50, ram: 95, disk: 40 }), { ram: { low: 50, high: 60 } });
  expect(decision).toMatchObject({ kind: 'act', action: 'ram', title: 'Free memory' });
  expect(decision.options[0]).toMatchObject({ key: 'ram', target: 60 });
  expect(decision.options[0].riskAfter).toBeLessThan(60);
  expect(decision.options.find(({ key }) => key === 'cpu').drop).toBe(0);
});

test('it says so if one fix is not enough', () => {
  const { reason, options } = decide(server({ cpu: 93, ram: 94, disk: 40 }));
  expect(options[0].riskAfter).toBeGreaterThanOrEqual(85);
  expect(reason).toContain('Fix that next');
});

test('healthy, silent and switched-off servers', () => {
  expect(decide(server({ cpu: 20, ram: 30 })).title).toBe('Nothing to do');
  expect(decide({ ...server({}), status: 'Offline', risk: null }).title).toBe('Check the machine');
  expect(decide({ ...server({}), status: 'Offline', risk: null, offlineAlerts: false }).title).toBe('Nothing to do');
  expect(decide({ ...server({}), status: 'Pending', risk: null }).title).toBe('Start the agent');
});

test('what is usual comes from the last week, without its extremes', () => {
  const points = [...Array(20).fill({ ram: 50 }), { ram: 99 }, {}, ...Array(20).fill({ ram: 60 })];
  expect(usualRange(points, 'ram')).toEqual({ low: 50, high: 60 });
  expect(usualRange(points.slice(0, 3), 'ram')).toBeNull();
  expect(isUnusual(85, { low: 50, high: 60 })).toBe(true);
  expect(isUnusual(65, { low: 50, high: 60 })).toBe(false);
  expect(isUnusual(65, null)).toBe(false);
});
