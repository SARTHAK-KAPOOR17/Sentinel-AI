import { describe, expect, test } from 'vitest';
import { describeStrip, drawBand, drawBars, drawLine, findRuns, findTimeMarks, roundUp } from './plot.js';

describe('charts', () => {
  test('are interrupted where nothing was measured', () => {
    expect(findRuns([1, 2, undefined, null, 3])).toEqual([{ start: 0, values: [1, 2] }, { start: 4, values: [3] }]);
    expect(findRuns([undefined, null])).toEqual([]);
    expect(drawLine([10, undefined, 30], 100).match(/M/g)).toHaveLength(2);
  });

  test('draw the highest value at the top, and a single one as a short line', () => {
    expect(drawLine([100], 100)).toBe('M0,0L0.5,0L1,0');
    expect(drawLine([0], 100)).toBe('M0,100L0.5,100L1,100');
    // Nothing leaves the chart, even if a value is above its scale.
    expect(drawLine([130], 100)).toBe('M0,0L0.5,0L1,0');
  });

  test('fill the area between the average and the peak, once for each stretch', () => {
    const band = drawBand([10, undefined, 20], [30, undefined, 40], 100);
    expect(band.match(/M/g)).toHaveLength(2);
    expect(band.match(/Z/g)).toHaveLength(2);
  });

  test('give an idle machine a visible bar, unlike one that is switched off', () => {
    expect(drawBars([0])).toBe('M0,100V93.0H1V100Z');
    expect(drawBars([100])).toBe('M0,100V0.0H1V100Z');
    expect(drawBars([null])).toBe('');
  });

  test('end their scale at a round number', () => {
    expect([0.3, 7, 18, 430, 1000, 1001].map(roundUp)).toEqual([0.5, 10, 20, 500, 1000, 2000]);
    expect(roundUp(0)).toBe(1);
    expect(roundUp(undefined)).toBe(1);
  });
});

describe('the time axis', () => {
  const at = (...parts) => new Date(2026, 11, ...parts).getTime();

  test('has its marks at round times of the local clock', () => {
    const marks = findTimeMarks(at(24, 13, 40), at(25, 13, 40), '24h');
    expect(marks.map(({ position }) => Math.round(position * 24 * 60))).toEqual([260, 620, 980, 1340]);
    expect(findTimeMarks(at(25, 12, 52), at(25, 13, 52), '1h').map(({ position }) => Math.round(position * 60))).toEqual([8, 23, 38, 53]);
  });

  test('has one mark for each midnight of a week', () => {
    const marks = findTimeMarks(at(18, 13), at(25, 13), '7d');
    expect(marks).toHaveLength(7);
    expect(marks[0].position).toBeCloseTo(11 / 168);
  });
});

describe('the strip of a day in words', () => {
  const start = new Date(2026, 11, 24, 12).toISOString();
  const describeDay = (cpu, level) => describeStrip({ cpu, level }, start, 600);

  test('names the highest value, problems and breaks', () => {
    const text = describeDay([20, 91, null, null, null, 40], [0, 2, null, null, null, 0]);
    expect(text).toMatch(/^Highest CPU use in the last 24 hours: 91% at 12:10/);
    expect(text).toContain('Problems for about 10 minutes.');
    expect(text).toContain('No readings for about 30 minutes.');
  });

  test('says so if there is nothing to describe', () => {
    expect(describeDay([null, null], [null, null])).toBe('No readings in the last 24 hours.');
  });
});
