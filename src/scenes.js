/*
 * Four illustrative scenes, all synthetic: the city map (hero), a land border crossing (MetaCiti),
 * a facility (Globeye) and a highway corridor where the visitor is the operator.
 */
import { THREE, C, rng, Fleet, Crowd, Lane, follow, alertPin } from './engine.js';

const pick = (r, list) => list[Math.floor(r() * list.length)];
const PAINT = [C.blue, C.amber, C.sky, C.blue, C.teal, C.white];

/* ---------- 1. The city ---------- */
export function city({ scene, kit }) {
  const r = rng(7), R = 80;
  const NS = [-52, -26, 0, 26, 52], EW = [-44, -22, 0, 22, 44], half = 2.9;
  kit.paint(0, 0, 260, 260, C.road, 0);
  // blocks between the roads
  const lot = { x: 13, z: -11 }, park = { x: -13, z: 11 };
  const ex = [-78, ...NS, 78], ez = [-66, ...EW, 66];
  for (let i = 0; i < ex.length - 1; i++) for (let j = 0; j < ez.length - 1; j++) {
    const x0 = ex[i] + half, x1 = ex[i + 1] - half, z0 = ez[j] + half, z1 = ez[j + 1] - half;
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    kit.box(cx, 0, cz, w, 0.12, d, C.pave); kit.box(cx, 0.02, cz, w - 1.8, 0.12, d - 1.8, C.block);
    const near = (p) => Math.hypot(cx - p.x, cz - p.z) < 4;
    if (near(park)) {
      kit.paint(cx, cz, w - 2.4, d - 2.4, 0x153a40, 0.16);
      kit.paint(cx, cz, w - 2.4, 0.9, C.pave, 0.17); kit.paint(cx, cz, 0.9, d - 2.4, C.pave, 0.17);
      for (let k = 0; k < 34; k++) { const tx = cx + (r() - 0.5) * (w - 4), tz = cz + (r() - 0.5) * (d - 4); if (Math.abs(tx - cx) > 1.1 && Math.abs(tz - cz) > 1.1) kit.tree(tx, tz, 0.8 + r() * 0.6); }
      continue;
    }
    if (near(lot)) {
      kit.paint(cx, cz, w - 2.2, d - 2.2, 0x182b48, 0.16);
      for (let k = 0; k < 11; k++) for (const s of [-1, 1]) kit.paint(cx - 7.6 + k * 1.52, cz + s * 5, 0.07, 2.8, C.mark, 0.17);
      kit.building(cx - 5.5, cz - 0.1, 5, 3.4, 3.1, r);
      continue;
    }
    const nx = 2 + Math.floor(r() * 2), nz = 2, far = Math.hypot(cx, cz);
    const iw = (w - 3) / nx, id = (d - 3) / nz;
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      if (r() < 0.08) { kit.tree(x0 + 1.5 + iw * (a + 0.5), z0 + 1.5 + id * (b + 0.5), 1.4); continue; }
      const bw = iw * (0.66 + r() * 0.24), bd = id * (0.66 + r() * 0.24);
      // lower toward the viewer so the streets stay readable
      const h = (2.2 + r() * (cz > 4 ? 2.6 : 7)) * (far > 40 ? 1.25 : 1);
      const bx = x0 + 1.5 + iw * (a + 0.5), bz = z0 + 1.5 + id * (b + 0.5);
      kit.building(bx, bz, bw, bd, h, r);
      if (r() > 0.6 && h > 5) kit.building(bx, bz, bw * 0.6, bd * 0.6, h + 1.6 + r() * 2.4, r);
    }
    for (let k = x0 + 2; k < x1 - 1; k += 3.2) { kit.tree(k, z0 + 0.45, 0.5); kit.tree(k, z1 - 0.45, 0.5); }
  }
  // lane lines, stop lines, zebra crossings
  const gaps = (at, list) => list.some((n) => Math.abs(n - at) < half + 1.4);
  for (const z of EW) for (let x = -R; x < R; x += 2.4) if (!gaps(x, NS)) kit.paint(x, z, 1.1, 0.1, C.mark, 0.045);
  for (const x of NS) for (let z = -R; z < R; z += 2.4) if (!gaps(z, EW)) kit.paint(x, z, 0.1, 1.1, C.mark, 0.045);
  for (const x of NS) for (const z of EW) for (const s of [-1, 1]) for (let k = -2.2; k <= 2.3; k += 0.74) {
    kit.paint(x + s * (half + 0.55), z + k, 0.95, 0.34, 0x8ea9d6, 0.05); kit.paint(x + k, z + s * (half + 0.55), 0.34, 0.95, 0x8ea9d6, 0.05);
  }
  kit.camera(3.4, 3.4, -8, -2, { h: 4.6 }); kit.camera(22.4, -3.4, 13, -13, { h: 4.6, color: C.red });
  kit.camera(-22.6, -3.5, -32, 5, { h: 4.6 }); kit.camera(22.6, 18.6, 30, 28, { h: 4.6 });

  // signals: one phase for east-west, one for north-south, with clearance between
  let clock = 0; const CYCLE = 19;
  const ew = () => clock % CYCLE < 7.4, ns = () => { const c = clock % CYCLE; return c > 9.8 && c < 16.6; };
  const V = [], lanes = [];
  const lane = (a, b, crossings, open, n) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const cars = Array.from({ length: n }, () => { const k = r(); const v = { kind: k > 0.9 ? 'truck' : k > 0.76 ? 'van' : 'car', color: pick(r, PAINT) }; V.push(v); return v; });
    cars.forEach((c, i) => { c.s = ((i + 0.2 + r() * 0.4) * len) / n; });
    lanes.push(new Lane({ a, b, speed: 6.4, cars, stops: crossings.map((s) => ({ s: s - half - 1.5, open })) }));
  };
  for (const z of EW) { lane([-R, z + 1.35], [R, z + 1.35], NS.map((x) => x + R), ew, z === 0 ? 9 : 5); lane([R, z - 1.35], [-R, z - 1.35], NS.map((x) => R - x), ew, z === 0 ? 9 : 5); }
  for (const x of NS) { lane([x - 1.35, -R], [x - 1.35, R], EW.map((z) => z + R), ns, x === 0 ? 7 : 4); lane([x + 1.35, R], [x + 1.35, -R], EW.map((z) => R - z), ns, x === 0 ? 7 : 4); }
  for (const [k, s] of [[1, -1], [2, -1], [5, -1], [8, -1], [0, 1], [3, 1], [6, 1], [7, 1]]) V.push({ kind: 'car', color: pick(r, PAINT), x: lot.x - 6.84 + k * 1.52, z: lot.z + s * 5, h: Math.PI / 2, outline: false });
  const fleet = new Fleet(scene, V);
  const walk = [
    [[-10, 3.4], [-3.4, 3.4], [-3.4, 12]], [[-3.6, 18], [-3.6, 4], [-16, 4]], [[-19, 11], [-7, 11]], [[-13, 5], [-13, 18]], [[-22, -3.5], [-5, -3.5]],
    [[3.5, 18], [3.5, 4]], [[4, 3.6], [22, 3.6]], [[-6, 11], [-20, 11]], [[3.6, -4], [3.6, -18]], [[22, -3.4], [5, -3.4]], [[-13, 17], [-13, 5]], [[-18, 3.7], [-6, 3.7]],
  ];
  const people = walk.map((p, i) => ({ go: follow(p, { speed: 0.9 + r() * 0.5, at: i / walk.length, loop: false }) }));
  people.push({ x: lot.x + 4.4, z: lot.z - 0.6, color: 0xff6b62 });
  const crowd = new Crowd(scene, people);
  kit.zone(lot.x + 4, lot.z, 7.4, 5, C.red, 0.13);
  const pin = alertPin(scene, lot.x + 4.4, lot.z - 0.6);
  return {
    view: { eye: [-25, 44, 46], look: [2.5, 0, -3.5], fov: 27, aspect: 1.45, fog: [72, 128], shadow: 46 },
    update(dt, t) { clock += dt; lanes.forEach((l) => l.step(dt)); people.forEach((p) => p.go?.(p, dt)); pin.userData.tick(t); },
    sync() { fleet.update(); crowd.update(); },
    anchors: { alert: () => [lot.x + 4.4, 4, lot.z - 0.6], people: () => [park.x, 2.2, park.z], flow: () => [-8.5, 1.7, 0] },
    vehicles: V, people,
  };
}

