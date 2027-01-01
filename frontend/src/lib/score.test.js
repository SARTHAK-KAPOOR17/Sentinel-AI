import { expect, test } from 'vitest';
import { assessRisk, RESOURCES } from '../../../backend/services/riskService.js';
import { assess, RULES } from './score.js';

test('the pages score exactly like the backend', () => {
  for (const [key, { label, warning, critical }] of Object.entries(RESOURCES)) expect(RULES[key]).toMatchObject({ label, warning, critical });
  const own = { cpu: 60, ram: null, disk: 95 };
  for (let value = 0; value <= 100; value += 2.5) {
    for (const values of [{ cpu: value, ram: 40, disk: 30, temperature: 50 }, { cpu: 20, ram: value, disk: 88 }, { cpu: 100 - value, ram: 100 - value, disk: value, temperature: value }]) {
      for (const limits of [{}, own]) {
        const here = assess(values, limits);
        const there = assessRisk(values, limits);
        expect([here.risk, here.status, here.factors.map(({ key, score }) => [key, score])]).toEqual([there.risk, there.status, there.factors.map(({ key, score }) => [key, score])]);
      }
    }
  }
});

test('a server without readings has no score', () => {
  expect(assess({}).risk).toBeNull();
});
