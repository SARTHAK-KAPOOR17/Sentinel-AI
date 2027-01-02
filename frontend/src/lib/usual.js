// Needs some hours before it says what is usual.
const ENOUGH = 6;

// Where a reading of this server lies most of the time: four of five hourly averages of
// the last week were in between. A server that is always busy is not unusual.
export function usualRange(points, key) {
  const values = points.map((point) => point[key]).filter(Number.isFinite).sort((a, b) => a - b);
  if (values.length < ENOUGH) return null;
  const at = (share) => values[Math.round(share * (values.length - 1))];
  return { low: at(0.1), high: at(0.9) };
}
// A little above the usual is still usual.
export const isUnusual = (reading, usual) => Boolean(usual) && (reading > usual.high + 10 || reading < usual.low - 10);