/* ---------- 2. The land crossing ---------- */
export function crossing({ scene, kit }) {
  const r = rng(23), GAP = 3.1, N = 6, zOf = (i) => (i - (N - 1) / 2) * GAP, BOOTH = 12;
  kit.box(0, -0.2, 0, 260, 0.2, 200, C.ground);
  kit.paint(0, 0, 220, N * GAP + 1.6, C.road, 0.02);
  for (let i = 0; i <= N; i++) { const z = zOf(i) - GAP / 2; i === 0 || i === N ? kit.paint(0, z, 220, 0.12, 0x8ea9d6, 0.04) : kit.dash(-90, 4, z).dash(26, 90, z); }
  // opposing carriageway and verge
  kit.paint(0, -17.5, 220, 7.4, C.road, 0.02); kit.dash(-90, 90, -17.5); kit.box(0, 0, -12, 220, 0.5, 0.25, 0x4a6fae);
  // booths, islands, canopy
  for (let i = 0; i <= N; i++) {
    const z = zOf(i) - GAP / 2;
    kit.box(BOOTH, 0, z, 9, 0.28, 0.72, 0x33507e); kit.box(BOOTH + 0.5, 0.28, z, 2.1, 1.75, 0.68, 0x2c4a78, { edges: true }); kit.box(BOOTH + 0.5, 1.1, z, 2.14, 0.55, 0.72, 0x9cc1ff);
    kit.cyl(BOOTH - 2.8, 0.28, z, 0.11, 0.11, 4.6, 0x7ea3e0, 8); kit.cyl(BOOTH + 3.6, 0.28, z, 0.11, 0.11, 4.6, 0x7ea3e0, 8);
  }
  kit.box(BOOTH + 0.4, 4.88, 0, 8.4, 0.42, N * GAP + 2.4, 0x2f4e7e, { edges: true });
  kit.box(BOOTH - 3.86, 4.7, 0, 0.12, 0.8, N * GAP + 2.4, 0x3f64a0);
  // port building, inspection yard, trees
  kit.building(28, 17.5, 16, 7, 4.2, r); kit.building(41, 18.5, 6, 6, 6.4, r); kit.building(12, 17.5, 9, 6, 2.8, r);
  kit.building(24, -27, 18, 6, 3.6, r); kit.building(4, -28, 10, 6, 5, r); kit.building(-18, -28, 13, 6, 2.8, r);
  for (let k = 0; k < 70; k++) { const x = -70 + r() * 130, z = (r() > 0.45 ? 14 + r() * 26 : -24 - r() * 24); if (z > 0 ? x < 5 : x < -28 || x > 38) kit.tree(x, z, 0.8 + r() * 0.8); }
  // gantry with a camera over every lane
  const gx = -6; kit.cyl(gx, 0, zOf(0) - 2.2, 0.13, 0.13, 5.4, 0x7ea3e0, 8); kit.cyl(gx, 0, zOf(N - 1) + 2.2, 0.13, 0.13, 5.4, 0x7ea3e0, 8); kit.box(gx, 5.2, 0, 0.3, 0.3, N * GAP + 1.8, 0x7ea3e0);
  for (let i = 0; i < N; i++) kit.box(gx - 0.35, 4.85, zOf(i), 0.6, 0.28, 0.3, C.white);

  const V = [], lanes = [], strips = [];
  const RATE = [4.4, 3.1, 2.0, 3.4, 1.8, 2.2], COUNT = [6, 8, 6, 11, 6, 7];
  for (let i = 0; i < N; i++) {
    const cars = Array.from({ length: COUNT[i] }, () => { const v = { kind: i < 2 ? (r() > 0.25 ? 'truck' : 'van') : r() > 0.85 ? 'van' : 'car', color: pick(r, PAINT) }; V.push(v); return v; });
    // arrive already queued behind the booth
    let s = 70 + BOOTH - 6; cars.forEach((c) => { const L = { car: 2.2, van: 2.7, truck: 5.2 }[c.kind]; s -= L / 2; c.s = s; s -= L / 2 + 1.1; });
    lanes.push(new Lane({ a: [-70, zOf(i)], b: [70, zOf(i)], speed: 9, cars, stops: [{ s: 70 + BOOTH - 0.4, dwell: () => RATE[i] * (0.8 + r() * 0.5) }] }));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, GAP - 0.5).rotateX(-Math.PI / 2).translate(-0.5, 0, 0), new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.3, depthWrite: false }));
    m.position.set(BOOTH - 0.2, 0.06, zOf(i)); m.scale.x = 1; scene.add(m); strips.push({ m, len: 1, n: 0 });
  }
  for (const [z, d] of [[-15.7, -1], [-19.3, -1]]) { const cars = Array.from({ length: 5 }, () => { const v = { kind: r() > 0.7 ? 'truck' : 'car', color: pick(r, PAINT), outline: false }; V.push(v); return v; }); lanes.push(new Lane({ a: [-70 * d, z], b: [70 * d, z], speed: 9, cars })); }
  const fleet = new Fleet(scene, V);
  const cool = new THREE.Color(C.blue), warm = new THREE.Color(C.amber), hot = new THREE.Color(C.red);
  return {
    view: { eye: [-26, 23, 35], look: [1.5, 0, 0.5], fov: 27, aspect: 1.5, fog: [62, 116], shadow: 40, sway: 0.8 },
    update(dt) {
      lanes.forEach((l) => l.step(dt));
      strips.forEach((s, i) => {
        // the unbroken line of vehicles back from the booth, whether stopped or shuffling forward
        const q = []; let tail = BOOTH;
        for (const c of [...lanes[i].cars].filter((c) => !c.done && c.x < BOOTH && c.x > -60).sort((a, b) => b.x - a.x)) { if (tail - (c.x + c.len / 2) > (q.length ? 5 : 9)) break; q.push(c); tail = c.x - c.len / 2; }
        s.n = q.length; const L = q.length ? BOOTH - Math.min(...q.map((c) => c.x - c.len / 2)) + 0.4 : 0.5;
        s.len += (L - s.len) * Math.min(1, dt * 1.6); s.m.scale.x = s.len;
        const k = Math.min(1, s.len / 30); s.m.material.color.copy(k < 0.5 ? cool.clone().lerp(warm, k * 2) : warm.clone().lerp(hot, (k - 0.5) * 2));
      });
    },
    sync() { fleet.update(); },
    queues: () => strips.map((s) => s.n),
    anchors: { q2: () => [1, 2.3, zOf(1)], q4: () => [-10, 1.5, zOf(3)] },
  };
}

