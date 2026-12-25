import { expect, test } from 'vitest';
import { writeReport } from './report.js';

const server = { name: 'web (old) – 1', status: 'Warning', risk: 70, role: 'API', environment: 'production', cpu: 81.5, ram: 40, disk: 30, temperature: null, lastSeen: '2026-12-25T10:00:00.000Z', cause: 'CPU is at 81.5%', recommendation: 'Find the busiest process.' };
const summary = { healthy: 1, warning: 1, critical: 0, offline: 0, pending: 0 };
const pdf = writeReport({ server, summary, alerts: [{}], now: new Date('2026-12-25T10:00:05Z') });

test('the report says how the server is', () => {
  for (const text of ['(web \\(old\\) - 1)', '(Risk score: 70 of 100)', '(CPU: 81.5%)', '(Temperature: -)', '(Open alerts: 1)']) expect(pdf).toContain(text);
});

test('the report is a valid PDF: its table leads to each part, and lengths are right', () => {
  const places = [...pdf.matchAll(/^(\d{10}) 00000 n $/gm)].map(([, place]) => Number(place));
  expect(places).toHaveLength(6);
  places.forEach((place, index) => expect(pdf.slice(place)).toMatch(new RegExp(`^${index + 1} 0 obj\n`)));
  expect(pdf.slice(Number(pdf.match(/startxref\n(\d+)/)[1]))).toMatch(/^xref\n0 7\n/);
  const [, length, page] = pdf.match(/\/Length (\d+) >>\nstream\n([\s\S]*)\nendstream/);
  expect(page).toHaveLength(Number(length));
});
