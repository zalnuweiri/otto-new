/*
 * The live-map engine shared by every scene on the page: renderer, lights, city materials,
 * vehicles, people, traffic and projected labels. Scenes load when they come near the screen
 * and only run while they are on it.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const C = {
  bg: 0x0a1528, ground: 0x0d1b33, block: 0x12233f, pave: 0x1b3153, road: 0x1d3458, mark: 0x6f8fc4,
  wall: 0x1f375c, roof: 0x2b4872, edge: 0x6d95d8,
  blue: 0x4d8eff, sky: 0x9cc1ff, teal: 0x00e5b0, amber: 0xf0b429, red: 0xe63329, white: 0xe8edf8,
};

/* Seeded so the city is the same city on every visit */
export const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* ---------- static set dressing, collected then merged into a few draw calls ---------- */
const CELL = 0.9, CELLS = 16;
function facadeTextures() {
  const S = 512, u = S / CELLS, r = rng(11);
  const mk = (fill) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = fill; x.fillRect(0, 0, S, S); return [c, x]; };
  const [base, b] = mk('#ffffff');
  const [lit, l] = mk('#000000');
  for (let i = 0; i < CELLS; i++) for (let j = 0; j < CELLS; j++) {
    if (i === 0 && j === 0) continue; // kept plain: roofs sample this cell
    const x = i * u + u * 0.2, y = j * u + u * 0.24, w = u * 0.6, h = u * 0.5;
    b.fillStyle = '#6d82a8'; b.fillRect(x, y, w, h);
    const k = r();
    if (k > 0.78) { l.fillStyle = k > 0.95 ? '#c79a4a' : k > 0.88 ? '#6f9fe8' : '#2f4f86'; l.fillRect(x, y, w, h); }
  }
  return [base, lit].map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  });
}