/* ---------- 3. The facility ---------- */
export function facility({ scene, kit }) {
  const r = rng(41);
  kit.box(0, -0.2, 0, 240, 0.2, 200, C.ground);
  kit.paint(0, 21, 220, 5.6, C.road, 0.02); kit.dash(-90, 90, 21);            // public road
  kit.box(2, 0, 0, 46, 0.14, 28, 0x182b48);                                    // slab
  kit.paint(-27, 1, 14, 34, C.road, 0.02); kit.paint(-27, 18.2, 7, 5, C.road, 0.021); // yard and gate
  const wall = (x0, z0, x1, z1, h = 1.7) => { const w = Math.abs(x1 - x0) || 0.28, d = Math.abs(z1 - z0) || 0.28; kit.box((x0 + x1) / 2, 0.1, (z0 + z1) / 2, w + (w > 0.3 ? 0.28 : 0), h, d, 0x3a5a8c, { edges: true }); };
  // shell, open at the dock doors and the entrance
  wall(-21, -14, 25, -14); wall(25, -14, 25, 14); wall(-21, 14, 6, 14); wall(11, 14, 25, 14);
  for (const [a, b] of [[-14, -11], [-7, -4], [0, 3], [7, 14]]) wall(-21, a, -21, b);
  wall(6, -14, 6, -5); wall(6, -1, 6, 1.5); wall(6, 5.5, 6, 14); wall(6, 0, 14, 0); wall(18, 0, 25, 0); wall(16, -14, 16, -4);
  // racking
  for (let i = 0; i < 4; i++) { const x = -13 + i * 4.6; for (const z of [-9]) { for (const y of [0.1, 1.1, 2.1]) { kit.box(x, y, z, 1.3, 0.08, 7.4, C.blue); for (let k = 0; k < 6; k++) if (r() > 0.16) kit.box(x, y + 0.08, z - 3.05 + k * 1.22, 1.0, 0.5 + r() * 0.25, 0.95, pick(r, [0x4a72b4, 0x3e639f, 0x5a86cf, 0x8a7440])); } for (const s of [-1, 1]) for (const e of [-3.7, 3.7]) kit.box(x + s * 0.62, 0.1, z + e, 0.08, 2.9, 0.08, C.sky); } }
  // machines, conveyor, desks
  for (let i = 0; i < 3; i++) { kit.box(10.5, 0.1, -11.4 + i * 3.4, 2.8, 1.15, 1.7, 0x4a76bd, { edges: true }); kit.box(10.5, 1.25, -11.4 + i * 3.4, 1.1, 0.5, 0.9, 0x6f9fe8); }
  kit.box(-6, 0.1, 9.6, 17, 0.55, 1.2, 0x44699f, { edges: true });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { kit.box(12 + i * 3.4, 0.1, 5 + j * 4.4, 2.1, 0.62, 1, 0x4a72b4); kit.box(12 + i * 3.4, 0.72, 5 + j * 4.4 - 0.25, 0.8, 0.45, 0.08, C.sky); }
  // context: neighbours and trees
  kit.building(39, -8, 12, 13, 5, r); kit.building(39, 8.5, 10, 9, 3.4, r); kit.building(-6, -26, 20, 9, 4.2, r); kit.building(20, -26, 16, 9, 6, r); kit.building(-45, -8, 12, 18, 4.6, r);
  for (let k = 0; k < 26; k++) kit.tree(-40 + k * 3.4, 16.9 + r() * 0.5, 0.75 + r() * 0.3 * (Math.abs(-40 + k * 3.4 + 27) < 5 ? 0 : 1));
  kit.box(-30.8, 0, 15.5, 1.5, 1.9, 1.5, 0x2f4e7e, { edges: true });
  const arm = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.16, 0.16).translate(3.2, 0, 0), new THREE.MeshBasicMaterial({ color: C.amber })); arm.position.set(-30, 1.15, 15.6); scene.add(arm);
  kit.camera(-20.4, 13.4, -27, 15, { h: 3.6, spread: 0.45 }); kit.camera(5.4, -13.4, -4, -4, { h: 3.6 }); kit.camera(24.4, -13.4, 19, -6, { h: 3.4, color: C.red, spread: 0.45 });
  kit.zone(-14, 4.4, 12, 6.6, C.teal, 0.14); kit.zone(20.6, -8.6, 7.6, 8, C.red, 0.15); kit.zone(15.6, 7, 17, 12, C.blue, 0.1);

  const V = [
    { kind: 'lift', color: C.amber, go: follow([[-18, 1], [-8, 1], [-8, 6.6], [-18, 6.6]], { speed: 2.4 }) },
    { kind: 'lift', color: C.amber, go: follow([[-15.4, -3], [3, -3], [3, 7], [-1, 7], [-1, -1], [-15.4, -1]], { speed: 2.6, at: 0.4 }) },
    { kind: 'truck', color: C.white, x: -24.4, z: -9, h: Math.PI, outline: false }, { kind: 'truck', color: C.sky, x: -24.4, z: -2, h: Math.PI, outline: false },
    { kind: 'car', color: C.blue }, { kind: 'car', color: C.white }, { kind: 'van', color: C.teal }, { kind: 'car', color: C.amber },
  ];
  const visitor = V[4]; let gt = 0;
  const road = [new Lane({ a: [-70, 22.4], b: [70, 22.4], speed: 7, cars: [V[5], V[6]] }), new Lane({ a: [70, 19.6], b: [-70, 19.6], speed: 7, cars: [V[7]] })];
  const paths = [
    [[-17, 2.4], [-10, 5]], [[-11, 7], [-17, 6]], [[-13, 11.6], [2, 11.6]], [[1, 8], [-12, 8]], [[8, 8], [8, 3], [23, 3], [23, 12.4], [8, 12.4]], [[13.6, 7.2], [21, 7.2]], [[8.6, 12], [8.6, 18]],
    [[8, -12], [8, -2], [13.6, -2], [13.6, -12]], [[-10.8, -13], [-10.8, -4]], [[23, 8], [10, 8]], [[13.4, -8], [8, -8]],
  ];
  const people = paths.map((p, i) => ({ go: follow(p, { speed: 0.8 + r() * 0.4, at: r(), loop: i === 4 }) }));
  people.push({ x: 20.4, z: -8.4, color: 0xff6b62 });
  const crates = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 0.8), new THREE.MeshStandardMaterial({ color: pick(r, [0x8a7440, 0x6f9fe8, 0x5a86cf]) })); m.castShadow = true; m.position.set(0, 0.95, 9.6); m.userData.o = i / 6; scene.add(m); return m; });
  const fleet = new Fleet(scene, V), crowd = new Crowd(scene, people), pin = alertPin(scene, 20.4, -8.4);
  return {
    view: { eye: [-20, 41, 45], look: [-3.6, 0, 2.2], fov: 30, aspect: 1.5, fog: [74, 122], shadow: 38, sway: 0.8 },
    update(dt, t) {
      V.forEach((v) => v.go?.(v, dt)); people.forEach((p) => p.go?.(p, dt)); road.forEach((l) => l.step(dt)); pin.userData.tick(t);
      crates.forEach((m) => { m.position.x = 2 - (((m.userData.o + t * 0.035) % 1) * 16); });
      // a car asks for access at the gate: it waits, the arm lifts, it drives in and parks
      gt = (gt + dt) % 16; const k = gt, e = (a, b) => { const u = Math.min(1, Math.max(0, (k - a) / (b - a))); return u * u * (3 - 2 * u); };
      visitor.x = -27; visitor.h = -Math.PI / 2; visitor.hidden = k > 14.6;
      visitor.z = 26 - 7.6 * e(0, 2.6) - 11 * e(5.4, 8.6);
      arm.rotation.z = 1.25 * e(4, 5.2) - 1.25 * e(8.8, 10);
    },
    sync() { fleet.update(); crowd.update(); },
    anchors: { gate: () => [-27, 1.8, 15.6], occupancy: () => [15.6, 2, 5], alert: () => [20.4, 4, -8.4], dock: () => [-14, 2.2, 4] },
  };
}

