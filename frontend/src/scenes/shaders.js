// How the surfaces of the server hall are coloured. Written for the graphics card.
export const MOST_RACKS = 8;
export const UNITS = 8;
export const SIZE = { w: 1.2, h: 2.75, d: 1 };
const number = (value) => value.toFixed(4);

const SHARED = /* glsl */ `
  uniform vec3 uGround;
  uniform float uTime;

  // The scale of a thermal camera: violet, magenta, orange, amber, almost white.
  vec3 thermal(float t) {
    vec3 c = mix(vec3(0.10, 0.08, 0.32), vec3(0.26, 0.16, 0.66), smoothstep(0.00, 0.24, t));
    c = mix(c, vec3(0.68, 0.14, 0.57), smoothstep(0.24, 0.44, t));
    c = mix(c, vec3(0.97, 0.33, 0.21), smoothstep(0.44, 0.63, t));
    c = mix(c, vec3(1.00, 0.69, 0.22), smoothstep(0.63, 0.82, t));
    return mix(c, vec3(1.00, 0.95, 0.66), smoothstep(0.82, 1.00, t));
  }
  // A warning begins at 0.60 and turns the violet to red. From 0.85 on it burns.
  float heatOf(float risk) {
    if (risk < 0.60) return mix(0.10, 0.36, pow(risk / 0.60, 1.6));
    if (risk < 0.85) return mix(0.52, 0.76, (risk - 0.60) / 0.25);
    return mix(0.78, 0.95, (risk - 0.85) / 0.15);
  }
  float alarmOf(float risk) { return smoothstep(0.45, 0.95, risk); }

  vec3 inAir(vec3 color, vec3 world) {
    // What is below the floor is its mirror image, and fades with the depth.
    if (world.y < -0.001) color *= 0.72 * smoothstep(-2.4, 0.0, world.y);
    return mix(color, uGround, smoothstep(9.0, 24.0, distance(cameraPosition, world)));
  }
  float noise(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 23751.37); }
`;

