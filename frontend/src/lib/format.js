const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const count = (number, noun) => `${number} ${noun}${number === 1 ? '' : 's'}`;

const round = (value, decimals = 0) => Number(value.toFixed(decimals));

// A number and its unit stay on one line.
const SPACE = '\u00a0';
const UNITS = {
  percent: (value) => `${round(value)}%`,
  degrees: (value) => `${round(value)}${SPACE}°C`,
  milliseconds: (value) => `${round(value, value < 10 ? 1 : 0)}${SPACE}ms`,
  speed: (value) => (value < 1000 ? `${round(value)}${SPACE}KB/s` : `${round(value / 1000, 1)}${SPACE}MB/s`)
};

// A machine that does not report something gets a dash, not a made-up zero.
export const formatValue = (value, unit) => (Number.isFinite(value) ? UNITS[unit](value) : '–');

export function formatDuration(milliseconds) {
  if (milliseconds < MINUTE) return 'less than a minute';
  if (milliseconds < 1.5 * HOUR) return count(Math.round(milliseconds / MINUTE), 'minute');
  if (milliseconds < 2 * DAY) return count(Math.round(milliseconds / HOUR), 'hour');
  return count(Math.round(milliseconds / DAY), 'day');
}

// The pages are in English, so dates are too, in the way of the reader's own region
// if English is spoken there.
const language = globalThis.navigator?.languages?.find((code) => code.startsWith('en')) ?? 'en-GB';
const formatter = (options) => {
  const format = new Intl.DateTimeFormat(language, options);
  return (time) => format.format(new Date(time));
};
export const formatTime = formatter({ hour: 'numeric', minute: '2-digit' });
export const formatHour = formatter({ hour: 'numeric' });
export const formatWeekday = formatter({ weekday: 'short' });
export const formatDay = formatter({ day: 'numeric', month: 'short' });
export const formatDate = formatter({ day: 'numeric', month: 'long', year: 'numeric' });
export const formatMoment = formatter({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

const startOfDay = (time) => new Date(time).setHours(0, 0, 0, 0);

// The time alone, or with the date if that was not today.
export const formatRecent = (time, now) => (startOfDay(time) === startOfDay(now) ? formatTime(time) : formatMoment(time));
