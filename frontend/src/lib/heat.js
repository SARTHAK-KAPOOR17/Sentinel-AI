// The colours of the hall for a risk from 0 to 100, for maps and scales on a page.
const STOPS = [[0, [34, 26, 92]], [45, [88, 38, 150]], [60, [173, 36, 145]], [78, [247, 84, 54]], [88, [255, 176, 56]], [100, [255, 242, 168]]];

export function heatColor(risk) {
  const next = Math.max(1, STOPS.findIndex(([at]) => at >= risk));
  const [[low, from], [high, to]] = [STOPS[next - 1], STOPS[next]];
  const share = (risk - low) / (high - low);
  return `rgb(${from.map((value, i) => Math.round(value + (to[i] - value) * share)).join(' ')})`;
}
