import { createLight, drawLight } from './light.js';

// The lines on the left half of the screen, in percent of its size. The right half
// mirrors them.
const LEFT = [
  [[49, 40], [38, 40], [35, 37], [24, 37], [20, 33], [10, 33]],
  [[48, 46], [35, 46], [31, 42], [18, 42]],
  [[47, 54], [34, 54], [29, 58], [15, 58]],
  [[49, 61], [37, 61], [33, 66], [22, 66], [18, 70], [8, 70]],
  [[42, 38], [42, 27], [38, 23], [30, 23]],
  [[42, 62], [42, 74], [37, 79], [29, 79]],
  [[45, 34], [45, 18]],
  [[45, 66], [45, 84]]
];
const LINES = [...LEFT, ...LEFT.map((line) => line.map(([x, y]) => [100 - x, y]))];
const COLORS = ['#67e8f9', '#60a5fa', '#a78bfa'];
const TURN = 2 * Math.PI;
const SCAN = { every: 15, takes: 3, height: 90 };

// Looks random, but is the same on every visit.
const pick = (index, salt) => {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const many = (count, create) => Array.from({ length: count }, (_, index) => create((salt) => pick(index, salt), index));

function pointAlong(corners, share) {
  const parts = corners.slice(1).map((to, index) => ({ from: corners[index], to, length: Math.hypot(to[0] - corners[index][0], to[1] - corners[index][1]) }));
  let rest = share * parts.reduce((sum, { length }) => sum + length, 0);
  for (const { from, to, length } of parts) {
    if (rest <= length) return [0, 1].map((axis) => from[axis] + ((to[axis] - from[axis]) * rest) / length);
    rest -= length;
  }
  return corners.at(-1);
}

// The scene behind the pages before signing in: stars, dust, and light that runs
// along the circuits of a processor.
export function createCircuits() {
  const lights = COLORS.map(createLight);
  const stars = many(72, (at) => ({ x: at(1), y: at(2), size: at(3) > 0.9 ? 2 : 1, light: 0.12 + at(4) * 0.4, pace: 0.4 + at(5) * 0.6, start: at(6) * TURN }));
  const dust = many(70, (at) => ({ x: at(12), y: at(14), size: 1 + at(15) * 1.6, light: 0.15 + at(16) * 0.5, wayX: (at(17) - 0.5) * 90, wayY: (at(18) - 0.5) * 110, pace: 0.09 + at(19) * 0.16, start: at(20) * TURN, color: COLORS[Math.floor(at(21) * 3)] }));
  const pixels = many(60, (at, index) => ({ x: 0.5 + (index % 2 ? 1 : -1) * (0.15 + at(30) * 0.3), y: 0.3 + at(31) * 0.4, size: at(32) > 0.8 ? 3 : 2, light: 0.2 + at(37) * 0.6, way: (at(33) - 0.5) * 60, pace: 0.4 + at(36) * 0.4, start: at(35) * TURN }));
  const pulses = many(LINES.length, (at) => ({ takes: 5.8 + at(3) * 5.8, start: at(4) }));

  return (context, { width, height, seconds }) => {
    const wave = (pace, start) => 0.5 + 0.5 * Math.sin(seconds * pace + start);

    context.fillStyle = '#e2f6ff';
    for (const { x, y, size, light, pace, start } of stars) {
      context.globalAlpha = light * (0.4 + 0.6 * wave(pace, start));
      context.fillRect(x * width, y * height - 6 * wave(pace, start), size, size);
    }
    for (const { x, y, size, light, wayX, wayY, pace, start, color } of dust) {
      context.globalAlpha = light * (0.4 + 0.6 * wave(3 * pace, start));
      context.fillStyle = color;
      context.fillRect(x * width + wayX * Math.sin(seconds * pace + start), y * height + wayY * Math.cos(seconds * pace + start), size, size);
    }
    context.fillStyle = COLORS[0];
    for (const { x, y, size, light, way, pace, start } of pixels) {
      const shown = wave(pace, start);
      context.globalAlpha = light * shown * shown;
      context.fillRect(x * width + way * (1 - shown), y * height, size, size);
    }

    context.lineWidth = 1;
    context.strokeStyle = '#7dd3fc';
    LINES.forEach((line, index) => {
      const corners = line.map(([x, y]) => [(x / 100) * width, (y / 100) * height]);
      const { takes, start } = pulses[index];
      const light = lights[index % lights.length];
      context.globalAlpha = 0.13;
      context.beginPath();
      corners.forEach((corner) => context.lineTo(...corner));
      context.stroke();
      // The light at its end is brightest when the running one arrives there.
      const share = (seconds / takes + start) % 1;
      context.globalAlpha = 0.45 + 0.5 * share ** 3;
      drawLight(context, light, ...corners.at(-1), 13 + 6 * share ** 3);
      context.globalAlpha = 0.95;
      drawLight(context, light, ...pointAlong(corners, share), 8);
    });

    const scan = (seconds % SCAN.every) / SCAN.takes;
    if (scan < 1) {
      const top = scan * (height + SCAN.height) - SCAN.height;
      const band = context.createLinearGradient(0, top, 0, top + SCAN.height);
      band.addColorStop(0, '#7dd3fc00');
      band.addColorStop(0.8, '#7dd3fc30');
      band.addColorStop(1, '#7dd3fc00');
      context.globalAlpha = Math.sin(scan * Math.PI);
      context.fillStyle = band;
      context.fillRect(0, top, width, SCAN.height);
    }
  };
}
