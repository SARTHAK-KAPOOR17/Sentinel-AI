import { formatDay, formatDuration, formatHour, formatTime, formatWeekday } from './format.js';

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

// One corner in the middle of each step, and one at both ends of the stretch. So a
// single value between two breaks is still visible, as a short line.
function cornersOf({ start, values }, max) {
  const middle = values.map((value, index) => [start + index + 0.5, heightOf(value, max)]);
  return [[start, middle[0][1]], ...middle, [start + values.length, middle.at(-1)[1]]];
}
const connect = (corners) => corners.map(([x, y]) => `${x},${Number(y.toFixed(2))}`).join('L');

export const drawLine = (values, max) => findRuns(values).map((run) => `M${connect(cornersOf(run, max))}`).join('');

// The area between two lines that have the same breaks.
export function drawBand(lows, highs, max) {
  const lowRuns = findRuns(lows);
  return findRuns(highs)
    .map((run, index) => `M${connect([...cornersOf(run, max), ...cornersOf(lowRuns[index], max).reverse()])}Z`)
    .join('');
}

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

// The next round number: 1, 2 or 5 with zeros.
export function roundUp(value) {
  if (!(value > 0)) return 1;
  const size = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((step) => step * size).find((step) => step >= value);
}

const STEPS = {
  '1h': { next: (date) => date.setMinutes(date.getMinutes() + 15), align: (date) => date.setMinutes(Math.floor(date.getMinutes() / 15) * 15, 0, 0), label: formatTime },
  '24h': { next: (date) => date.setHours(date.getHours() + 6), align: (date) => date.setHours(Math.floor(date.getHours() / 6) * 6, 0, 0, 0), label: formatHour },
  '7d': { next: (date) => date.setDate(date.getDate() + 1), align: (date) => date.setHours(0, 0, 0, 0), label: formatWeekday },
  '30d': { next: (date) => date.setDate(date.getDate() + 7), align: (date) => date.setHours(0, 0, 0, 0), label: formatDay }
};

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
