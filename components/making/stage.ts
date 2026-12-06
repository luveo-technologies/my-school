/**
 * The 3D scene of the page where a lesson is made. An open book stands in the middle, and every page of the lesson is an
 * object that goes round it. What the student sees is the real state: waiting pages are faint, the ones that are being
 * written shine and get words from the book, and finished ones are solid.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type ThingKind = 'slide' | 'quiz' | 'simulation' | 'game' | 'code' | 'project';
export type ThingState = 'waiting' | 'writing' | 'ready' | 'failed';
export interface Thing { id: string; kind: ThingKind; state: ThingState }
export interface Stage { set: (things: Thing[]) => void; look: (id: string | null) => void; stop: () => void }

const COLOUR: Record<ThingKind, number> = { slide: 0x6f8cff, quiz: 0xffc83d, simulation: 0x4fc3ff, game: 0xff8a6b, code: 0x76cdff, project: 0x4fd9ae };
const WHITE = 0xf5f7ff, INK = 0x18204f;

export function makeStage(canvas: HTMLCanvasElement, { still, onPick }: { still: boolean; onPick: (id: string) => void }): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(3, 6, 5);
  const blue = new THREE.PointLight(0x5b7bff, 60, 22);
  blue.position.set(-5, 2, 3);
  const warm = new THREE.PointLight(0xff8a5c, 42, 20);
  warm.position.set(5, -1, 3);
  scene.add(sun, blue, warm);

  const mat = (color: number, more: THREE.MeshPhysicalMaterialParameters = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.04, clearcoat: 0.65, clearcoatRoughness: 0.3, ...more });
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); return m; };
  const slab = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, 4, r);

  /* The book in the middle. */
  const book = new THREE.Group();
  for (const side of [-1, 1]) {
    const half = new THREE.Group();
    half.add(part(slab(1.5, 0.1, 1.9, 0.05), mat(0x3454ff), side * 0.76, 0, 0), part(slab(1.38, 0.16, 1.76, 0.06), mat(WHITE, { roughness: 0.7, clearcoat: 0 }), side * 0.73, 0.12, 0));
    for (let i = 0; i < 5; i++) half.add(part(slab(i === 0 ? 0.7 : 1 - (i % 3) * 0.14, 0.012, 0.055, 0.006), mat(i === 0 ? 0xff8a6b : 0xb9c4ee, { clearcoat: 0 }), side * 0.72 - (i === 0 ? 0.14 : 0), 0.21, -0.55 + i * 0.26));
    half.rotation.z = side * 0.16;
    book.add(half);
  }
  book.position.y = -1.35;
  book.rotation.x = 0.32;
  scene.add(book);

  /* Words that fly from the book to the pages being written. */
  const COUNT = 90;
  const bit = new THREE.InstancedMesh(slab(0.15, 0.045, 0.045, 0.02), mat(0xffffff, { emissive: 0x8fa5ff, emissiveIntensity: 0.9 }), COUNT);
  bit.frustumCulled = false;
  const tints = [0xffc83d, 0x93a8ff, 0xff9478, 0x58dcb5, 0xffffff];
  for (let i = 0; i < COUNT; i++) bit.setColorAt(i, new THREE.Color(tints[i % tints.length]));
  scene.add(bit);
  const flight = Array.from({ length: COUNT }, (_, i) => ({ t: i / COUNT, speed: 0.22 + ((i * 37) % 17) / 90, spin: (i % 7) - 3, dx: (((i * 53) % 19) / 19 - 0.5) * 1.5, to: i }));

  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 900 }, (_, i) => (Math.sin(i * 91.7) * 43758.5 % 1) * (i % 3 === 2 ? 14 : 26) - (i % 3 === 2 ? 14 : 0)), 3)), new THREE.PointsMaterial({ color: 0xb9c8ff, size: 0.045, transparent: true, opacity: 0.7 }));
  scene.add(stars);

  function shape(kind: ThingKind): THREE.Group {
    const g = new THREE.Group();
    const c = mat(COLOUR[kind]), w = mat(WHITE), k = mat(INK);
    if (kind === 'slide') {
      g.add(part(slab(1.36, 0.92, 0.12, 0.1), c), part(slab(1.18, 0.74, 0.06, 0.05), w, 0, 0, 0.06), part(slab(0.5, 0.09, 0.03, 0.015), mat(0xff8a6b), -0.26, 0.21, 0.1), part(slab(0.42, 0.055, 0.03, 0.012), mat(0xaebaf0), -0.3, 0.03, 0.1), part(slab(0.42, 0.055, 0.03, 0.012), mat(0xaebaf0), -0.3, -0.1, 0.1), part(new THREE.SphereGeometry(0.17, 24, 16), mat(0x4fd9ae), 0.27, -0.03, 0.15));
    } else if (kind === 'quiz') {
      const arc = part(new THREE.TorusGeometry(0.3, 0.12, 16, 36, Math.PI * 1.35), c, 0, 0.32, 0);
      arc.rotation.z = -Math.PI * 0.36;
      g.add(arc, part(new THREE.CapsuleGeometry(0.12, 0.16, 6, 14), c, 0.02, -0.14, 0), part(new THREE.SphereGeometry(0.15, 24, 16), mat(0xff8a6b), 0.02, -0.56, 0));
    } else if (kind === 'simulation') {
      g.add(part(new THREE.SphereGeometry(0.24, 28, 20), mat(0xffc83d)));
      for (let i = 0; i < 3; i++) {
        const orbit = new THREE.Group();
        orbit.add(part(new THREE.TorusGeometry(0.66, 0.026, 10, 64), c), part(new THREE.SphereGeometry(0.095, 18, 12), i === 1 ? mat(0xff8a6b) : w, 0.66, 0, 0));
        orbit.rotation.set(1.25, (i * Math.PI) / 3, 0);
        orbit.userData.spin = 1 + i * 0.35;
        g.add(orbit);
      }
    } else if (kind === 'game') {
      const pad = part(slab(1.36, 0.74, 0.3, 0.15), c);
      g.add(pad, part(slab(0.34, 0.11, 0.09, 0.03), k, -0.34, 0.05, 0.16), part(slab(0.11, 0.34, 0.09, 0.03), k, -0.34, 0.05, 0.16));
      [[0.3, 0.14, 0xffc83d], [0.46, -0.03, 0x4fd9ae], [0.2, -0.05, WHITE]].forEach(([x, y, color]) => g.add(part(new THREE.SphereGeometry(0.085, 18, 12), mat(color), x, y, 0.17)));
    } else if (kind === 'code') {
      for (const side of [-1, 1]) for (const up of [-1, 1]) { const bar = part(slab(0.5, 0.13, 0.16, 0.05), c, side * 0.46, up * 0.16, 0); bar.rotation.z = -side * up * 0.72; g.add(bar); }
      const slash = part(slab(0.13, 0.8, 0.16, 0.05), w); slash.rotation.z = -0.3; g.add(slash);
    } else {
      const body = [[0, -0.5], [0.22, -0.48], [0.29, -0.2], [0.28, 0.12], [0.18, 0.44], [0, 0.72]].map(([x, y]) => new THREE.Vector2(x, y));
      g.add(part(new THREE.LatheGeometry(new THREE.SplineCurve(body).getPoints(28), 32), w), part(new THREE.SphereGeometry(0.115, 20, 14), mat(0x3454ff), 0, 0.12, 0.225), part(new THREE.ConeGeometry(0.19, 0.3, 28), c, 0, 0.6, 0));
      for (let i = 0; i < 3; i++) { const fin = new THREE.Group(); fin.add(part(slab(0.24, 0.36, 0.06, 0.03), c, 0.34, -0.42, 0)); fin.rotation.y = (i * Math.PI * 2) / 3 + 0.5; g.add(fin); }
      const flame = part(new THREE.ConeGeometry(0.14, 0.44, 18), new THREE.MeshBasicMaterial({ color: 0xffa14a }), 0, -0.74, 0);
      flame.rotation.x = Math.PI; flame.userData.flame = true; g.add(flame);
    }
    return g;
  }

  interface Item { thing: Thing; group: THREE.Group; ring: THREE.Mesh; mats: THREE.MeshPhysicalMaterial[]; pop: number; at: THREE.Vector3 }
  const items: Item[] = [];
  let focus: string | null = null;
  const wheel = { now: 0, to: 0 };
  const free = (o: THREE.Object3D) => o.traverse((x) => { if (x instanceof THREE.Mesh) { x.geometry.dispose(); ([] as THREE.Material[]).concat(x.material).forEach((m) => m.dispose()); } });

  function set(things: Thing[]) {
    for (const item of [...items]) if (!things.some((t) => t.id === item.thing.id && t.kind === item.thing.kind)) { scene.remove(item.group); free(item.group); items.splice(items.indexOf(item), 1); }
    things.forEach((thing, i) => {
      let item = items.find((x) => x.thing.id === thing.id);
      if (!item) {
        const group = new THREE.Group();
        const inner = shape(thing.kind);
        inner.name = 'inner';
        const ring = part(new THREE.TorusGeometry(0.98, 0.024, 10, 72), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0 }));
        group.add(inner, ring);
        group.userData.id = thing.id;
        const mats: THREE.MeshPhysicalMaterial[] = [];
        inner.traverse((x) => { if (x instanceof THREE.Mesh && x.material instanceof THREE.MeshPhysicalMaterial) { x.material.transparent = true; mats.push(x.material); } });
        item = { thing, group, ring, mats, pop: 0, at: new THREE.Vector3() };
        items.push(item);
        scene.add(group);
      }
      if (item.thing.state !== thing.state && thing.state === 'ready') item.pop = 1;
      item.thing = thing;
      item.group.userData.place = i;
    });
    items.sort((a, b) => (a.group.userData.place as number) - (b.group.userData.place as number));
    aim();
    if (still) draw(0);
  }
  /** Turns the ring so that the page in question stands in front. */
  function aim() {
    const at = items.findIndex((x) => (focus ? x.thing.id === focus : x.thing.state === 'writing'));
    if (at >= 0) wheel.to = -(at * Math.PI * 2) / items.length;
  }

  const pointer = new THREE.Vector2();
  const eye = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const place = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
  const hit = () => { ray.setFromCamera(pointer, camera); let o: THREE.Object3D | null = ray.intersectObjects(items.map((i) => i.group), true)[0]?.object ?? null; while (o && !o.userData.id) o = o.parent; return o?.userData.id as string | undefined; };
  const onMove = (e: PointerEvent) => { place(e); canvas.style.cursor = hit() ? 'pointer' : ''; };
  const onDown = (e: PointerEvent) => { place(e); const id = hit(); if (id) onPick(id); };
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  const size = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // A narrow window stands further back, so that the whole ring fits.
    camera.userData.far = Math.max(9.4, 13.5 / Math.max(0.55, camera.aspect));
    camera.updateProjectionMatrix();
    if (still) draw(0);
  };
  const watch = new ResizeObserver(size);
  watch.observe(canvas);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(), e3 = new THREE.Euler();
  let time = 0;
  function draw(dt: number) {
    time += dt;
    // The shorter way round.
    const turn = Math.atan2(Math.sin(wheel.to - wheel.now), Math.cos(wheel.to - wheel.now));
    wheel.now += still ? turn : turn * Math.min(1, dt * 2.2);
    const n = Math.max(1, items.length);
    const wide = Math.min(3.9, 2.4 + n * 0.16);
    items.forEach((item, i) => {
      const { state } = item.thing;
      const a = (i * Math.PI * 2) / n + wheel.now;
      const front = (Math.cos(a) + 1) / 2;
      const lift = state === 'writing' ? 0.24 : 0;
      item.at.set(Math.sin(a) * wide, 0.35 + (1 - front) * 1.05 + Math.sin(time * 1.1 + i) * 0.07 + lift, Math.cos(a) * 2.3);
      if (dt) item.group.position.lerp(item.at, Math.min(1, dt * 4)); else item.group.position.copy(item.at);
      item.pop = Math.max(0, item.pop - dt * 1.4);
      const big = (0.5 + front * 0.42) * (state === 'writing' ? 1.12 : 1) * (1 + Math.sin(item.pop * Math.PI) * 0.42) * (focus === item.thing.id ? 1.12 : 1);
      item.group.scale.setScalar(big);
      const inner = item.group.getObjectByName('inner')!;
      inner.rotation.y = state === 'writing' ? Math.sin(time * 1.5 + i) * 0.55 : Math.sin(time * 0.5 + i) * 0.28 + item.pop * Math.PI * 2;
      inner.rotation.z = Math.sin(time * 0.8 + i * 2) * 0.06;
      inner.children.forEach((c) => { if (c.userData.spin) c.rotation.z += dt * (c.userData.spin as number) * (state === 'writing' ? 2.2 : 0.7); if (c.userData.flame) { c.scale.set(1, state === 'waiting' ? 0.01 : 0.85 + Math.sin(time * 24) * 0.18, 1); } });
      const seen = state === 'waiting' ? 0.32 : 1;
      for (const m of item.mats) { m.opacity += (seen - m.opacity) * (dt ? Math.min(1, dt * 4) : 1); m.emissive.setHex(state === 'failed' ? 0x8a1010 : 0x000000); m.depthWrite = m.opacity > 0.6; }
      const glow = item.ring.material as THREE.MeshBasicMaterial;
      glow.color.setHex(state === 'ready' ? 0x4fd9ae : 0xffd54a);
      glow.opacity = state === 'writing' ? 0.65 + Math.sin(time * 4) * 0.3 : 0;
      item.ring.rotation.set(Math.PI / 2.3, 0, time * 1.4);
    });
    const now = items.filter((i) => i.thing.state === 'writing');
    flight.forEach((f, i) => {
      f.t += dt * f.speed;
      if (f.t > 1) { f.t -= 1; f.to++; }
      const to = now[f.to % Math.max(1, now.length)];
      const t = f.t;
      if (to) v.set(f.dx * (1 - t), -1.1, 0.2).lerp(to.group.position, t * t * (3 - 2 * t)).add(one.set(Math.sin(t * 9 + i) * 0.2 * (1 - t), Math.sin(t * Math.PI) * 0.75, Math.cos(t * 7 + i) * 0.2));
      else v.set(f.dx * 1.4, -1 + t * 1.5, 0.2 + Math.sin(i) * 0.5);
      e3.set(t * f.spin, t * 5 + i, f.spin * 0.3);
      const s = Math.sin(t * Math.PI) * (to ? 1 : 0.45);
      bit.setMatrixAt(i, m4.compose(v, q.setFromEuler(e3), one.setScalar(Math.max(0.001, s))));
    });
    bit.instanceMatrix.needsUpdate = true;
    book.rotation.y = Math.sin(time * 0.4) * 0.12;
    book.position.y = -1.35 + Math.sin(time * 0.9) * 0.05;
    stars.rotation.y = time * 0.01;
    eye.lerp(pointer, Math.min(1, dt * 2));
    const far = (camera.userData.far as number | undefined) ?? 10;
    camera.position.set(eye.x * 0.9, 1.9 + eye.y * 0.45, far);
    camera.lookAt(0, 0.05, 0);
    renderer.render(scene, camera);
  }
  size();
  let last = performance.now();
  if (!still) renderer.setAnimationLoop((now) => { draw(Math.min(0.05, Math.max(0, now - last) / 1000)); last = now; });

  return {
    set,
    look: (id) => { focus = id; aim(); if (still) draw(0); },
    stop: () => {
      renderer.setAnimationLoop(null);
      watch.disconnect();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      free(scene);
      bit.dispose();
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