/* ---------- 4. The corridor: the visitor is the operator ---------- */
export function corridor({ scene, kit }) {
  const r = rng(5), X0 = -62, X1 = 62, SPAN = X1 - X0;
  const Z = { 1: 1.9, 2: 4.5, 3: -1.9, 4: -4.5 }, SHOULDER = 7.3, STALL = 5, SPEED = 9;
  kit.box(0, -0.2, 0, 260, 0.2, 200, C.ground);
  kit.paint(0, 0, 230, 17.6, C.road, 0.02);
  kit.dash(-110, 110, 3.2).dash(-110, 110, -3.2);
  for (const z of [5.9, -5.9]) kit.paint(0, z, 230, 0.12, 0x9cc1ff, 0.045);
  for (const z of [0.55, -0.55]) kit.paint(0, z, 230, 0.12, C.amber, 0.045);
  kit.box(0, 0, 0, 230, 0.7, 0.35, 0x5a80bf);
  for (const z of [9, -9]) { kit.box(0, 0.45, z, 230, 0.24, 0.1, 0x7ea3e0); for (let x = -60; x < 62; x += 2.5) kit.box(x, 0, z, 0.1, 0.5, 0.1, 0x7ea3e0); }
  for (let x = -54; x < 60; x += 18) { for (const s of [-1, 1]) { if (s > 0 && Math.abs(x) < 20) continue; kit.cyl(x, 0, s * 9.8, 0.1, 0.07, 6.2, 0x6d8fca, 6); kit.box(x, 6.1, s * 9, 0.22, 0.1, 1.9, 0x9cc1ff); } }
  // gantry with sign face and the camera that sees the stall
  const G = 17; kit.cyl(G, 0, 9.6, 0.2, 0.2, 6.2, 0x7ea3e0, 8); kit.cyl(G, 0, -9.6, 0.2, 0.2, 6.2, 0x7ea3e0, 8); kit.box(G, 5.9, 0, 0.4, 0.5, 19.2, 0x7ea3e0);
  kit.box(G - 0.3, 5.1, 3.4, 0.14, 1.9, 4.6, 0x29497a, { edges: true }); kit.box(G - 0.3, 5.1, -3.4, 0.14, 1.9, 4.6, 0x29497a, { edges: true });
  kit.camera(G - 0.4, 7.4, STALL - 3, 4, { h: 5.4, spread: 0.3 });
  // land either side
  for (let k = 0; k < 150; k++) { const z = r() > 0.5 ? 12 + r() * 30 : -12 - r() * 34, x = -66 + r() * 132; if (z > 0 && z < 16 && Math.abs(x) < 24) continue; kit.tree(x, z, 0.8 + r() * 0.9); }
  for (const [x, z, w, d, h] of [[-34, -26, 12, 8, 4], [-16, -28, 10, 9, 6.5], [4, -25, 14, 7, 3.4], [24, -28, 9, 9, 8], [42, -26, 14, 8, 4.4]]) kit.building(x, z, w, d, h, r);

  const V = [], flow = [];
  const add = (lane, s) => { const v = { kind: lane % 2 && r() > 0.8 ? 'van' : r() > 0.88 ? 'truck' : 'car', color: pick(r, PAINT), lane, s, h: lane > 2 ? Math.PI : 0, x: 0, z: Z[lane] }; V.push(v); flow.push(v); };
  for (let i = 0; i < 6; i++) add(1, (i * SPAN) / 6);
  for (const i of [0, 2, 3, 5]) add(2, ((i + 0.5) * SPAN) / 6);
  for (let i = 0; i < 6; i++) add(3, (i * SPAN) / 6 + 5);
  for (const i of [1, 2, 4, 5]) add(4, ((i + 0.5) * SPAN) / 6 + 5);
  const stall = { kind: 'car', color: C.red, x: STALL, z: Z[2], h: 0, outline: C.red, v: 0 }; V.push(stall);
  const resp = { kind: 'van', color: C.white, x: -60, z: SHOULDER, h: 0, outline: C.teal, hidden: true, d: 0 }; V.push(resp);
  const fleet = new Fleet(scene, V), pin = alertPin(scene, STALL, Z[2]);
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.9), new THREE.MeshBasicMaterial({ color: C.red })); beacon.visible = false; scene.add(beacon);
  const closed = new THREE.Group(); closed.visible = false; scene.add(closed);
  const shape = new THREE.Shape([[-22, 5.9], [-8, 3.35], [4, 3.35], [4, 5.9]].map(([x, z]) => new THREE.Vector2(STALL + x, -z)));
  const sheet = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.red, transparent: true, opacity: 0.24, depthWrite: false })); sheet.position.y = 0.07; closed.add(sheet);
  const cone = new THREE.ConeGeometry(0.2, 0.75, 10).translate(0, 0.42, 0), cm = new THREE.MeshBasicMaterial({ color: 0xff7a3d });
  for (let i = 0; i <= 12; i++) { const t = i / 12, x = -22 + 26 * t, z = x < -8 ? 5.9 - (2.55 * (x + 22)) / 14 : 3.35; const m = new THREE.Mesh(cone, cm); m.position.set(STALL + x, 0, z); closed.add(m); }

  let state = 'verify', gone = false;
  const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
  function lateral(v) {
    if (v.lane !== 2 || gone) return Z[v.lane];
    const dx = v.x - stall.x, [a, b] = state === 'verified' ? [-34, -24] : [-20, -10];
    const k = dx < 6 ? smooth((dx - a) / (b - a)) : 1 - smooth((dx - 6) / 11);
    return Z[2] + (Z[1] - Z[2]) * k;
  }
  return {
    view: { eye: [-23, 21, 32], look: [2.5, 0, 0], fov: 27, aspect: 1.55, fog: [58, 104], shadow: 36, sway: 0.8 },
    update(dt, t) {
      for (const v of flow) {
        v.s = (v.s + SPEED * dt) % SPAN; v.x = v.lane <= 2 ? X0 + v.s : X1 - v.s;
        const z = lateral(v), was = v.z; v.z += (z - v.z) * Math.min(1, dt * 5);
        if (v.lane === 2) v.h += (Math.atan2((v.z - was) / Math.max(dt, 0.001), SPEED) - v.h) * Math.min(1, dt * 8);
      }
      if (state === 'dismissed' && !gone) { stall.v = Math.min(SPEED, stall.v + 3.4 * dt); stall.x += stall.v * dt; if (stall.x > X1) { gone = true; stall.hidden = true; } }
      if (state === 'verified') { resp.d = Math.min(1, resp.d + dt / 3.6); const e = 1 - (1 - resp.d) ** 2.4; resp.x = -58 + (STALL - 5 + 58) * e; resp.z = SHOULDER + (Z[2] - SHOULDER) * smooth((e - 0.86) / 0.14); beacon.position.set(resp.x + 0.3, 1.45, resp.z); beacon.material.color.set(Math.floor(t * 4) % 2 ? C.red : C.blue); }
      pin.userData.tick(t);
    },
    sync() { fleet.update(); },
    set(s) {
      state = s; gone = false;
      if (s === 'verify') { stall.x = STALL; stall.v = 0; stall.hidden = false; }
      if (s === 'dismissed') { stall.v = 0; stall.outline = C.sky; fleet.recolor(V.indexOf(stall), C.sky); } else { stall.outline = C.red; fleet.recolor(V.indexOf(stall), C.red); }
      resp.d = 0; resp.x = -58; resp.hidden = s !== 'verified'; beacon.visible = closed.visible = s === 'verified'; pin.visible = s === 'verify';
    },
    anchors: { incident: () => [stall.x, state === 'verify' ? 4 : 1.6, stall.z] },
  };
}

