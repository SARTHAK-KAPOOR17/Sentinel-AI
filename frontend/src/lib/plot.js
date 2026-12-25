import { formatClock, formatDay, formatDuration, formatTime, formatWeekday } from './format.js';

// Charts are drawn "count" steps wide and 100 high, and then stretched to the width
// of the page. So nothing has to be measured or drawn again when the size changes.
const HEIGHT = 100;
const heightOf = (value, max) => HEIGHT - (Math.min(value, max) / max) * HEIGHT;
const isMeasured = (value) => Number.isFinite(value);

// Splits the values into unbroken stretches: [{ start, values }].
export function findRuns(values) {
  const runs = [];
  values.forEach((value, index) => {
    if (!isMeasured(value)) return;
    if (index && isMeasured(values[index - 1])) runs.at(-1).values.push(value);
    else runs.push({ start: index, values: [value] });
  });
  return runs;
}

const at = ([x, y]) => `${Number(x.toFixed(2))},${Number(y.toFixed(2))}`;

// A smooth curve through points that are one step apart. Between two of them it never
// goes higher or lower than they are, so it shows no peak that was not measured
// (the method of Fritsch and Carlson).
function curve(points) {
  const rises = points.slice(1).map(([, y], index) => y - points[index][1]);
  const slopes = points.map((_, index) => {
    const before = rises[index - 1] ?? rises[index] ?? 0;
    const after = rises[index] ?? before;
    if (before * after <= 0) return 0;
    return Math.sign(after) * Math.min(Math.abs(before + after) / 2, 3 * Math.abs(before), 3 * Math.abs(after));
  });
  return points
    .slice(1)
    .map(([x, y], index) => {
      const [lastX, lastY] = points[index];
      const third = (x - lastX) / 3;
      return `C${at([lastX + third, lastY + slopes[index] / 3])} ${at([x - third, y - slopes[index + 1] / 3])} ${at([x, y])}`;
    })
    .join('');
}

// One point in the middle of each step, and a straight piece at both ends of the
// stretch. So a single value between two breaks is still visible, as a short line.
function trace({ start, values }, max, isBackwards = false) {
  const middle = values.map((value, index) => [start + index + 0.5, heightOf(value, max)]);
  const ends = [[start, middle[0][1]], [start + values.length, middle.at(-1)[1]]];
  if (isBackwards) [middle, ends].forEach((list) => list.reverse());
  return `${at(ends[0])}L${at(middle[0])}${curve(middle)}L${at(ends[1])}`;
}

export const drawLine = (values, max) => findRuns(values).map((run) => `M${trace(run, max)}`).join('');

// The area under a line.
export const drawArea = (values, max) =>
  findRuns(values)
    .map((run) => `M${trace(run, max)}V${HEIGHT}H${run.start}Z`)
    .join('');

// The area between two lines that have the same breaks.
export function drawBand(lows, highs, max) {
  const lowRuns = findRuns(lows);
  return findRuns(highs)
    .map((run, index) => `M${trace(run, max)}L${trace(lowRuns[index], max, true)}Z`)
    .join('');
}

// The newest readings follow each other every few seconds. After a longer silence, an
// empty point makes the line stop, instead of crossing a time that was not measured.
const SILENCE = 60_000;
export const addBreaks = (points) =>
  points.flatMap((point, index) => {
    const before = points[index - 1];
    return before && new Date(point.time) - new Date(before.time) > SILENCE ? [{ time: before.time }, point] : [point];
  });

// Bars side by side without gaps. Even a value of zero has some height, so that "idle"
// looks different from "switched off".
const LOWEST_BAR = 7;
export const drawBars = (values) =>
  findRuns(values)
    .map(({ start, values: bars }) => {
      const tops = bars.map((value, index) => `V${(HEIGHT - LOWEST_BAR - (value * (HEIGHT - LOWEST_BAR)) / 100).toFixed(1)}H${start + index + 1}`);
      return `M${start},${HEIGHT}${tops.join('')}V${HEIGHT}Z`;
    })
    .join('');

// The next round number. A quarter of it is round too, for the lines of the grid.
export function roundUp(value) {
  if (!(value > 0)) return 1;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 6, 8, 10].map((step) => step * size).find((step) => step >= value);
}

const STEPS = {
  '1h': { next: (date) => date.setMinutes(date.getMinutes() + 15), align: (date) => date.setMinutes(Math.floor(date.getMinutes() / 15) * 15, 0, 0), label: formatTime },
  '24h': { next: (date) => date.setHours(date.getHours() + 6), align: (date) => date.setHours(Math.floor(date.getHours() / 6) * 6, 0, 0, 0), label: formatTime },
  '7d': { next: (date) => date.setDate(date.getDate() + 1), align: (date) => date.setHours(0, 0, 0, 0), label: formatWeekday },
  '30d': { next: (date) => date.setDate(date.getDate() + 7), align: (date) => date.setHours(0, 0, 0, 0), label: formatDay }
};

// Live readings do not arrive at round times, so every few of them are marked.
const LIVE_MARKS = 4;
const findLiveMarks = (points) =>
  Array.from({ length: LIVE_MARKS }, (_, index) => (index + 0.5) / LIVE_MARKS).flatMap((position) => {
    const point = points[Math.floor(position * points.length)];
    return point ? [{ position, label: formatClock(point.time) }] : [];
  });

export function findMarks({ range, points, stepSeconds }) {
  if (range === 'live') return findLiveMarks(points);
  const start = new Date(points[0].time).getTime();
  return findTimeMarks(start, start + points.length * stepSeconds * 1000, range);
}

// Marks for the time axis at round times of the viewer's own clock.
export function findTimeMarks(start, end, range) {
  const { next, align, label } = STEPS[range];
  const [from, to] = [new Date(start).getTime(), new Date(end).getTime()];
  const marks = [];
  const date = new Date(from);
  align(date);
  while (date.getTime() <= to) {
    const time = date.getTime();
    if (time >= from) marks.push({ position: (time - from) / (to - from), label: label(time) });
    next(date);
  }
  return marks;
}

// Describes a strip of the last 24 hours for people who cannot see it.
export function describeStrip({ cpu, level }, start, stepSeconds) {
  const measured = cpu.filter(isMeasured);
  if (!measured.length) return 'No readings in the last 24 hours.';
  const highest = Math.max(...measured);
  const lasting = (steps) => formatDuration(steps * stepSeconds * 1000);
  const [missing, troubled] = [cpu.length - measured.length, level.filter((value) => value > 0).length];
  const sentences = [`Highest CPU use in the last 24 hours: ${highest}% at ${formatTime(new Date(start).getTime() + cpu.indexOf(highest) * stepSeconds * 1000)}.`];
  if (troubled) sentences.push(`Problems for about ${lasting(troubled)}.`);
  if (missing) sentences.push(`No readings for about ${lasting(missing)}.`);
  return sentences.join(' ');
}
