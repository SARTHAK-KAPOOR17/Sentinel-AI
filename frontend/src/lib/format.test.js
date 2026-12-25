import { describe, expect, test } from 'vitest';
import { formatDuration, formatRecent, formatValue } from './format.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('values', () => {
  test('are rounded and have a unit', () => {
    expect(formatValue(84.46, 'percent')).toBe('84%');
    expect(formatValue(4.26, 'milliseconds')).toBe('4.3\u00a0ms');
    expect(formatValue(120.4, 'milliseconds')).toBe('120\u00a0ms');
    expect(formatValue(999, 'speed')).toBe('999\u00a0KB/s');
    expect(formatValue(1840, 'speed')).toBe('1.8\u00a0MB/s');
  });

  test('that a machine does not report are a dash, never a zero', () => {
    expect(formatValue(null, 'degrees')).toBe('–');
    expect(formatValue(undefined, 'percent')).toBe('–');
    expect(formatValue(0, 'percent')).toBe('0%');
  });
});

test('durations use the unit that fits', () => {
  expect([20_000, MINUTE, 80 * MINUTE, 5 * HOUR, 47 * HOUR, 72 * HOUR].map(formatDuration)).toEqual([
    'less than a minute', '1 minute', '80 minutes', '5 hours', '47 hours', '3 days'
  ]);
});

test('times of another day carry their date', () => {
  const now = new Date(2026, 11, 25, 9).getTime();
  expect(formatRecent(new Date(2026, 11, 25, 7, 5), now)).toMatch(/^0?7:05/);
  expect(formatRecent(new Date(2026, 11, 24, 7, 5), now)).toMatch(/24/);
});
