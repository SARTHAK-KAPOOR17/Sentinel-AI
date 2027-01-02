// The server hall: a 3D model of every server, drawn with three.js.
//   a row of lamps  = one reading, with a mark at its warning and at its critical limit
//   its colour      = the points that this reading gives, from cold to hot
//   rack and floor  = the risk of the server, on the scale of a thermal camera
//   the fans on top = how busy the processor is
//   floor lights    = network traffic
// It decides nothing. It draws what the rules have said.
import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, LinearSRGBColorSpace, Matrix4, Mesh, PerspectiveCamera,
  PlaneGeometry, Points, Raycaster, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderer
} from 'three';
import { BACKDROP, CABINET, FLOOR, FLOOR_SHAPE, FRONT, HALO, MOST_RACKS, SIZE, SOLID, SOLID_MANY, SPARK, SPARK_SHAPE, UNITS } from './shaders.js';

const GROUND = '#0c0820';
const PAPER = { w: 640, h: 1530 };
const SPARKS = 64;
// Fast screens do not need more than about 60 pictures a second.
const PAUSE = 13;
const SLOW = 27;
const VERY_SLOW = 90;
const WATCHED = { pictures: 45, most: 1500 };
const LEAST_SHARP = 0.7;

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const mix = (from, to, share) => from + (to - from) * share;

// Without a chosen server they stand in a row. A chosen one steps forward, and the
// others make room on both sides.
function findPlaces(ids, chosen) {
  const middle = (ids.length - 1) / 2;
  if (!ids.includes(chosen)) return ids.map((_, i) => ({ x: (i - middle) * 1.85, z: -Math.abs(i - middle) * 0.22, turn: 0 }));
  const others = ids.filter((id) => id !== chosen);
  const left = Math.ceil(others.length / 2);
  return ids.map((id) => {
    if (id === chosen) return { x: 0, z: 1.5, turn: 0 };
    const at = others.indexOf(id);
    const side = at < left ? -1 : 1;
    const step = side < 0 ? left - 1 - at : at - left;
    return { x: side * (1.95 + step * 1.35), z: -0.9 - step * 1.75, turn: -side * (0.16 + step * 0.05) };
  });
}

