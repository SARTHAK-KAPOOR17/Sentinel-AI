import { createLight, drawLight } from './light.js';

const TURN = 2 * Math.PI;
const SMOOTH = 48;
const steps = (count) => Array.from({ length: count }, (_, index) => index / count);
const circle = (point) => [...steps(SMOOTH), 1].map((share) => point(share * TURN));

// The lines of a globe: circles through both poles, and circles around it.
const LINES = [
  ...steps(12).map((share) => circle((angle) => [Math.sin(angle) * Math.cos(share * Math.PI), Math.cos(angle), Math.sin(angle) * Math.sin(share * Math.PI)])),
  ...steps(9).slice(1).map((share) => {
    const [radius, y] = [Math.sin(share * Math.PI), Math.cos(share * Math.PI)];
    return circle((angle) => [radius * Math.cos(angle), y, radius * Math.sin(angle)]);
  })
];
const RINGS = [
  { size: 1.42, lean: 0.25, pace: 0.5, color: null },
  { size: 1.62, lean: 1.15, pace: -0.36, color: '#a78bfa' },
  { size: 1.8, lean: -0.75, pace: 0.24, color: null }
];
const RING = circle((angle) => [Math.cos(angle), 0, Math.sin(angle)]);
// Spread evenly over a ball, by the golden angle.
const DUST = steps(130).map((share, index) => {
  const [y, angle, size] = [2 * share - 1, index * 2.399963, 1.76 + ((index * 17) % 35) / 100];
  const radius = Math.sqrt(1 - y * y);
  return [size * radius * Math.cos(angle), size * y, size * radius * Math.sin(angle)];
});

const turnAround = ([x, y, z], angle) => [x * Math.cos(angle) + z * Math.sin(angle), y, z * Math.cos(angle) - x * Math.sin(angle)];
const leanOver = ([x, y, z], angle) => [x, y * Math.cos(angle) - z * Math.sin(angle), y * Math.sin(angle) + z * Math.cos(angle)];

// A glowing globe with rings around it.
export function createCore({ color, pace }) {
  const [light, white] = [createLight(color), createLight('#ffffff')];

  return (context, { width, height, seconds }) => {
    const radius = Math.min(width, height) * 0.27 * (1 + 0.025 * Math.sin(seconds * 2.4));
    const [centerX, centerY] = [width / 2, height / 2];
    // Where a point appears on the screen, and how near it is.
    const project = (point) => {
      const [x, y, z] = leanOver(point, 0.38);
      const scale = (5 * radius) / (5 - z);
      return [centerX + x * scale, centerY + y * scale, z];
    };
    // Draws only the parts of lines that lie on one side.
    const drawSide = (lines, isFront) => {
      context.beginPath();
      for (const line of lines) {
        line.forEach(([x, y, z], index) => {
          const isShown = z >= 0 === isFront;
          if (isShown && index) context.lineTo(x, y);
          else context.moveTo(x, y);
        });
      }
      context.stroke();
    };

    context.globalAlpha = 0.5;
    drawLight(context, light, centerX, centerY, radius * 2.1);

    const dust = DUST.map((point) => project(turnAround(point, seconds * 0.075)));
    const rings = RINGS.map(({ size, lean, pace: ringPace, color: ringColor }) => {
      const place = (point) => project(turnAround(leanOver(point.map((value) => value * size), lean), seconds * ringPace * pace * 1.6));
      const angle = seconds * ringPace * 3;
      return { line: RING.map(place), runner: place([Math.cos(angle), 0, Math.sin(angle)]), color: ringColor ?? color };
    });
    const globe = LINES.map((line) => line.map((point) => project(turnAround(point, seconds * pace))));
    const drawAround = (isFront) => {
      context.fillStyle = '#e0faff';
      for (const [x, y, z] of dust) {
        if (z >= 0 !== isFront) continue;
        context.globalAlpha = 0.25 + 0.2 * (z + 2);
        context.fillRect(x, y, 1.4, 1.4);
      }
      context.lineWidth = 1.6;
      for (const { line, runner, color: ringColor } of rings) {
        context.globalAlpha = isFront ? 0.75 : 0.3;
        context.strokeStyle = ringColor;
        drawSide([line], isFront);
        if (runner[2] >= 0 !== isFront) continue;
        context.globalAlpha = 1;
        drawLight(context, white, runner[0], runner[1], 7);
      }
    };

    drawAround(false);
    const body = context.createRadialGradient(centerX - radius * 0.35, centerY - radius * 0.4, radius * 0.05, centerX, centerY, radius);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.18, color);
    body.addColorStop(0.75, `${color}99`);
    body.addColorStop(1, `${color}4d`);
    context.globalAlpha = 0.85;
    context.fillStyle = '#04101f';
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, TURN);
    context.fill();
    context.fillStyle = body;
    context.fill();
    context.lineWidth = 1;
    context.strokeStyle = '#e0faff';
    context.globalAlpha = 0.14;
    drawSide(globe, false);
    context.globalAlpha = 0.5;
    drawSide(globe, true);
    drawAround(true);
  };
}
