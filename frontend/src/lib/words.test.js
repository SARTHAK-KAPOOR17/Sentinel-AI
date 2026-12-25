import { describe, expect, test } from 'vitest';
import { byUrgency, describeServers, toneOf } from './words.js';

const server = (name, status, more) => ({ name, status, offlineAlerts: true, cause: 'Memory is at 95%', recommendation: 'Restart the heaviest process.', ...more });
const sleeping = (name) => server(name, 'Offline', { offlineAlerts: false });

describe('the sentence about all servers', () => {
  const titles = [
    [[server('web', 'Healthy')], 'web is fine.'],
    [[server('web', 'Healthy'), server('db', 'Healthy')], 'All 2 servers are fine.'],
    [[server('web', 'Healthy'), sleeping('laptop')], 'web is fine.'],
    [[server('web', 'Healthy'), server('db', 'Healthy'), sleeping('laptop')], '2 servers are running, all fine.'],
    [[sleeping('laptop')], 'laptop is switched off.'],
    [[server('web', 'Pending')], 'Waiting for web.'],
    [[server('web', 'Warning'), server('db', 'Healthy')], 'web needs attention.'],
    [[server('web', 'Offline'), server('db', 'Healthy')], 'web is offline.'],
    [[server('web', 'Critical'), server('db', 'Warning'), server('cache', 'Healthy')], '2 of 3 servers need attention.']
  ];
  test.each(titles)('case %#', (servers, title) => expect(describeServers(servers).title).toBe(title));

  test('says what is wrong and what to do', () => {
    expect(describeServers([server('web', 'Critical')])).toEqual({
      tone: 'bad',
      title: 'web needs attention.',
      text: 'Memory is at 95%. Restart the heaviest process.'
    });
  });

  test('mentions servers that are switched off or have not started yet', () => {
    const { tone, text } = describeServers([server('web', 'Healthy'), sleeping('laptop'), sleeping('tablet'), server('db', 'Pending')]);
    expect(tone).toBe('quiet');
    expect(text).toBe('laptop and tablet are switched off. Still waiting for db.');
  });
});

describe('urgency', () => {
  test('a computer that may be switched off is no trouble', () => {
    expect(toneOf(sleeping('laptop'))).toBe('quiet');
    expect(toneOf(server('web', 'Offline'))).toBe('bad');
  });

  test('the most urgent server is listed first', () => {
    const servers = [server('b', 'Healthy'), sleeping('laptop'), server('warm', 'Warning'), server('gone', 'Offline'), server('full', 'Critical'), server('a', 'Healthy')];
    expect(servers.sort(byUrgency).map(({ name }) => name)).toEqual(['full', 'gone', 'warm', 'laptop', 'a', 'b']);
  });
});
