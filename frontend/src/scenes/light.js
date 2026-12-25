// A soft point of light, drawn once and then copied. Working out the blur again for
// each point and picture would take much longer.
export function createLight(color) {
  const sprite = document.createElement('canvas');
  sprite.width = 64;
  sprite.height = 64;
  const context = sprite.getContext('2d');
  const light = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  light.addColorStop(0, color);
  light.addColorStop(0.2, `${color}cc`);
  light.addColorStop(0.5, `${color}40`);
  light.addColorStop(1, `${color}00`);
  context.fillStyle = light;
  context.fillRect(0, 0, 64, 64);
  return sprite;
}
export const drawLight = (context, light, x, y, radius) => context.drawImage(light, x - radius, y - radius, 2 * radius, 2 * radius);
