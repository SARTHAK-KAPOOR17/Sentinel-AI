import { expect, test } from 'vitest';
import { replayPath, serverAt, tellStory } from './replay.js';

const FROM = '2027-01-01T12:00:00.000Z';
const at = (minute) => new Date(Date.parse(FROM) + minute * 60_000).toISOString();
const server = { id: 'a', name: 'db-01', role: 'Database' };
// Memory follows the given list. Everything else is calm.
function measure(ram) {
  const all = (value) => ram.map((known) => (known === null ? null : value));
  return { cpu: all(20), ram, disk: all(40), temperature: all(null), network: all(300), latency: all(12), processes: all(180), uptimeHours: all(90) };
}
const titles = ({ events }) => events.map(({ minute, title }) => `${minute} ${title}`);

test('an alert is replayed from half an hour before it', () => {
  const params = new URLSearchParams(replayPath({ serverId: 'a', openedAt: '2027-01-01T12:30:42.000Z' }).split('?')[1]);
  expect(Object.fromEntries(params)).toEqual({ from: FROM, at: at(20), server: 'a' });
});

test('a server is shown as it was in that minute', () => {
  const readings = measure([50, 95, null, null]);
  expect(serverAt(server, readings, 0)).toMatchObject({ name: 'db-01', ram: 50, status: 'Healthy' });
  expect(serverAt(server, readings, 1)).toMatchObject({ ram: 95, status: 'Critical' });
  // One missing minute is a late reading. Two are silence.
  expect(serverAt(server, readings, 2).status).toBe('Critical');
  expect(serverAt(server, readings, 3)).toMatchObject({ risk: null, status: 'Offline', factors: [] });
});

test('a problem is told from its beginning to its end', () => {
  const ram = [50, 50, 60, 70, 82, 79, 93, 96, 90, 60, 50];
  const alerts = [
    { serverId: 'a', cause: 'ram', severity: 'critical', message: 'Memory reached 93%', openedAt: at(6), closedAt: at(9) },
    { serverId: 'another', cause: 'ram', severity: 'critical', message: 'Memory reached 99%', openedAt: at(1), closedAt: null }
  ];
  const story = tellStory(server, measure(ram), { from: FROM, steps: ram.length, alerts });
  // The calm minute in between does not split it in two.
  expect(titles(story)).toEqual([
    '4 Memory passes its warning limit', '6 It gets critical', '6 Sentinel opens an alert', '7 The worst moment', '9 Back below all limits', '9 The alert closes by itself'
  ]);
  expect(story.events[2].text).toBe('2 minutes after the limit was passed');
  expect(story.summary).toBe('Memory rose from 50% to 96% within 6 minutes, and the risk from 14 to 91. The problem lasted 5 minutes.');
});

test('silence is told too, and so is a quiet time', () => {
  const ram = [50, null, null, null, 50, 50];
  const silent = tellStory(server, measure(ram), { from: FROM, steps: 6, alerts: [] });
  expect(titles(silent)).toEqual(['2 No more readings arrive', '4 Readings arrive again']);
  expect(silent.summary).toBe('It did not report for 2 minutes.');
  const quiet = tellStory(server, measure([50, 51, 50]), { from: FROM, steps: 3, alerts: [] });
  expect(quiet).toMatchObject({ events: [], summary: 'Nothing happened here. All readings stayed below their limits.' });
});

test('a server that sent nothing at all is not in trouble', () => {
  expect(serverAt(server, undefined, 0)).toMatchObject({ risk: null, status: 'Pending' });
  expect(tellStory(server, undefined, { from: FROM, steps: 2, alerts: [] })).toEqual({ risks: [null, null], events: [], summary: 'It sent no readings during this time.' });
});

test('a problem that began earlier and goes on is told like that', () => {
  const story = tellStory(server, measure([85, 86, 87]), { from: FROM, steps: 3, alerts: [] });
  expect(titles(story)).toEqual(['0 Memory is already above its warning limit', '2 The worst moment']);
  expect(story.summary).toBe('Memory reached 87%, which is a risk of 74. At the end of this replay, the problem was not over.');
});