export class Kit {
  constructor(scene) {
    this.scene = scene;
    this.solid = []; this.facade = []; this.lines = []; this.flat = [];
  }
  tint(geo, color) {
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return geo;
  }
  /* y is the underside */
  box(x, y, z, w, h, d, color, { edges = false, ry = 0 } = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    this.solid.push(this.tint(g, color));
    if (edges) this.edges(g);
    return this;
  }
  cyl(x, y, z, r0, r1, h, color, seg = 10) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.translate(x, y + h / 2, z);
    this.solid.push(this.tint(g, color)); return this;
  }
  tree(x, z, s = 1) {
    this.cyl(x, 0, z, 0.09 * s, 0.07 * s, 0.5 * s, 0x24406f, 6);
    const g = new THREE.IcosahedronGeometry(0.62 * s, 1); g.scale(1, 1.15, 1); g.translate(x, 1.05 * s, z);
    this.solid.push(this.tint(g.index ? g : indexed(g), 0x1c5a63)); return this;
  }
  edges(g) {
    const e = new THREE.EdgesGeometry(g, 30).attributes.position.array;
    for (let i = 0; i < e.length; i++) this.lines.push(e[i]);
  }
  building(x, z, w, d, h, r) {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv, nrm = g.attributes.normal;
    const ou = 1 + Math.floor(r() * 14), ov = 1 + Math.floor(r() * 14);
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(nrm.getY(i)) > 0.5) uv.setXY(i, 0.01, 0.99);
      else {
        const span = Math.abs(nrm.getX(i)) > 0.5 ? d : w;
        const cu = Math.max(1, Math.round(span / CELL)), cv = Math.max(1, Math.round(h / CELL));
        uv.setXY(i, (ou + uv.getX(i) * cu) / CELLS, (ov + uv.getY(i) * cv) / CELLS);
      }
    }
    g.translate(x, h / 2 + 0.12, z);
    const tone = new THREE.Color(C.wall).lerp(new THREE.Color(C.roof), r() * 0.8);
    this.facade.push(this.tint(g, tone)); this.edges(g);
    // roof plant and parapet
    this.box(x, h + 0.12, z, w * 0.94, 0.08, d * 0.94, 0x2c5190);
    if (w > 2.2 && d > 2.2) {
      this.box(x + (r() - 0.5) * w * 0.4, h + 0.2, z + (r() - 0.5) * d * 0.4, w * 0.26, 0.45, d * 0.24, 0x34609f);
      if (r() > 0.5) this.box(x + (r() - 0.5) * w * 0.5, h + 0.2, z + (r() - 0.5) * d * 0.5, 0.5, 0.28, 0.5, 0x3b69ab);
    }
    return this;
  }
  /* painted markings and coloured ground, drawn just above the surface */
  paint(x, z, w, d, color, y = 0.03) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); g.translate(x, y, z);
    this.flat.push(this.tint(g, color)); return this;
  }
  dash(x0, x1, z, { axis = 'x', len = 1.1, gap = 1.3, w = 0.09, color = C.mark } = {}) {
    for (let s = x0; s < x1; s += len + gap) {
      const m = s + len / 2;
      axis === 'x' ? this.paint(m, z, len, w, color, 0.045) : this.paint(z, m, w, len, color, 0.045);
    }
    return this;
  }
  /* a pole-mounted camera with its field of view */
  camera(x, z, tx, tz, { h = 4.2, spread = 0.36, color = C.teal } = {}) {
    this.cyl(x, 0, z, 0.08, 0.06, h, 0x6d8fca, 6);
    const a = Math.atan2(tz - z, tx - x), L = Math.hypot(tx - x, tz - z);
    this.box(x + Math.cos(a) * 0.25, h - 0.12, z + Math.sin(a) * 0.25, 0.7, 0.26, 0.28, C.white, { ry: -a });
    const at = (t) => [x + Math.cos(a + t) * L, 0.2, z + Math.sin(a + t) * L];
    const top = [x + Math.cos(a) * 0.5, h, z + Math.sin(a) * 0.5], n = 10, pos = [];
    const ring = Array.from({ length: n + 1 }, (_, i) => at(-spread + (2 * spread * i) / n));
    for (let i = 0; i < n; i++) pos.push(...top, ...ring[i], ...ring[i + 1]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.055, side: THREE.DoubleSide, depthWrite: false }));
    m.userData.hud = true; this.scene.add(m);
    const ln = [...top, ...ring[0], ...top, ...ring[n]]; for (let i = 0; i < n; i++) ln.push(...ring[i], ...ring[i + 1]);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(ln, 3));
    const cone = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false })); cone.userData.hud = true; this.scene.add(cone);
    return this;
  }
  /* a translucent marked zone with an outline */
  zone(x, z, w, d, color, opacity = 0.16) {
    const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    m.userData.hud = true; m.position.set(x, 0.21, z); this.scene.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    m.add(e); return m;
  }
  commit() {
    const add = (list, mat, cast, recv) => {
      if (!list.length) return;
      const m = new THREE.Mesh(mergeGeometries(list.map((g) => { if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; })), mat);
      m.castShadow = cast; m.receiveShadow = recv; this.scene.add(m);
    };
    add(this.solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 }), true, true);
    if (this.facade.length) {
      const [map, emissiveMap] = facadeTextures();
      add(this.facade, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, map, emissiveMap, emissive: 0xffffff, emissiveIntensity: 0.9 }), true, true);
    }
    add(this.flat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), false, true);
    if (this.lines.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.lines, 3));
      this.scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: C.edge, transparent: true, opacity: 0.3 })));
    }
  }
}
function indexed(g) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); return g; }

