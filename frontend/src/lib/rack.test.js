import { expect, test } from 'vitest';
import { LENGTH, PRACTICE, practiceServer } from './practice.js';
import { toRack } from './rack.js';
import { assess } from './score.js';

const server = (values, more) => ({ id: '1', name: 'web-01', ...values, ...assess(values), ...more });
const unit = (rack, wanted) => rack.units.find(({ key }) => key === wanted);

test('a rack shows what was measured, and its limits', () => {
  const rack = toRack(server({ cpu: 40, ram: 85, disk: 30, network: 999 }));
  expect(rack).toMatchObject({ risk: 70, tone: 'warn', spin: 0.4 });
  expect(unit(rack, 'ram')).toMatchObject({ text: '85%', share: 0.85, marks: [0.8, 0.92], tone: 'warn' });
  expect(unit(rack, 'network').share).toBeCloseTo(0.75, 2);
  expect(unit(rack, 'temperature')).toMatchObject({ text: '–', share: 0, tone: 'off' });
});

test('a server that is off shows no old values', () => {
  const rack = toRack(server({ cpu: 99, ram: 85 }, { status: 'Offline', risk: null, factors: [] }));
  expect(rack).toMatchObject({ risk: null, tone: 'off', spin: 0, traffic: 0 });
  expect(rack.units.every(({ text, tone }) => text === '–' && tone === 'off')).toBe(true);
});

test.each(Object.keys(PRACTICE))('the practice failure "%s" starts fine and ends in trouble', (key) => {
  expect(practiceServer(key, 0).status).toBe('Healthy');
  expect(practiceServer(key, LENGTH).status).toBe('Critical');
});