const placed = (matrix) => /* glsl */ `
  varying vec2 vUv; varying vec3 vNormal2; varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vUv = uv;
    vLocal = position;
    vNormal2 = normalize(mat3(${matrix}) * normal);
    vec4 world = ${matrix} * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;
export const SOLID = placed('modelMatrix');
export const SOLID_MANY = placed('modelMatrix * instanceMatrix');

// The front of a rack: its name and risk on top, and one unit for each reading.
export const FRONT = /* glsl */ `
  ${SHARED}
  uniform sampler2D uText;
  uniform float uShare[${UNITS}]; uniform float uLoad[${UNITS}]; uniform vec2 uMarks[${UNITS}];
  uniform float uRisk; uniform float uLit;
  varying vec2 vUv; varying vec3 vWorld;
  const float LAMPS = 40.0;

  float inside(float from, float to, float soft, float at) { return smoothstep(from - soft, from + soft, at) * smoothstep(to + soft, to - soft, at); }

  void main() {
    float y = (1.0 - vUv.y) * ${number(UNITS + 1)};
    int row = int(floor(y)) - 1;
    float at = fract(y);
    float share = 0.0; float load = 0.0; vec2 marks = vec2(-1.0);
    for (int i = 0; i < ${UNITS}; i++) if (i == row) { share = uShare[i]; load = uLoad[i]; marks = uMarks[i]; }

    // A plate of metal: lit from above, with a dark gap to the next one.
    vec3 color = mix(vec3(0.080, 0.062, 0.172), vec3(0.050, 0.038, 0.120), at) + vec3(0.13, 0.11, 0.24) * smoothstep(0.075, 0.03, at);
    float plate = inside(0.018, 0.972, 0.016, at) * inside(0.007, 0.993, 0.006, vUv.x);

    if (row < 0) {
      color = mix(color, thermal(heatOf(uRisk)), 0.34 + 0.34 * alarmOf(uRisk));
    } else {
      float hot = smoothstep(0.42, 0.92, load);
      vec3 tone = mix(vec3(0.37, 0.41, 0.83), thermal(0.48 + 0.40 * load), smoothstep(0.34, 0.62, load));
      color += tone * hot * (0.17 + 0.05 * sin(uTime * 4.6 + float(row) * 1.7));
      float x = (vUv.x - 0.06) / 0.88;
      float lamp = floor(x * LAMPS);
      float part = fract(x * LAMPS);
      float isLamp = step(0.0, x) * step(x, 1.0) * inside(0.15, 0.92, 0.06, part) * inside(0.655, 0.825, 0.016, at);
      float isOn = step((lamp + 0.5) / LAMPS, max(share, 0.0));
      // The last lamp flickers, like the one that the value is just reaching.
      float last = isOn * step(share * LAMPS - 1.5, lamp);
      float flicker = 1.0 - 0.55 * last * step(0.5, noise(vec2(float(row), floor(uTime * 6.0))));
      color = mix(color, vec3(0.135, 0.115, 0.26), isLamp * (1.0 - isOn) * 0.9);
      color = mix(color, tone * (1.0 + 0.28 * hot), isLamp * isOn * flicker);
      color += tone * exp(-pow((at - 0.74) * 5.4, 2.0)) * smoothstep(share + 0.03, share - 0.03, x) * step(0.001, share) * (0.10 + 0.36 * hot);
      // Where a warning and where a critical state begins.
      float tall = inside(0.60, 0.88, 0.012, at);
      color = mix(color, vec3(1.0, 0.65, 0.24), tall * inside(marks.x - 0.003, marks.x + 0.003, 0.002, x) * step(0.0, marks.x));
      color = mix(color, vec3(1.0, 0.37, 0.30), tall * inside(marks.y - 0.003, marks.y + 0.003, 0.002, x) * step(0.0, marks.y));
    }
    color *= plate;
    color = mix(color, vec3(0.98, 0.96, 1.0), texture2D(uText, vUv).r * (0.62 + 0.38 * uLit));
    gl_FragColor = vec4(inAir(color * (0.58 + 0.42 * uLit), vWorld), 1.0);
  }`;

// The cabinet. Heat shows through the slots in its sides, its edges, and the fans on top.
export const CABINET = /* glsl */ `
  ${SHARED}
  uniform float uRisk; uniform float uLit; uniform float uSpin;
  varying vec3 vNormal2; varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vec3 half3 = vec3(${number(SIZE.w / 2)}, ${number(SIZE.h / 2)}, ${number(SIZE.d / 2)});
    vec3 heat = thermal(heatOf(uRisk));
    float power = 0.20 + 1.05 * alarmOf(uRisk);
    vec3 color = mix(vec3(0.058, 0.044, 0.130), vec3(0.205, 0.172, 0.365), max(0.0, dot(vNormal2, normalize(vec3(-0.5, 0.8, 0.6)))));

    float isSide = step(0.49, abs(vLocal.x) / (2.0 * half3.x)) * step(abs(vLocal.z), half3.z * 0.86);
    float slot = smoothstep(0.34, 0.47, abs(fract(vLocal.y * 8.5) - 0.5));
    color += heat * isSide * slot * power * (0.55 + 0.4 * smoothstep(-half3.y, half3.y, vLocal.y));

    if (vLocal.y > half3.y - 0.001) {
      vec2 p = vec2(abs(vLocal.x) - 0.28, vLocal.z + 0.02);
      float radius = length(p);
      float blade = smoothstep(0.0, 0.25, sin(atan(p.y, p.x) * 5.0 + sign(vLocal.x) * uSpin));
      float disc = smoothstep(0.235, 0.225, radius);
      color = mix(color + heat * power * 0.22, mix(vec3(0.03, 0.02, 0.07), heat * (0.5 + power), blade), disc);
      color += heat * smoothstep(0.018, 0.0, abs(radius - 0.245)) * (0.5 + power);
    }
    vec3 a = abs(vLocal) / half3;
    float edge = max(max(min(a.x, a.y), min(a.y, a.z)), min(a.x, a.z));
    color += heat * smoothstep(0.962, 1.0, edge) * (0.5 + power) * (0.6 + 0.6 * uLit);
    gl_FragColor = vec4(inAir(color, vWorld), 1.0);
  }`;

// The floor trembles around a server in trouble, like water around a stone.
export const FLOOR_SHAPE = /* glsl */ `
  ${SHARED}
  uniform vec4 uSites[${MOST_RACKS}];
  varying vec3 vWorld; varying vec3 vGlow; varying float vLift;
  void main() {
    vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
    float lift = 0.0;
    vec3 glow = vec3(0.0);
    for (int i = 0; i < ${MOST_RACKS}; i++) {
      vec4 site = uSites[i];
      if (site.w < 0.5) continue;
      float far = distance(world.xz, site.xy);
      float force = alarmOf(site.z);
      float ring = sin(far * 4.0 - uTime * (2.0 + 3.0 * force));
      lift += ring * exp(-far * 0.25) * (0.006 + 0.13 * force) * smoothstep(0.5, 1.8, far);
      glow += thermal(heatOf(site.z)) * (exp(-far * far * 0.55) * (0.5 + 0.9 * force) + exp(-far * 0.42) * force * (0.30 + 0.36 * max(0.0, ring)));
    }
    world.y += lift;
    vWorld = world; vGlow = glow; vLift = lift;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`;
export const FLOOR = /* glsl */ `
  ${SHARED}
  uniform vec4 uSites[${MOST_RACKS}]; uniform float uTraffic[${MOST_RACKS}];
  varying vec3 vWorld; varying vec3 vGlow; varying float vLift;
  void main() {
    vec2 cell = vWorld.xz / 0.6;
    vec2 wide = fwidth(cell);
    vec2 lines = smoothstep(wide * 1.6, wide * 0.4, abs(fract(cell - 0.5) - 0.5));
    // Far away the lines would become noise, so they fade before that.
    float line = max(lines.x, lines.y) * clamp(0.32 / max(wide.x, wide.y), 0.0, 1.0);
    vec3 color = uGround * 1.25 + vGlow * 0.5 + line * (vec3(0.18, 0.13, 0.40) + vGlow * 1.1) + max(0.0, vLift) * vGlow * 5.0;
    // Readings on their way from each server: the more traffic, the more and the faster.
    for (int i = 0; i < ${MOST_RACKS}; i++) {
      float traffic = uTraffic[i];
      float ahead = vWorld.z - uSites[i].y - 0.55;
      if (traffic <= 0.0 || ahead < 0.0 || ahead > 5.0) continue;
      float pulse = smoothstep(0.90, 0.99, fract(ahead * (0.25 + 0.5 * traffic) - uTime * (0.25 + 0.5 * traffic)));
      color += vec3(0.50, 0.58, 1.0) * pulse * smoothstep(0.028, 0.008, abs(vWorld.x - uSites[i].x)) * (1.0 - ahead / 5.0) * 1.3;
    }
    gl_FragColor = vec4(inAir(color, vec3(vWorld.x, max(0.0, vWorld.y), vWorld.z)), 0.80);
  }`;

export const HALO = /* glsl */ `
  ${SHARED}
  uniform float uRisk;
  varying vec2 vUv;
  void main() {
    float near = max(0.0, 1.0 - length(vUv * 2.0 - 1.0));
    gl_FragColor = vec4(thermal(heatOf(uRisk)) * near * near * (0.10 + 0.74 * alarmOf(uRisk)), 1.0);
  }`;

export const SPARK_SHAPE = /* glsl */ `
  uniform vec4 uSites[${MOST_RACKS}]; uniform float uTime; uniform float uScale;
  attribute vec4 aSeed; attribute float aSite;
  varying float vAge; varying float vShine;
  void main() {
    vec4 site = uSites[int(aSite + 0.5)];
    vAge = fract(aSeed.w + uTime * (0.11 + 0.16 * aSeed.x));
    vec3 at = vec3(site.x + (aSeed.x - 0.5) * 1.1, ${number(SIZE.h)} + vAge * (1.3 + 2.4 * aSeed.y), site.y + (aSeed.z - 0.5) * 0.9);
    at.x += sin(vAge * 7.0 + aSeed.y * 40.0) * 0.16 * vAge;
    vShine = site.w * smoothstep(0.50, 0.90, site.z) * smoothstep(0.0, 0.08, vAge) * (1.0 - vAge);
    vec4 seen = viewMatrix * vec4(at, 1.0);
    gl_PointSize = uScale * (0.018 + 0.03 * aSeed.y) / -seen.z;
    gl_Position = projectionMatrix * seen;
  }`;
export const SPARK = /* glsl */ `
  ${SHARED}
  varying float vAge; varying float vShine;
  void main() {
    gl_FragColor = vec4(thermal(0.95 - vAge * 0.5) * vShine * smoothstep(1.0, 0.1, length(gl_PointCoord * 2.0 - 1.0)), 1.0);
  }`;

// Rows of other racks in the dark, with small lights.
export const BACKDROP = /* glsl */ `
  ${SHARED}
  varying vec3 vNormal2; varying vec3 vWorld; varying vec3 vLocal;
  void main() {
    vec3 color = mix(vec3(0.045, 0.034, 0.105), vec3(0.11, 0.09, 0.22), max(0.0, dot(vNormal2, normalize(vec3(-0.5, 0.8, 0.6)))));
    vec2 grid = vec2(vLocal.x + vLocal.z, vLocal.y) * 14.0;
    float chance = noise(floor(grid) + floor(vWorld.xz));
    float light = step(0.9, chance) * smoothstep(0.3, 0.12, length(fract(grid) - 0.5)) * step(abs(vNormal2.y), 0.5);
    color += light * vec3(0.38, 0.36, 0.95) * (0.55 + 0.45 * sin(uTime * (1.0 + chance * 4.0) + chance * 60.0));
    gl_FragColor = vec4(inAir(color, vWorld), 1.0);
  }`;