/* ---------- vehicles: instanced bodies, glass, lamps and a tracked outline ---------- */
const SIZE = { car: [2.2, 1.0, 1.0], van: [2.7, 1.45, 1.1], truck: [5.2, 1.95, 1.25], lift: [1.3, 1.15, 0.8] };
export const lengthOf = (k) => SIZE[k][0];
export class Fleet {
  constructor(scene, vehicles, { outline = C.sky } = {}) {
    this.v = vehicles; const n = vehicles.length;
    const part = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; };
    const paint = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 });
    this.body = part(new RoundedBoxGeometry(1, 1, 1, 2, 0.14), paint);
    this.cab = part(new RoundedBoxGeometry(1, 1, 1, 2, 0.18), new THREE.MeshStandardMaterial({ color: 0x0b1a35, roughness: 0.2 }));
    this.top = part(new RoundedBoxGeometry(1, 1, 1, 2, 0.2), paint);
    this.front = part(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xfff3cf }));
    this.rear = part(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xff5146 }));
    vehicles.forEach((v, i) => { const c = new THREE.Color(v.color); this.body.setColorAt(i, c); this.top.setColorAt(i, c); });
    this.buf = new Float32Array(n * 72); this.col = new Float32Array(n * 72);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.buf, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.wire = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75 }));
    this.wire.frustumCulled = false; this.wire.userData.hud = true; scene.add(this.wire);
    this.outline = new THREE.Color(outline);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(); this.up = new THREE.Vector3(0, 1, 0);
  }
  put(mesh, i, v, dx, y, sx, sy, sz) {
    const c = Math.cos(v.h), s = Math.sin(v.h);
    this.p.set(v.x + dx * c, y, v.z + dx * s); this.q.setFromAxisAngle(this.up, -v.h); this.s.set(sx, sy, sz);
    mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
  }
  update() {
    this.v.forEach((v, i) => {
      const [L, H, W] = SIZE[v.kind], k = v.hidden ? 0 : 1, y0 = 0.16;
      if (v.kind === 'car') {
        this.put(this.body, i, v, 0, y0 + 0.24, L * k, 0.5 * k, W * k);
        this.put(this.cab, i, v, -0.12, y0 + 0.6, L * 0.54 * k, 0.42 * k, W * 0.86 * k);
        this.put(this.top, i, v, -0.16, y0 + 0.79, L * 0.36 * k, 0.09 * k, W * 0.8 * k);
      } else if (v.kind === 'truck') {
        this.put(this.body, i, v, -0.55, y0 + 0.92, (L - 1.3) * k, 1.6 * k, W * k);
        this.put(this.cab, i, v, L / 2 - 0.55, y0 + 0.62, 1.05 * k, 1.1 * k, W * 0.92 * k);
      } else if (v.kind === 'lift') {
        this.put(this.body, i, v, -0.15, y0 + 0.24, 0.95 * k, 0.5 * k, W * k);
        this.put(this.cab, i, v, 0.4, y0 + 0.6, 0.1 * k, 1.2 * k, W * 0.7 * k);
      } else {
        this.put(this.body, i, v, 0, y0 + 0.5, L * k, 1.05 * k, W * k);
        this.put(this.cab, i, v, L * 0.33, y0 + 0.68, L * 0.3 * k, 0.5 * k, W * 1.02 * k);
      }
      if (v.kind !== 'car') this.put(this.top, i, v, 0, 0, 0, 0, 0);
      const e = v.kind === 'lift' ? 0 : k;
      this.put(this.front, i, v, L / 2, y0 + 0.25, 0.05 * e, 0.12 * e, W * 0.8 * e);
      this.put(this.rear, i, v, -L / 2, y0 + 0.28, 0.05 * e, 0.12 * e, W * 0.8 * e);
      this.box(i, v, L + 0.35, H + 0.2, W + 0.35);
    });
    for (const m of [this.body, this.top, this.cab, this.front, this.rear]) m.instanceMatrix.needsUpdate = true;
    this.wire.geometry.attributes.position.needsUpdate = true; this.wire.geometry.attributes.color.needsUpdate = true;
  }
  box(i, v, L, H, W) {
    const o = i * 72;
    if (v.hidden || v.outline === false) { this.buf.fill(0, o, o + 72); return; }
    const c = Math.cos(v.h), s = Math.sin(v.h), P = [];
    for (const y of [0.08, H]) for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const dx = (a * L) / 2, dz = (b * W) / 2; P.push([v.x + dx * c - dz * s, y, v.z + dx * s + dz * c]);
    }
    const E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    const col = v.outline ? new THREE.Color(v.outline) : this.outline;
    E.forEach((p, j) => { this.buf.set(P[p], o + j * 3); col.toArray(this.col, o + j * 3); });
  }
  recolor(i, c) { for (const m of [this.body, this.top]) { m.setColorAt(i, new THREE.Color(c)); m.instanceColor.needsUpdate = true; } }
}