// Returns null if the browser cannot draw in 3D. Asking first keeps its console clean.
export function createHall(host, { onPick, isStill = false, hasBackdrop = false } = {}) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { antialias: true, powerPreference: 'low-power' });
  if (!context) return null;
  canvas.className = 'block size-full touch-pan-y';
  host.append(canvas);

  const renderer = new WebGLRenderer({ canvas, context, antialias: true });
  // The colours below are already those of the screen.
  renderer.outputColorSpace = LinearSRGBColorSpace;
  const ground = new Color().setStyle(GROUND, LinearSRGBColorSpace);
  renderer.setClearColor(ground);
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.1, 60);

  const time = { value: 0 };
  const scale = { value: 1000 };
  const sites = { value: Array.from({ length: MOST_RACKS }, () => new Vector4()) };
  const traffic = { value: new Float32Array(MOST_RACKS) };
  const made = [];
  const keep = (thing) => (made.push(thing), thing);
  const look = (vertexShader, fragmentShader, uniforms = {}, options = {}) =>
    new ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uGround: { value: ground }, uTime: time, ...uniforms }, ...options });
  const LIGHT = { transparent: true, blending: AdditiveBlending, depthWrite: false };

  const upper = new Group();
  const mirror = new Group();
  mirror.scale.y = -1;
  scene.add(upper, mirror);

  const shape = {
    cabinet: keep(new BoxGeometry(SIZE.w, SIZE.h, SIZE.d)),
    front: keep(new PlaneGeometry(SIZE.w * 0.9, SIZE.h * 0.94)),
    halo: keep(new PlaneGeometry(6, 6.4))
  };
  const floor = new Mesh(keep(new PlaneGeometry(44, 36, 170, 140).rotateX(-Math.PI / 2)), keep(look(FLOOR_SHAPE, FLOOR, { uSites: sites, uTraffic: traffic }, { transparent: true })));
  floor.position.z = -4;
  floor.renderOrder = 1;

  const dust = keep(new BufferGeometry());
  const amount = MOST_RACKS * SPARKS;
  dust.setAttribute('position', new BufferAttribute(new Float32Array(amount * 3), 3));
  dust.setAttribute('aSeed', new BufferAttribute(Float32Array.from({ length: amount * 4 }, Math.random), 4));
  dust.setAttribute('aSite', new BufferAttribute(Float32Array.from({ length: amount }, (_, i) => Math.floor(i / SPARKS)), 1));
  const sparks = new Points(dust, keep(look(SPARK_SHAPE, SPARK, { uSites: sites, uScale: scale }, LIGHT)));
  sparks.frustumCulled = false;
  sparks.renderOrder = 3;
  scene.add(floor, sparks);

  if (hasBackdrop) {
    const rows = Array.from({ length: 5 }, (_, row) => Array.from({ length: 17 }, (_, i) => [(i - 8) * 1.32, -5.5 - row * 2.6])).flat();
    const walls = [-8.6, 8.6].flatMap((x) => Array.from({ length: 5 }, (_, i) => [x, 3.5 - i * 1.6]));
    const spots = [...rows, ...walls];
    const others = keep(new InstancedMesh(shape.cabinet, keep(look(SOLID_MANY, BACKDROP)), spots.length));
    const place = new Matrix4();
    spots.forEach(([x, z], i) => others.setMatrixAt(i, place.makeTranslation(x, SIZE.h / 2, z)));
    others.frustumCulled = false;
    scene.add(others);
  }

  // --- The racks. The text of each is drawn on paper, and again only when it changes.
  const racks = new Map();
  function write(rack) {
    const { paper, texture, data } = rack;
    const pen = paper.getContext('2d');
    const row = PAPER.h / (UNITS + 1);
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, PAPER.w, PAPER.h);
    pen.fillStyle = '#fff';
    pen.textBaseline = 'middle';
    const line = (left, right, y, sizes) => {
      pen.textAlign = 'right';
      pen.font = `750 ${sizes[1]}px "Archivo Variable", system-ui, sans-serif`;
      pen.fillText(right, PAPER.w - 38, y);
      const room = PAPER.w - 96 - pen.measureText(right).width;
      pen.textAlign = 'left';
      pen.font = `600 ${sizes[0]}px "Archivo Variable", system-ui, sans-serif`;
      let name = left;
      while (pen.measureText(name).width > room && name.length > 2) name = `${name.replace(/…$/, '').slice(0, -1)}…`;
      pen.fillText(name, 38, y);
    };
    line(data.name, data.risk === null ? 'off' : String(data.risk), row * 0.53, [54, 78]);
    data.units.forEach((unit, i) => line(unit.label, unit.text, row * (i + 1.37), [47, 51]));
    texture.needsUpdate = true;
  }

  function createRack(id) {
    const paper = document.createElement('canvas');
    [paper.width, paper.height] = [PAPER.w, PAPER.h];
    const texture = new CanvasTexture(paper);
    texture.anisotropy = 8;
    const own = {
      uText: { value: texture }, uRisk: { value: 0 }, uLit: { value: 0.7 }, uSpin: { value: 0 },
      uShare: { value: new Float32Array(UNITS) }, uLoad: { value: new Float32Array(UNITS) }, uMarks: { value: Array.from({ length: UNITS }, () => new Vector2(-1, -1)) }
    };
    const materials = [look(SOLID, CABINET, own), look(SOLID, FRONT, own), look(SOLID, HALO, own, LIGHT)];
    const build = (parent) => {
      const group = new Group();
      const cabinet = new Mesh(shape.cabinet, materials[0]);
      cabinet.position.y = SIZE.h / 2;
      cabinet.userData.id = id;
      const front = new Mesh(shape.front, materials[1]);
      front.position.set(0, SIZE.h / 2, SIZE.d / 2 + 0.004);
      group.add(cabinet, front);
      parent.add(group);
      return group;
    };
    const halo = new Mesh(shape.halo, materials[2]);
    halo.renderOrder = 2;
    scene.add(halo);
    return { id, paper, texture, own, materials, groups: [build(upper), build(mirror)], halo, data: null, written: '', place: null, goal: null, traffic: 0 };
  }
  function removeRack(rack) {
    upper.remove(rack.groups[0]);
    mirror.remove(rack.groups[1]);
    scene.remove(rack.halo);
    rack.materials.forEach((material) => material.dispose());
    rack.texture.dispose();
  }

  let shown = [];
  let chosen = null;
  let hovered = null;

  // Moves everything a little closer to what it should be, by a share between 0 and 1.
  function settle(rack, share) {
    const { own, data } = rack;
    own.uRisk.value = mix(own.uRisk.value, (data.risk ?? 0) / 100, share);
    data.units.forEach((unit, i) => {
      own.uShare.value[i] = mix(own.uShare.value[i], unit.share, share);
      own.uLoad.value[i] = mix(own.uLoad.value[i], unit.load, share);
      own.uMarks.value[i].set(unit.marks[0] ?? -1, unit.marks[1] ?? -1);
    });
    const isInFocus = data.id === chosen || data.id === hovered;
    own.uLit.value = mix(own.uLit.value, data.risk === null && !isInFocus ? 0 : isInFocus ? 1 : chosen ? 0.05 : 0.7, share);
  }

  // --- The camera. A page says where it stands. Whoever looks can turn and move it from there.
  const view = { pos: new Vector3(0, 2, 9), look: new Vector3(0, 1.3, 0), x: 0, y: 0 };
  const now = { pos: new Vector3(), look: new Vector3(), x: 0, y: 0 };
  const own = { side: 0, up: 0, near: 1 };
  const ownNow = { ...own };
  const pointer = { x: 0, y: 0, atX: 0, atY: 0 };
  let isPlaced = false;
  let size = null;
  const arm = new Vector3();

  function aim(share, worst) {
    now.pos.lerp(view.pos, share);
    now.look.lerp(view.look, share);
    now.x = mix(now.x, view.x, share);
    now.y = mix(now.y, view.y, share);
    for (const key of Object.keys(own)) ownNow[key] = mix(ownNow[key], own[key], share);
    pointer.atX = mix(pointer.atX, pointer.x, share);
    pointer.atY = mix(pointer.atY, pointer.y, share);
    camera.aspect = size.width / size.height;
    // A narrow screen shows the same width from further away.
    arm.subVectors(now.pos, now.look).multiplyScalar(clamp(1.35 / camera.aspect, 1, 2) * ownNow.near);
    const far = arm.length();
    const side = Math.atan2(arm.x, arm.z) + ownNow.side;
    const up = clamp(Math.asin(arm.y / far) + ownNow.up, -0.05, 1.1);
    const shake = isStill ? 0 : Math.max(0, worst - 0.82) * 0.05;
    camera.position.set(
      now.look.x + Math.sin(side) * Math.cos(up) * far + pointer.atX * 0.4 + shake * Math.sin(time.value * 31),
      Math.max(0.25, now.look.y + Math.sin(up) * far - pointer.atY * 0.22 + shake * Math.sin(time.value * 37)),
      now.look.z + Math.cos(side) * Math.cos(up) * far
    );
    camera.lookAt(now.look);
    camera.setViewOffset(size.width, size.height, -now.x * size.width, -now.y * size.height, size.width, size.height);
  }

  function change(passed) {
    const share = isStill ? 1 : 1 - Math.exp(-passed * 3.2);
    if (!isStill) time.value += passed;
    let worst = 0;
    shown.forEach((id, i) => {
      const rack = racks.get(id);
      if (rack.isStale) write(rack);
      rack.isStale = false;
      settle(rack, share);
      const risk = rack.own.uRisk.value;
      worst = Math.max(worst, risk);
      for (const key of ['x', 'z', 'turn']) rack.place[key] = mix(rack.place[key], rack.goal[key], share);
      const { x, z, turn } = rack.place;
      // A server that is about to fail trembles.
      const tremble = isStill ? 0 : Math.max(0, risk - 0.7) * 0.02 * Math.sin(time.value * 47 + i * 9) * Math.sin(time.value * 5.3 + i);
      for (const group of rack.groups) {
        group.position.set(x + tremble, 0, z);
        group.rotation.set(0, turn, tremble * 0.35);
      }
      rack.own.uSpin.value += passed * (rack.data.spin ? 1 + rack.data.spin * 12 : 0);
      rack.halo.position.set(x, SIZE.h * 0.55, z - 0.7);
      rack.halo.quaternion.copy(camera.quaternion);
      sites.value[i].set(x, z, risk, 1);
      traffic.value[i] = rack.data.traffic;
    });
    for (let i = shown.length; i < MOST_RACKS; i += 1) {
      sites.value[i].w = 0;
      traffic.value[i] = 0;
    }
    aim(share, worst);
  }
  function paint(passed) {
    change(passed);
    renderer.render(scene, camera);
  }

  // --- Drawing, but only while someone can see it. A slow computer gets a less sharp
  // picture first, and then one that stands still.
  let sharpness = Math.min(1.6, window.devicePixelRatio);
  let isResting = isStill;
  let isSeen = false;
  let request = 0;
  let last = 0;
  const watch = { pictures: 0, spent: 0, hasStalled: false };
  const watchAgain = () => Object.assign(watch, { pictures: 0, spent: 0, hasStalled: false });
  function fit() {
    renderer.setPixelRatio(sharpness);
    renderer.setSize(size.width, size.height, false);
    scale.value = size.height * sharpness * 2.2;
  }
  function slowDown(isVerySlow) {
    if (sharpness > LEAST_SHARP) {
      sharpness = isVerySlow ? LEAST_SHARP : Math.max(LEAST_SHARP, sharpness * 0.78);
      fit();
    } else {
      isResting = true;
      refresh();
    }
    tell();
  }
  function loop(at) {
    if (isResting) return;
    request = requestAnimationFrame(loop);
    const passed = at - last;
    if (!size || passed < PAUSE) return;
    last = at;
    paint(Math.min(0.1, passed / 1000));
    // A single long pause comes from the browser, for example after another tab was in
    // front. Several of them mean that this computer cannot keep up.
    const isPause = passed > 400 && !watch.hasStalled;
    watch.hasStalled = passed > 400;
    if (isPause) return;
    watch.pictures += 1;
    watch.spent += passed;
    if (watch.pictures < WATCHED.pictures && (watch.spent < WATCHED.most || watch.pictures < 3)) return;
    const average = watch.spent / watch.pictures;
    if (average > SLOW) slowDown(average > VERY_SLOW);
    watchAgain();
  }
  function run() {
    cancelAnimationFrame(request);
    if (!isSeen || isResting || document.hidden) return;
    last = performance.now();
    watchAgain();
    request = requestAnimationFrame(loop);
  }

  // Without motion, each change is drawn once, in its final place. If that takes long and
  // changes come quickly, as in a replay, it skips some, so that the page stays usable.
  let waiting = 0;
  let isFree = 0;
  function drawStill() {
    waiting = 0;
    const begin = performance.now();
    // The first time places the camera, and then the lights turn towards it.
    change(10);
    paint(10);
    // Waits until the picture is finished. Only then it is known how long it took.
    context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4));
    const took = performance.now() - begin;
    isFree = begin + took * 4;
    if (took > VERY_SLOW && sharpness > LEAST_SHARP) {
      sharpness = LEAST_SHARP;
      fit();
      paint(10);
    }
  }
  function refresh() {
    if (!isResting || !size || !shown.length || waiting) return;
    const wait = isFree - performance.now();
    if (wait <= 0) drawStill();
    else waiting = setTimeout(drawStill, wait);
  }
  // For the tests: whether it moves, and if not, why.
  function tell() {
    canvas.dataset.motion = isStill ? 'still' : isResting ? 'too slow' : 'moving';
  }
  tell();

  const resizing = new ResizeObserver(([{ contentRect: { width, height } }]) => {
    if (!width || !height) return;
    size = { width, height };
    fit();
    // A new size empties the picture, so this one cannot wait.
    if (!shown.length) return;
    if (isResting) drawStill();
    else paint(0);
  });
  const watching = new IntersectionObserver(([{ isIntersecting }]) => {
    isSeen = isIntersecting;
    run();
  });
  resizing.observe(host);
  watching.observe(host);
  document.addEventListener('visibilitychange', run);

  // --- Turning the hall with the pointer, and choosing a server by its rack.
  let drag = null;
  const ray = new Raycaster();
  const rackAt = ({ clientX, clientY }) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2), camera);
    return ray.intersectObjects(upper.children).find(({ object }) => object.userData.id)?.object.userData.id ?? null;
  };
  const turn = (side, up = 0) => {
    own.side = clamp(own.side + side, -1.1, 1.1);
    own.up = clamp(own.up + up, -0.15, 0.7);
    refresh();
  };
  const press = (event) => {
    drag = { x: event.clientX, y: event.clientY, far: 0 };
    canvas.setPointerCapture(event.pointerId);
  };
  const move = (event) => {
    if (!drag) {
      hovered = onPick ? rackAt(event) : null;
      canvas.style.cursor = hovered ? 'pointer' : 'grab';
      return;
    }
    const [x, y] = [event.clientX - drag.x, event.clientY - drag.y];
    drag = { x: event.clientX, y: event.clientY, far: drag.far + Math.abs(x) + Math.abs(y) };
    canvas.style.cursor = 'grabbing';
    turn(-x * 0.005, event.pointerType === 'touch' ? 0 : y * 0.003);
  };
  const release = (event) => {
    if (drag && drag.far < 6 && event.type === 'pointerup') {
      const id = rackAt(event);
      if (id) onPick?.(id);
    }
    drag = null;
  };
  const leave = () => { hovered = null; };
  const follow = (event) => {
    if (event.pointerType === 'touch') return;
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };
  canvas.addEventListener('pointerdown', press);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', leave);
  if (!isStill) window.addEventListener('pointermove', follow, { passive: true });

  // The text is drawn before the site's own font has arrived, and then once more.
  let isGone = false;
  document.fonts?.load('600 40px "Archivo Variable"').then(() => {
    if (isGone) return;
    for (const rack of racks.values()) rack.isStale = true;
    refresh();
  });

  return {
    setRacks(list, selectedId = null) {
      const wanted = list.slice(0, MOST_RACKS);
      const ids = wanted.map(({ id }) => id);
      for (const [id, rack] of racks) {
        if (ids.includes(id)) continue;
        removeRack(rack);
        racks.delete(id);
      }
      chosen = ids.includes(selectedId) ? selectedId : null;
      const places = findPlaces(ids, chosen);
      wanted.forEach((data, i) => {
        const isNew = !racks.has(data.id);
        if (isNew) racks.set(data.id, createRack(data.id));
        const rack = racks.get(data.id);
        rack.data = data;
        rack.goal = places[i];
        rack.place ??= { ...places[i] };
        const text = [data.name, data.risk, ...data.units.map((unit) => unit.text)].join('|');
        if (rack.written !== text) {
          rack.written = text;
          rack.isStale = true;
        }
        if (isNew) settle(rack, 1);
      });
      shown = ids;
      refresh();
    },
    // pos and look are places in the hall. x and y move the picture, as a share of its size.
    setView({ pos, look: at, x = 0, y = 0 }) {
      view.pos.fromArray(pos);
      view.look.fromArray(at);
      Object.assign(view, { x, y });
      if (!isPlaced) {
        isPlaced = true;
        now.pos.copy(view.pos);
        now.look.copy(view.look);
        Object.assign(now, { x, y });
      }
      refresh();
    },
    turn,
    zoom(by) {
      own.near = clamp(own.near * by, 0.55, 1.6);
      refresh();
    },
    reset() {
      Object.assign(own, { side: 0, up: 0, near: 1 });
      refresh();
    },
    dispose() {
      isGone = true;
      cancelAnimationFrame(request);
      clearTimeout(waiting);
      resizing.disconnect();
      watching.disconnect();
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('pointermove', follow);
      for (const rack of racks.values()) removeRack(rack);
      made.forEach((thing) => thing.dispose());
      renderer.dispose();
      canvas.remove();
    }
  };
}