/* ---------- 5 and 6. Stills only: a transit station and a public venue ---------- */
export function station({ scene, kit }) {
  const r = rng(61);
  kit.box(0, -0.2, 0, 240, 0.2, 200, C.ground);
  for (const z of [-3.2, 3.2]) { kit.paint(0, z, 200, 3.6, 0x16263f, 0.02); for (let x = -60; x < 60; x += 0.9) kit.paint(x, z, 0.3, 2.6, 0x2b4168, 0.03); for (const s of [-0.75, 0.75]) kit.box(0, 0.03, z + s, 200, 0.14, 0.1, 0x9db6df); }
  for (const s of [-1, 1]) {
    kit.box(0, 0, s * 8.4, 84, 0.9, 6.4, C.pave, { edges: true }); kit.paint(0, s * 5.5, 84, 0.34, C.amber, 0.93);
    for (let x = -30; x <= 34; x += 8) { kit.cyl(x, 0.9, s * 10, 0.12, 0.12, 3.6, 0x7ea3e0, 8); kit.box(x + 3, 0.9, s * 9.6, 2, 0.4, 0.6, 0x4a6a9e); }
    if (s < 0) kit.box(2, 4.5, s * 9.6, 72, 0.24, 5, 0x2f4e7e, { edges: true });
  }
  const g = [];
  for (let i = 0; i < 4; i++) { const x = -20 + i * 11.4; kit.box(x, 0.45, -3.2, 11, 2.6, 2.5, 0xc9d6ee, { edges: true }); kit.box(x, 1.6, -3.2, 10.2, 0.85, 2.54, 0x0f1d36); kit.box(x, 0.8, -3.2, 11.02, 0.2, 2.56, C.red); for (const d of [-3, 0, 3]) kit.box(x + d, 0.62, -3.2, 1.1, 2, 2.58, 0x9fb6de); }
  kit.building(-22, -19, 22, 8, 6, r); kit.building(8, -20, 20, 9, 9, r); kit.building(34, -19, 16, 8, 5, r);
  for (let k = 0; k < 40; k++) kit.tree(-50 + r() * 110, 15 + r() * 22, 0.8 + r() * 0.7);
  kit.camera(-2, 11, 8, 6, { h: 5, spread: 0.42 });
  const people = Array.from({ length: 34 }, () => { const s = r() > 0.4 ? 1 : -1; return { x: -22 + r() * 44, z: s * (6.3 + r() * 3) }; }); people.push({ x: 13, z: 3.4, color: 0xff6b62 });
  const crowd = new Crowd(scene, people); const lift = () => { for (const m of [crowd.a, crowd.b]) m.position.y = 0.85; }; lift();
  kit.zone(9, 6.3, 16, 1.7, C.teal, 0.2).position.y = 0.98; const pin = alertPin(scene, 13, 3.4);
  return { view: { eye: [-20, 20, 30], look: [3, 0, 0.5], fov: 26, fog: [52, 100], shadow: 34 }, update(dt, t) { pin.userData.tick(t); }, sync() { crowd.update(); }, people, vehicles: [] };
}
export function venue({ scene, kit }) {
  const r = rng(77);
  kit.box(0, -0.2, 0, 240, 0.2, 200, C.ground); kit.box(0, 0, 0, 52, 0.14, 34, 0x1a2f50);
  for (let x = -24; x <= 24; x += 4) kit.paint(x, 0, 0.06, 34, 0x2f4c79, 0.15); for (let z = -16; z <= 16; z += 4) kit.paint(0, z, 52, 0.06, 0x2f4c79, 0.15);
  const shop = (x, z, w, d, c, h = 3.4) => { kit.box(x, 0.14, z, w, h, d, 0x2b4872, { edges: true }); kit.box(x, 0.4, z + d / 2 + 0.02, w * 0.86, 1.9, 0.1, 0x7fa4e0); kit.box(x, 2.5, z + d / 2 + 0.5, w * 0.92, 0.12, 1.1, c); };
  shop(-20, -13, 9, 6, C.blue); shop(-10, -13, 9, 6, C.amber); shop(0, -13, 9, 6, C.teal, 4.4); shop(10, -13, 9, 6, C.sky); shop(20, -13, 9, 6, C.blue);
  kit.cyl(0, 0.14, 1, 3.4, 3.4, 0.5, 0x3a5a8c, 40); kit.cyl(0, 0.64, 1, 2.9, 2.9, 0.05, 0x6fa0f0, 40); kit.cyl(0, 0.6, 1, 0.3, 0.2, 1.6, 0x9cc1ff, 12);
  for (const [x, z] of [[-14, -3], [-14, 7], [14, -3], [14, 7]]) { kit.box(x, 0.14, z, 3.2, 0.5, 3.2, 0x33507e); kit.tree(x, z, 1.9); }
  for (const [x, z] of [[-8, 9], [-4, 11], [6, 11], [10, 9]]) { kit.cyl(x, 0.14, z, 0.08, 0.08, 2, 0x9cc1ff, 6); kit.cyl(x, 2, z, 1.6, 0.1, 0.6, C.amber, 14); }
  kit.building(-34, -6, 12, 26, 7, r); kit.building(35, -6, 12, 26, 9, r); kit.building(0, -26, 40, 9, 8, r);
  kit.camera(-6, -8.4, -2, 6, { h: 4.4, spread: 0.5 }); kit.camera(24, 14, 13, 4, { h: 4.4 });
  kit.zone(0, 1, 13, 11, C.teal, 0.13); kit.zone(-10, -8, 9, 3, C.amber, 0.2);
  const people = Array.from({ length: 70 }, (_, i) => { const a = r() * 6.28, d = 4.3 + r() * 2.6; return i < 26 ? { x: Math.cos(a) * d, z: 1 + Math.sin(a) * d * 0.8 } : i < 40 ? { x: -13.6 + r() * 7.4, z: -9.1 + r() * 2.2, color: 0xf6c75a } : { x: -23 + r() * 46, z: -6 + r() * 21 }; });
  const crowd = new Crowd(scene, people);
  return { view: { eye: [-19, 24, 31], look: [-1, 0, -1.5], fov: 28, fog: [54, 104], shadow: 34 }, update() {}, sync() { crowd.update(); }, people, vehicles: [] };
}