/* ---------- people: plain figures, never faces ---------- */
export class Crowd {
  constructor(scene, people, color = C.teal) {
    this.v = people; const n = people.length;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.12 });
    this.a = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.19, 0.5, 3, 10), mat, n);
    this.b = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 12, 10), mat, n);
    for (const m of [this.a, this.b]) { m.castShadow = true; m.frustumCulled = false; scene.add(m); people.forEach((p, i) => m.setColorAt(i, new THREE.Color(p.color ?? color))); }
    this.m = new THREE.Matrix4();
  }
  update() {
    this.v.forEach((p, i) => { this.a.setMatrixAt(i, this.m.makeTranslation(p.x, 0.62, p.z)); this.b.setMatrixAt(i, this.m.makeTranslation(p.x, 1.25, p.z)); });
    this.a.instanceMatrix.needsUpdate = this.b.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- traffic: cars keep their distance and obey stop lines ---------- */
export class Lane {
  constructor({ a, b, speed = 6, stops = [], cars }) {
    this.a = a; this.d = [b[0] - a[0], b[1] - a[1]]; this.L = Math.hypot(...this.d); this.d = this.d.map((n) => n / this.L);
    this.h = Math.atan2(this.d[1], this.d[0]); this.speed = speed; this.stops = stops;
    this.cars = cars; cars.forEach((c, i) => { c.s ??= ((i + 0.5) * this.L) / cars.length; c.v = speed; c.len = lengthOf(c.kind); });
  }
  step(dt) {
    const { L } = this, cs = this.cars;
    for (const c of cs) {
      const front = c.s + c.len / 2; let room = 1e3;
      for (const o of cs) { if (o === c) continue; const g = (((o.s - c.s) % L) + L) % L - (o.len + c.len) / 2; room = Math.min(room, g - 1.0); }
      for (const st of this.stops) {
        const d = st.s - front;
        if (st.dwell) {
          if (c.done || d < -0.6) continue;
          if (d < 0.35 && c.v < 0.3) { c.wait = (c.wait ?? st.dwell()) - dt; if (c.wait <= 0) { c.done = true; c.wait = undefined; } }
          room = Math.min(room, d);
        } else if (d > -0.4 && !st.open() && !(d < (c.v * c.v) / 22 - 0.2)) room = Math.min(room, d);
      }
      c.v = Math.max(0, Math.min(c.v + 5 * dt, this.speed, Math.sqrt(Math.max(0, 2 * 7 * room))));
      c.s += c.v * dt;
      if (c.s > L) { c.s -= L; c.done = false; }
      c.x = this.a[0] + this.d[0] * c.s; c.z = this.a[1] + this.d[1] * c.s; c.h = this.h;
    }
  }
}

/* walk or drive round a closed or back-and-forth path */
export function follow(path, { speed = 1, at = 0, loop = true } = {}) {
  const P = loop ? [...path, path[0]] : [...path, ...path.slice(0, -1).reverse()];
  const seg = []; let L = 0;
  for (let i = 0; i < P.length - 1; i++) { const l = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); seg.push([L, l]); L += l; }
  let s = at * L, h = null;
  return (o, dt) => {
    s = (s + speed * dt) % L;
    const i = Math.max(0, seg.findLastIndex(([st]) => st <= s)), t = seg[i][1] ? (s - seg[i][0]) / seg[i][1] : 0;
    o.x = P[i][0] + (P[i + 1][0] - P[i][0]) * t; o.z = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
    const to = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]);
    if (h === null) h = to; const d = Math.atan2(Math.sin(to - h), Math.cos(to - h)); h += d * Math.min(1, dt * 6); o.h = h;
  };
}

/* the pulsing alert pin */
export function alertPin(scene, x, z, color = C.red) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.userData.hud = true; scene.add(g);
  const mat = (o) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false });
  const rings = [0, 0.5].map((phase) => { const r = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64), mat(0.8)); r.rotation.x = -Math.PI / 2; r.position.y = 0.24; r.userData.phase = phase; g.add(r); return r; });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.7, 48), mat(0.28)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.23; g.add(disc);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.2, 8), new THREE.MeshBasicMaterial({ color })); stem.position.y = 1.7; g.add(stem);
  const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color })); head.position.y = 3.5; g.add(head);
  g.userData.tick = (t) => {
    for (const r of rings) { const k = (t / 2.4 + r.userData.phase) % 1; r.scale.setScalar(1.4 + k * 3.2); r.material.opacity = 0.85 * (1 - k); }
    head.rotation.y = t * 1.2;
  };
  g.userData.tick(0.6);
  return g;
}

