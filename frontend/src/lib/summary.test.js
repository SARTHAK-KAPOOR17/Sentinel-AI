import { describe, expect, test } from 'vitest';
import { healthOf, summarize } from './summary.js';

const server = (status, risk, cpu, ram) => ({ status, risk, cpu, ram });

describe('the numbers over all servers', () => {
  test('count each state, and average what is reported', () => {
    const summary = summarize([server('Healthy', 20, 10, 40), server('Critical', 90, 95, 60), server('Offline', null, 100, 100), server('Pending', null)]);
    expect(summary).toEqual({ healthy: 1, warning: 0, critical: 1, offline: 1, pending: 1, health: 45, cpu: 52.5, ram: 50, highestRisk: 90 });
  });

  test('are missing, and not zero, while no server reports', () => {
    const { health, cpu, highestRisk } = summarize([server('Offline', null, 50, 50)]);
    expect([health, cpu, highestRisk]).toEqual([null, null, null]);
    expect(healthOf({ risk: null })).toBeNull();
  });
});
