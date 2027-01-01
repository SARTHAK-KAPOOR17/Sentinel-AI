import { count, formatValue } from './format.js';
import { assess, CRITICAL_SCORE, ownLimits, RULES, WARNING_SCORE } from './score.js';

export const MINUTE = 60_000;
// The replay of an alert begins this long before it, so that one sees it build up.
const LEAD = 30;
const RUN_UP = 10;
// Single calm minutes within a problem do not make two of it.
const SAME_PROBLEM = 2;

// The server keeps readings for this long. Its alerts are kept for longer.
export const DAYS_KEPT = 30;
export const canReplay = ({ openedAt }, now) => now - new Date(openedAt) < DAYS_KEPT * 24 * 60 * MINUTE;

const toMinute = (time) => Math.floor(new Date(time).getTime() / MINUTE) * MINUTE;
export function replayPath({ serverId, openedAt }) {
  const opened = toMinute(openedAt);
  return `/replay?${new URLSearchParams({ from: new Date(opened - LEAD * MINUTE).toISOString(), at: new Date(opened - RUN_UP * MINUTE).toISOString(), server: serverId })}`;
}

// A server as it was in one minute. If that minute is missing, the one before counts,
// because readings can arrive a few seconds late.
export function serverAt(server, readings, minute) {
  const known = [minute, minute - 1].find((at) => Number.isFinite(readings?.cpu[at]));
  if (known === undefined) return { ...server, cpu: null, ram: null, risk: null, status: readings ? 'Offline' : 'Pending', factors: [], cause: 'It did not report at this moment', recommendation: '' };
  const values = Object.fromEntries(Object.entries(readings).map(([name, list]) => [name, list[known]]));
  return { ...server, ...values, ...assess(values, ownLimits(server)) };
}

const valueOf = ({ key, reading }) => formatValue(reading, RULES[key].unit);

// The times from "from" to "to" in which something was true, without short breaks.
function findSpans(list, isIt, longestBreak) {
  const spans = [];
  list.forEach((item, at) => {
    if (!isIt(item)) return;
    const last = spans.at(-1);
    if (last && at - last.to - 1 <= longestBreak) last.to = at;
    else spans.push({ from: at, to: at });
  });
  return spans;
}

// Tells the two hours of one server as a list of events, and in a few sentences.
export function tellStory(server, readings, { from, steps, alerts }) {
  if (!readings) return { risks: Array(steps).fill(null), events: [], summary: 'It sent no readings during this time.' };
  const states = Array.from({ length: steps }, (_, minute) => serverAt(server, readings, minute));
  const risks = states.map(({ risk }) => risk);
  const events = [];
  const add = (minute, tone, title, text = '', isAlert = false) => events.push({ minute, tone, title, text, isAlert });
  const sentences = [];

  const troubles = findSpans(risks, (risk) => risk >= WARNING_SCORE, SAME_PROBLEM);
  for (const span of troubles) {
    const [first] = states[span.from].factors;
    if (span.from) add(span.from, 'warn', `${first.label} passes its warning limit`, `${valueOf(first)}, risk ${risks[span.from]}`);
    else add(0, 'warn', `${first.label} is already above its warning limit`, `${valueOf(first)}, risk ${risks[0]}`);
    const part = risks.slice(span.from, span.to + 1);
    const critical = part.findIndex((risk) => risk >= CRITICAL_SCORE);
    if (critical >= 0) add(span.from + critical, 'bad', 'It gets critical', `Risk ${part[critical]}`);
    const peak = span.from + part.indexOf(Math.max(...part));
    const [worst] = states[peak].factors;
    add(peak, risks[peak] >= CRITICAL_SCORE ? 'bad' : 'warn', 'The worst moment', `${worst.label} at ${valueOf(worst)}, risk ${risks[peak]}`);
    const isOver = span.to < steps - 1;
    if (isOver && risks[span.to + 1] !== null) add(span.to + 1, 'quiet', 'Back below all limits', `Risk ${risks[span.to + 1]}`);

    // How it got there: from the lowest value shortly before.
    const before = Array.from({ length: Math.min(LEAD, span.from) }, (_, i) => span.from - 1 - i).filter((minute) => Number.isFinite(readings[worst.key]?.[minute]));
    const lowest = Math.min(...before.map((minute) => readings[worst.key][minute]));
    const start = before.find((minute) => readings[worst.key][minute] <= lowest + 1);
    if (start !== undefined) sentences.push(`${worst.label} rose from ${formatValue(readings[worst.key][start], RULES[worst.key].unit)} to ${valueOf(worst)} within ${count(peak - start, 'minute')}, and the risk from ${risks[start] ?? '–'} to ${risks[peak]}.`);
    else sentences.push(`${worst.label} reached ${valueOf(worst)}, which is a risk of ${risks[peak]}.`);
    sentences.push(isOver ? `The problem lasted ${count(span.to - span.from + 1, 'minute')}.` : 'At the end of this replay, the problem was not over.');
  }

  for (const span of findSpans(risks, (risk) => risk === null, 0)) {
    if (span.from) add(span.from, 'bad', 'No more readings arrive');
    if (span.to < steps - 1) add(span.to + 1, 'quiet', span.from ? 'Readings arrive again' : 'The first reading arrives');
    sentences.push(span.to < steps - 1 ? `It did not report for ${count(span.to - span.from + 1, 'minute')}.` : 'It did not report at the end.');
  }

  const start = new Date(from).getTime();
  const minuteOf = (time) => Math.floor((new Date(time).getTime() - start) / MINUTE);
  for (const alert of alerts.filter(({ serverId }) => serverId === server.id)) {
    const [opened, closed] = [minuteOf(alert.openedAt), alert.closedAt ? minuteOf(alert.closedAt) : Infinity];
    if (opened >= 0) {
      const trouble = alert.cause === 'offline' ? null : troubles.find((span) => opened >= span.from && opened <= span.to + 1);
      const delay = trouble && trouble.from ? opened - trouble.from : null;
      add(opened, alert.severity === 'critical' ? 'bad' : 'warn', 'Sentinel opens an alert', delay === null ? alert.message : delay < 2 ? 'Right after the limit was passed' : `${delay} minutes after the limit was passed`, true);
    }
    if (closed < steps) add(closed, 'quiet', 'The alert closes by itself');
  }
  return { risks, events: events.sort((a, b) => a.minute - b.minute), summary: sentences.join(' ') || 'Nothing happened here. All readings stayed below their limits.' };
}