/* ---------- mounting ---------- */
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export function mount(figure, build, { warm = 14, still = false, dpr } = {}) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch { return null; }
  renderer.setPixelRatio(dpr ?? Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(C.bg);
  scene.add(new THREE.HemisphereLight(0xc3d3ee, 0x16233c, 1.35));
  const sun = new THREE.DirectionalLight(0xe6edfb, 2.7); sun.position.set(-26, 44, 18); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);
  const kit = new Kit(scene);
  const world = build({ scene, kit, still });
  kit.commit();
  const { eye, look, fov = 28, aspect: base = 1.5, fog = [70, 130], shadow = 40, sway = 1 } = world.view;
  Object.assign(sun.shadow.camera, { left: -shadow, right: shadow, top: shadow, bottom: -shadow, near: 1, far: 140 });
  sun.target.position.set(look[0], 0, look[2]); sun.position.x += look[0]; sun.position.z += look[2];
  scene.fog = new THREE.Fog(C.bg, ...fog);
  const cam = new THREE.PerspectiveCamera(fov, base, 1, 260);
  const target = new THREE.Vector3(...look), home = new THREE.Vector3(...eye).sub(target), sph = new THREE.Spherical().setFromVector3(home);
  const tilt = { x: 0, y: 0, tx: 0, ty: 0 };
  figure.querySelector('.scene-canvas').append(canvas);

  const tags = [...figure.querySelectorAll('[data-anchor]')].map((el) => ({ el, get: world.anchors?.[el.dataset.anchor] })).filter((t) => t.get);
  const v = new THREE.Vector3(); let W = 0, H = 0;
  function aim() {
    const s = sph.clone(); s.theta -= tilt.x * 0.1 * sway; s.phi = Math.min(1.45, Math.max(0.2, s.phi - tilt.y * 0.05 * sway));
    cam.position.setFromSpherical(s).add(target); cam.lookAt(target); cam.updateMatrixWorld();
  }
  function label() {
    for (const { el, get } of tags) {
      const p = get(); v.set(...p).project(cam);
      const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H, w = el.offsetWidth / 2;
      const off = v.z > 1 || x < 4 || x > W - 4 || y < 30 || y > H - 4;
      el.style.visibility = off ? 'hidden' : 'visible';
      const cx = Math.min(W - w - 10, Math.max(w + 10, x));
      el.style.transform = `translate(${cx.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, calc(-100% - 12px))`;
      el.style.setProperty('--stem', `${(x - cx).toFixed(1)}px`);
    }
  }
  function size() {
    W = figure.clientWidth; H = figure.clientHeight; if (!W || !H) return;
    renderer.setSize(W, H, false); cam.aspect = W / H;
    // narrower than designed for: widen the lens so the subject stays in frame
    const k = Math.tan((fov * Math.PI) / 360) * Math.max(1, Math.min(1.55, base / cam.aspect));
    cam.fov = (Math.atan(k) * 360) / Math.PI; cam.updateProjectionMatrix(); draw();
  }
  function draw() { aim(); renderer.render(scene, cam); label(); }
  let t = 0, raf = 0, last = 0, onScreen = false;
  for (let i = 0; i < warm * 30; i++) { t += 1 / 30; world.update(1 / 30, t); }
  world.sync?.();
  function frame(now) {
    raf = 0; const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now; t += dt;
    tilt.x += (tilt.tx - tilt.x) * Math.min(1, dt * 3.5); tilt.y += (tilt.ty - tilt.y) * Math.min(1, dt * 3.5);
    world.update(dt, t); world.sync?.(); draw();
    if (onScreen) raf = requestAnimationFrame(frame);
  }
  const run = () => { if (!raf && onScreen && !reduced() && !still && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
  new ResizeObserver(size).observe(figure);
  if (!still) {
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) run(); }, { rootMargin: '80px' }).observe(figure);
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else run(); });
    if (matchMedia('(hover: hover)').matches && !reduced()) {
      figure.addEventListener('pointermove', (e) => { const r = figure.getBoundingClientRect(); tilt.tx = ((e.clientX - r.left) / r.width) * 2 - 1; tilt.ty = ((e.clientY - r.top) / r.height) * 2 - 1; });
      figure.addEventListener('pointerleave', () => { tilt.tx = tilt.ty = 0; });
    }
  }
  size();
  figure.classList.add('is-live');
  return {
    world, cam, scene, renderer, draw,
    /* under reduced motion a state change jumps to its settled frame */
    settle(sec = 8) { if (!reduced()) return; for (let i = 0; i < sec * 30; i++) { t += 1 / 30; world.update(1 / 30, t); } world.sync?.(); draw(); },
  };
}
export { THREE };
