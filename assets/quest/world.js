// Places everything on the island, owns the colliders and the time of day.
import * as THREE from './lib/three.min.js';
import { U, damp, dampAngle, lerp, rng, noise, smooth, paint, leafMats } from './gfx.js';
import { height, ground, pathDist, buildTerrain, buildGrass, buildSea, buildLaps, buildSky, buildFireflies, BRIDGE } from './terrain.js';
import * as M from './models.js';
import { buildLife } from './life.js';

const PI = Math.PI;
// Keyframes of the light across one day, by hour.
const hex = (...h) => h.map((v) => new THREE.Color(v));
const KEYS = [
  // hour, sun, zenith, horizon, sun halo, sky fill, ground fill, cloud lit, cloud shade, sun power, fill power, night
  [0, ...hex(0x9db8ff, 0x060b22, 0x1a2850, 0x24386c, 0x7090dc, 0x324674, 0x2c3c66, 0x111a38), 1.35, 1.75, 1],
  [4.9, ...hex(0x9db8ff, 0x0a1230, 0x2b3868, 0x4a4a80, 0x7490d8, 0x344672, 0x39456e, 0x182244), 1.05, 1.7, 1],
  [6.0, ...hex(0xffb080, 0x3c5c9c, 0xf6b9a0, 0xffa070, 0xb4b4ea, 0x8f8a74, 0xffc9b4, 0x8a84ae), 1.7, 1.95, 0.35],
  [7.2, ...hex(0xffcf98, 0x3f7dc0, 0xf3e3d2, 0xffd090, 0xc6d8f8, 0xa8ae74, 0xfff0dc, 0xb0b8d6), 2.8, 1.8, 0],
  [9.5, ...hex(0xfff0cf, 0x2a80cc, 0x9fdcf4, 0xfff0c4, 0xd4efff, 0xa9b878, 0xfffdf4, 0xb4d4e8), 2.8, 1.6, 0],
  [15.5, ...hex(0xffeec8, 0x2a80cc, 0xa8def2, 0xfff0c0, 0xd4efff, 0xadb878, 0xfffdf2, 0xb4d2e6), 2.8, 1.6, 0],
  [17.6, ...hex(0xffc882, 0x3a78bc, 0xf7dcae, 0xffc870, 0xd0dcf4, 0xb8aa72, 0xffeccc, 0xb8b4c8), 2.9, 1.7, 0],
  [18.8, ...hex(0xff9450, 0x35508f, 0xf7a878, 0xff8a48, 0xc0b8ea, 0xa08a70, 0xffc4a0, 0x7c6c96), 2.8, 2.0, 0.2],
  [19.8, ...hex(0xd070a0, 0x1c2a62, 0x8a6090, 0xc06088, 0x8c92dc, 0x5a567e, 0x7e6492, 0x30305c), 0.5, 1.95, 0.8],
  [21, ...hex(0x9db8ff, 0x080e2a, 0x202e5a, 0x2c3c70, 0x7090dc, 0x324674, 0x303f6a, 0x131c3c), 1.3, 1.75, 1],
];
const PANE = hex(0x4a6478, 0xffcf73);

export const GEM_SPOTS = [[7.5, 57], [-37, 27], [-9, -3], [37, 28], [-31, -13], [68, -7], [12, -40], [38, -10], [69, 59], [-20, 44], [22, 50], [-50, 8], [50, 18], [-14, 27]];
// The first four wait beside the four main roads, one each, so nobody meets the Monolith without a fight before it.
export const BUG_SPOTS = [[4, 34], [-36.5, 1.5], [17, 13.5], [4.5, -10], [-23, 19], [-24, -15], [40, 15], [45, -5], [33, -19], [20, 45], [-18, 40], [-43, 22], [-13, -17]];
export const HEISEN_SPOTS = [[-45, -4], [36, -4]];
export const RACE_SPOTS = [[31, 21], [-18, -24]];
export const HEN_SPOTS = [[-6, 22], [-8, 24], [5, 23], [-24, 35], [-3, 57]];
const THEMED = { Pulse: [16, 3], Versu: [31, -29], RetroSync: [62.5, 65.5], 'v2c-any': [-26, 34.5] };
const SPARE = [[-4, 58], [52, -8], [-44, -24], [42, 38], [-42, 16], [32, 56], [-30, -26], [54, 34], [-46, 48], [42, -34], [20, -8]];

export function buildWorld(scene, cv, quality) {
  const colliders = [], anims = [], refs = {};
  const statics = new THREE.Group(); scene.add(statics);
  const circle = (x, z, r) => { const c = { x, z, r }; colliders.push(c); return c; };
  const rect = (x, z, hw, hd, rot = 0) => colliders.push({ x, z, hw, hd, c: Math.cos(rot), s: Math.sin(rot) });

  const put = (m, x, z, rot = 0, dy = 0) => { m.position.set(x, ground(x, z) + dy, z); m.rotation.y = rot; statics.add(m); return m; };

  /* ---------- landmarks ---------- */
  put(M.house({ roof: M.CORAL }), -8, 55, PI / 2); rect(-8, 55, 2.8, 2.4, PI / 2);
  put(M.house({ w: 5.4, roof: M.TEAL }), -13.5, 21, 2.2); rect(-13.5, 21, 3, 2.4, 2.2);
  put(M.house({ w: 4.6, roof: 0xe0a13a }), 13.5, 20.5, -2.3); rect(13.5, 20.5, 2.6, 2.4, -2.3);
  put(M.house({ w: 5, roof: M.CORAL }), -14, 0, 1.0); rect(-14, 0, 2.8, 2.4, 1.0);

  refs.sanctum = put(M.sanctum(), 0, 10); circle(0, 10, 4.7);
  refs.mill = put(M.windmill(), -32, 30, 0.75); circle(-32, 30, 2.9);
  anims.push((dt) => { refs.mill.userData.sails.rotation.z -= dt * 0.55; });

  refs.temple = put(M.temple(), -57, -23, PI / 4); rect(-57, -23, 4.4, 3.4, PI / 4);
  refs.crystals = [['∀', -48.6, -23], ['∃', -58, -13.5], ['∴', -50.5, -11]].map(([g, x, z]) => { circle(x, z, 0.75); const m = put(M.crystal(g), x, z); m.userData.glyph = g; return m; });
  refs.inscription = put(M.stele('∴ ?', '#fff0c2'), -47.2, -17.8, 0.95); circle(-47.2, -17.8, 0.85);

  refs.steles = [[-23.6, 2.6], [-33.4, -5.4], [-41.2, -12.4]].map(([x, z], i) => { circle(x, z, 0.85); return put(M.stele(['I', 'II', 'III'][i]), x, z, 0.4); });

  refs.lighthouse = put(M.lighthouse(), 65, -2, -PI / 2); circle(65, -2, 3.7);
  refs.bell = put(M.bell(), 30, 4.2, -0.5); circle(30, 4.2, 0.95);
  refs.relays = [[37, 10.4], [44, 4.2], [51, 9], [56, 0.5]].map(([x, z], i, a) => { const p = i ? a[i - 1] : [30, 7]; return put(M.relay(), x, z, Math.atan2(x - p[0], z - p[1])); });

  refs.citadel = put(M.citadel(), 0, -58.5); rect(0, -59, 9.3, 3); rect(0, -62, 5.6, 3.5);
  refs.pedestals = [[-9.5, -38], [9.5, -38], [-11, -49.5], [11, -49.5]].map(([x, z]) => { circle(x, z, 1.1); return put(M.pedestal(), x, z); });

  put(M.shed(), 16.5, 3, -PI / 2); rect(18.5, 3, 0.2, 2.1); rect(16.5, 1, 2.1, 0.2); rect(16.5, 5, 2.1, 0.2);
  refs.shed = [16.2, 3];
  put(M.cart(), 11.8, 6.6, 0.5); circle(11.8, 6.6, 1.1);
  [['0.0.1', 14.6, -9.5], ['0.1.0', 20.6, -19.5], ['1.0.0', 26.4, -28.6]].forEach(([t, x, z], i) => { circle(x, z, 0.6); put(M.milestone(t, i), x, z, 0.35); });
  refs.arcade = put(M.arcade(), 67.5, 66.5, -2.3); circle(67.5, 66.5, 1.4);
  anims.push((dt, t, h) => { if (Math.hypot(h.x - 67, h.z - 66) < 35) refs.arcade.userData.tick(t); });
  refs.postbox = put(M.postbox(), 5.2, 19, -0.3); circle(5.2, 19, 0.6);

  const br = M.bridge(BRIDGE.a, BRIDGE.b);
  br.position.set((BRIDGE.a[0] + BRIDGE.b[0]) / 2, BRIDGE.y, (BRIDGE.a[1] + BRIDGE.b[1]) / 2);
  br.rotation.y = Math.atan2(BRIDGE.b[0] - BRIDGE.a[0], BRIDGE.b[1] - BRIDGE.a[1]); statics.add(br);

  put(M.signpost('Village ↑'), -2.6, 38.5, 0.35); circle(-2.6, 38.5, 0.25);
  put(M.signpost('← Grove'), -9.8, 14.4, 0.5); circle(-9.8, 14.4, 0.25);
  put(M.signpost('Signal →'), 10.6, 14, -0.4); circle(10.6, 14, 0.25);
  put(M.signpost('Citadel ↑'), 3.4, 0, 0.1); circle(3.4, 0, 0.25);

  /* ---------- people ---------- */
  refs.sage = put(M.sage(), 3.4, 45.6, -0.65); circle(3.4, 45.6, 0.6);
  refs.villagers = [
    put(M.villager(0xe0a13a, 0x5b3621, true), -6.2, 17.6, 0.7), put(M.villager(0x5b7fc0, 0x2a211d, false), 8.6, 16.6, -0.8), put(M.villager(0x6aa85a, 0xa8552f, true), -27.5, 29.6, 0.9),
  ];
  const stands = refs.villagers.map((v) => circle(v.position.x, v.position.z, 0.5));
  const folk = [refs.sage, ...refs.villagers].map((m) => ({ m, yaw: m.rotation.y, blink: 2, wave: 0, away: true, y: m.position.y }));
  anims.push((dt, t, h) => folk.forEach((v, i) => {
    v.m.scale.y = 1 + Math.sin(t * 2 + i * 1.7) * 0.018; const dx = h.x - v.m.position.x, dz = h.z - v.m.position.z, d = Math.hypot(dx, dz), { arms, lid, staff } = v.m.userData;
    // A wave for whoever walks up; the elder keeps waving until the hero has come for the sword.
    const speaks = api.speaker === v.m.position; if (d > 13) v.away = true; else if (d < 8 && v.away) { v.away = false; v.wave = 1.7; }
    if (!i && api.beckon && !speaks && d > 3 && d < 24 && v.wave < -2.2) v.wave = 1.7;
    const glad = i && api.cheer > 0 && d < 12; v.m.position.y = v.y + (glad ? Math.abs(Math.sin(t * 6.5 + i * 1.3)) * 0.13 : 0);
    v.wave -= dt; v.blink -= dt; if (v.blink < 0) v.blink = 1.8 + Math.random() * 3.5; lid.visible = v.blink < 0.11;
    arms.forEach((a, k) => {
      const s = k ? 1 : -1, r = a.userData.rest, up = !speaks && (glad || (v.wave > 0 && k === 0)), moves = speaks && !(staff && k), beat = Math.sin(t * 4.3 + i + k * 2.1);
      a.rotation.x = damp(a.rotation.x, up ? 0 : moves ? -0.85 + beat * 0.3 : r[0], 11, dt); a.rotation.z = damp(a.rotation.z, up ? s * (2.25 + Math.sin(t * 13) * 0.3) : moves ? s * (0.3 + beat * 0.15) : r[2], 11, dt);
    });
    v.m.rotation.x = damp(v.m.rotation.x, speaks ? Math.sin(t * 3.4) * 0.035 : 0, 8, dt);
    v.m.rotation.y = dampAngle(v.m.rotation.y, glad ? Math.atan2(-v.m.position.x, 10 - v.m.position.z) : d < 5 || v.wave > 0 ? Math.atan2(dx, dz) : v.yaw + Math.sin(t * 0.3 + i * 2) * 0.4, 3, dt);
  }));

  /* ---------- chests for the projects ---------- */
  let spare = 0;
  refs.chests = cv.projects.map((p) => {
    const [x, z] = THEMED[p.title] || SPARE[spare++ % SPARE.length];
    const c = M.chest(), rot = { Pulse: -PI / 2, Versu: -0.3, RetroSync: -2.4, 'v2c-any': 0.9 }[p.title] || 0;
    put(c.root, x, z, rot); circle(x, z, 0.75);
    return { ...c, x, z, rot, project: p };
  });

  /* ---------- lanterns, fences, pots ---------- */
  refs.lanterns = [[-6.5, 4], [7.5, 4], [-7.6, 12.6], [7.4, 19.4], [2.6, 30], [-3.6, 46], [-20, 11.4], [23, 11.2], [-3, -10], [3.4, -23], [-4.6, -33], [-31, 5.4], [48.5, 45.4]].map(([x, z]) => { circle(x, z, 0.2); return put(M.lantern(), x, z, noise(x, z) * 6); });

  // Repeated scenery comes in patches, so the ones out of view are never drawn.
  const inst = (geo, list, opts, cast = true) => {
    const mat = paint(opts), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), patches = new Map();
    list.forEach((it, i) => { const key = list.length > 24 ? `${Math.floor(it[0] / 36)},${Math.floor(it[2] / 36)}` : ''; if (!patches.has(key)) patches.set(key, []); patches.get(key).push(i); });
    return [...patches.values()].map((ids) => {
      const m = new THREE.InstancedMesh(geo, mat, ids.length); m.userData.ids = ids;
      ids.forEach((id, i) => { const [x, y, z, r, s] = list[id]; m.setMatrixAt(i, mt.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, r, 0)), new THREE.Vector3(s, s, s))); });
      m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere(); m.boundingSphere.radius += 0.6; statics.add(m); return m;
    });
  };
  const fences = [];
  for (let i = 0; i < 9; i++) { const a = 2.0 + i * 0.27, x = Math.cos(a) * 6.4 - 6, z = 55 + Math.sin(a) * 6.4; fences.push([x, height(x, z), z, PI / 2 - a, 1]); circle(x, z, 0.75); }
  inst(M.fencePiece(), fences, {});

  const potSpots = [[-4.4, 52.2], [-4.6, 58], [-10.4, 17], [-9.6, 18.2], [10.2, 17.8], [-10.4, 2.6], [-27.8, 27.4], [18, 4.3], [18, 1.7], [60.5, 3.5], [61.8, 4.2], [-53, -26.5], [-61.5, -17], [6, -54.5], [-6, -54.5], [69.5, 63.5]];
  refs.pots = potSpots.map(([x, z]) => ({ mesh: put(M.pot(), x, z), x, z, col: circle(x, z, 0.32), alive: true }));

  /* ---------- trees, rocks, flowers ---------- */
  const R = rng(99), keepOut = [[0, 10, 21], [0, 50, 9], [-8, 55, 6], [3, 45, 4], [-32, 30, 7], [-26, 34, 3], [-55, -19, 13], [64, -2, 8], [0, -46, 21], [30, -28, 5], [30, 5, 4], ...refs.steles.map((s) => [s.position.x, s.position.z, 2.6]), ...refs.relays.map((s) => [s.position.x, s.position.z, 3]), ...GEM_SPOTS.map(([x, z]) => [x, z, 1.8])];
  const clear = (x, z, pad = 0) => keepOut.every(([a, b, r]) => Math.hypot(x - a, z - b) > r + pad);
  const low = (x, z, r) => Math.min(height(x + r, z), height(x - r, z), height(x, z + r), height(x, z - r));
  const lists = { oak: [], pine: [], blossom: [], palm: [] }, taken = [];
  const steep = (x, z) => { const h = height(x, z); return Math.hypot(height(x + 0.8, z) - h, height(x, z + 0.8) - h) / 0.8; }; // from about 0.8 the ground is bare rock
  const slopeAt = (x, z, h) => Math.max(Math.abs(height(x + 0.8, z) - h), Math.abs(height(x, z + 0.8) - h));
  for (let i = 0; i < 9000 && taken.length < 270; i++) {
    const x = (R() - 0.5) * 160, z = (R() - 0.5) * 160, h = height(x, z);
    if (h < 0.75 || h > 16 || slopeAt(x, z, h) > 0.75) continue;
    if (pathDist(x, z) < 3 || !clear(x, z)) continue;
    const grove = Math.hypot(x + 40, z + 6) < 26, beach = h < 1.35;
    const want = beach ? 0.25 : grove ? 1 : 0.16 + smooth(0.45, 0.7, noise(x * 0.06, z * 0.06 + 40)) * 0.7;
    if (R() > want) continue;
    const gap = beach ? 6 : grove ? 3.6 : 4.4;
    if (taken.some(([a, b]) => Math.hypot(a - x, b - z) < gap)) continue;
    const kind = beach ? 'palm' : h > 5.5 || (grove && R() < 0.5) ? 'pine' : R() < 0.13 ? 'blossom' : 'oak';
    const s = (grove ? 1.05 : 0.8) + R() * 0.45;
    const turn = R() * 6.28; taken.push([x, z]);
    if (Math.hypot(x - 65.5, z - 64.8) < 5) continue; // keep the arcade cabinet in view
    if (h - low(x, z, 0.8) > 1.2) continue; // half over a cliff edge
    lists[kind].push([x, h - 0.1, z, turn, s]);
    circle(x, z, kind === 'palm' ? 0.3 : 0.42 * s);
  }
  const leaves = (geo, list, kind, sway) => {
    const [mat, depth] = leafMats(M.leafTexture(kind), sway, kind === 'needle'), patches = inst(geo, list, {});
    for (const m of patches) { m.material = mat; m.customDepthMaterial = depth; m.boundingSphere.radius += 2; }
  };
  const dense = quality.low ? 0.75 : 1;
  for (const [k, l] of Object.entries(lists)) {
    inst(M.treeGeo(k), l, { sway: k === 'palm' ? 0.03 : 0.018, cutout: k === 'palm' || k === 'pine' ? 'whole' : 'tree', grain: true, rim: k === 'palm' ? 0.35 : 0 });
    if (k !== 'palm') leaves(M.leafGeo(k, dense), l, { pine: 'needle', blossom: 'petal' }[k] || 'leaf', 0.018);
  }

  const rocks = [], reefs = [], bushes = [], flowers = [];
  for (let i = 0; i < 1500; i++) {
    const x = (R() - 0.5) * 150, z = (R() - 0.5) * 150, h = height(x, z), roll = R();
    if (h < -0.6 || h > 15 || pathDist(x, z) < 2.3 || !clear(x, z, -1.5) || slopeAt(x, z, h) > 0.8) continue;
    if (roll < 0.05 && rocks.length < 70) { const s = 0.5 + R() * 1.1; rocks.push([x, h - 0.1, z, R() * 6, s]); circle(x, z, s * 0.7); }
    else if (roll < 0.17 && h > 1.4) bushes.push([x, Math.min(h, low(x, z, 0.3)) - 0.05, z, R() * 6, 0.8 + R() * 0.6]);
    else if (roll < 0.62 && h > 1.4) flowers.push([x, Math.min(h, low(x, z, 0.3)), z, R() * 6, 0.9 + R() * 0.7]);
  }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28, q = 94 + R() * 44, d = q > 116 ? q + 22 : q; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.hypot(x - 65, z - 63) > 22) { const s = 1.5 + R() * 3.5; reefs.push([x, -0.6, z, R() * 6, s]); circle(x, z, s * 0.72); } }
  inst(M.rockGeo(), rocks, {}); inst(M.rockGeo(true), reefs, {}); inst(M.bushGeo(), bushes, { sway: 0.03, cutout: 'core' }); leaves(M.leafGeo('bush', dense), bushes, 'leaf', 0.03);
  const fm = inst(M.flowerGeo(), flowers.filter(([x, , z]) => steep(x, z) < 0.7), { sway: 0.06, petals: true }, false), tint = new THREE.Color();
  for (const m of fm) m.userData.ids.forEach((id, i) => m.setColorAt(i, tint.set([0xffffff, 0xffd34d, 0xf58fb0, 0x8fb4ff, 0xff8a6a][id % 5])));

  /* ---------- ground, sea, sky, light ---------- */
  const terrain = buildTerrain(quality); scene.add(terrain.mesh);
  const solid = colliders.filter((c) => c.hw || c.r > 1);
  const grass = buildGrass(terrain, quality, (x, z) => solid.some((c) => (c.r ? Math.hypot(c.x - x, c.z - z) < c.r : Math.hypot(c.x - x, c.z - z) < Math.max(c.hw, c.hd) + 0.3)));
  scene.add(grass.group, buildSea(terrain.depth), buildLaps(reefs));
  const sky = buildSky(); scene.add(sky.group);
  scene.add(buildFireflies());
  anims.push(buildLife(scene, { blossoms: lists.blossom, quality }));

  const sun = new THREE.DirectionalLight(0xffffff, 2.6), hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1.5);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(quality.low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 150 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.13;
  scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.Fog(0xffffff, 60, 330);

  let hour = 9.5, goal = null;
  function light() {
    let k = KEYS.length - 1; while (KEYS[k][0] > hour) k--;
    const a = KEYS[k], b = KEYS[(k + 1) % KEYS.length], f = smooth(0, 1, (hour - a[0]) / ((b[0] || 24) - a[0]));
    const col = (c, i) => c.lerpColors(a[i], b[i], f), num = (i) => lerp(a[i], b[i], f), n = num(11);
    col(U.uSunCol.value, 1); col(U.uZen.value, 2); col(U.uHor.value, 3); col(U.uGlow.value, 4); col(U.uCloudL.value, 7); col(U.uCloudS.value, 8);
    sun.color.copy(U.uSunCol.value); col(hemi.color, 5); col(hemi.groundColor, 6); scene.fog.color.copy(U.uHor.value);
    U.uNight.value = n; hemi.intensity = num(10);
    // The sun crosses from east to west; the moon takes over after dusk.
    const day = hour > 5.45 && hour < 19.8, q = day ? (hour - 5.45) / 14.35 : ((hour + 24 - 19.8) % 24) / 9.65, arc = Math.sin(q * PI);
    U.uSun.value.set(Math.cos(q * PI) * (day ? 0.95 : 0.6), (day ? 0.22 : 0.16) + arc * (day ? 0.66 : 0.62), day ? 0.46 : -0.42).normalize();
    sun.intensity = num(9) * smooth(0, 0.06, arc);
    M.windowMat.color.lerpColors(PANE[0], PANE[1], smooth(0.25, 0.7, n));
    for (const l of refs.lanterns) l.userData.halo.material.opacity = smooth(0.3, 0.8, n) * 0.8;
  }

  const world_sight = (a, b) => api.sight(a, b);
  const api = {
    colliders, refs, grass, statics, trees: lists,
    // Seen from above, for the map: place, width, depth, turn and colour.
    roofs: [[-8, 55, 17, 14, PI / 2, '#e08a70'], [-13.5, 21, 17, 14, 2.2, '#6fa9ae'], [13.5, 20.5, 16, 14, -2.3, '#e0b566'], [-14, 0, 16, 14, 1, '#e08a70'], [16.5, 3, 14, 13, -PI / 2, '#6fa9ae'], [-57, -23, 27, 21, PI / 4, '#b9b7a4'], [0, -59, 52, 17, 0, '#d8ceb8']], speaker: null, beckon: false, cheer: 0,
    // The gardener and the carter come over to watch the sanctum open.
    gather(close) { (close ? [[-1.45, 18.7], [1.5, 18.5]] : [[-2.9, 18.6], [3.1, 18.3]]).forEach(([x, z], i) => { const v = folk[i + 1]; v.m.position.set(x, v.y = ground(x, z), z); v.yaw = PI; v.m.rotation.y = PI; Object.assign(stands[i], { x, z }); }); },
    get night() { return goal != null ? goal > 19 : hour > 19.4 || hour < 5.5; },
    get hour() { return hour; },
    setHour(h) { hour = h; goal = null; light(); },
    // Winds the sky forward to the next evening or morning.
    skipTime() { goal = this.night ? 8.8 : 21.5; },
    update(dt, t, hero, fx) {
      let rate = hour > 20.5 || hour < 5 ? 0.045 : 0.027;
      if (goal != null) { const left = (goal - hour + 24) % 24; rate = Math.min(4.2, 0.4 + left * 1.6); if (left < 0.03) goal = null; }
      hour = (hour + dt * rate) % 24; light();
      // Snap the shadow camera to texels so edges do not crawl while walking.
      const s = 68 / sun.shadow.mapSize.x * 4, x = Math.round(hero.x / s) * s, z = Math.round(hero.z / s) * s, y = Math.round(hero.y);
      sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(U.uSun.value, 70);
      grass.update(hero.x, hero.z); sky.update(dt);
      const lh = refs.lighthouse.userData;
      lh.beams.rotation.y += dt * 0.7;
      const pg = refs.sanctum.userData.page; if (pg.visible) { pg.position.y = 2.5 + Math.sin(t * 1.6) * 0.06; pg.rotation.y = Math.sin(t * 0.9) * 0.16; }
      const b = refs.bell.userData; b.ring = damp(b.ring || 0, 0, 1.4, dt); b.swing.rotation.x = Math.sin(t * 9) * b.ring;
      for (const f of anims) f(dt, t, hero, fx);
    },
    lightLighthouse() { const l = refs.lighthouse.userData; l.lamp.material.color.set(0xfff0b8); l.flare.material.opacity = 0.9; l.beams.visible = true; },
    openTemple(k) { refs.temple.userData.doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (0.55 + k * 1.0); }); },
    openSanctum(k) { const u = refs.sanctum.userData; u.doors.forEach((d, i) => { d.position.x = (i ? 1 : -1) * (0.5 + k * 0.98); }); u.page.visible = k > 0.05; u.ring.visible = k < 0.02; u.locks.forEach((l) => { l.visible = k < 0.02; }); },
    // How far along the line from the hero to the camera the view stays clear of
    // buildings (1 is all the way).
    sight(a, b) {
      let best = 1; const dx = b.x - a.x, dz = b.z - a.z;
      for (const c of colliders) {
        if (c.off || !(c.r >= 2.4 || (c.hw >= 1.9 && c.hd >= 1.9))) continue;
        const ox = a.x - c.x, oz = a.z - c.z; let t;
        if (c.r) { const gap = Math.hypot(ox, oz) - c.r, r = c.r + Math.min(0.55, gap * 0.9), A = dx * dx + dz * dz, B = ox * dx + oz * dz, C = ox * ox + oz * oz - r * r, D = B * B - A * C; if (gap <= 0 || D <= 0 || B >= 0) continue; t = (-B - Math.sqrt(D)) / A; }
        else {
          const lx = ox * c.c - oz * c.s, lz = ox * c.s + oz * c.c, mx = dx * c.c - dz * c.s, mz = dx * c.s + dz * c.c; const gap = Math.max(Math.abs(lx) - c.hw, Math.abs(lz) - c.hd), pad = Math.min(0.55, gap * 0.9); if (gap <= 0) continue; let t0 = 0, t1 = 1, out = false;
          for (const [o, m, h] of [[lx, mx, c.hw + pad], [lz, mz, c.hd + pad]]) { if (Math.abs(m) < 1e-5) { if (Math.abs(o) > h) out = true; continue; } const p = (-h - o) / m, q = (h - o) / m; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); }
          if (out || t0 >= t1 || t0 <= 0) continue; t = t0;
        }
        if (t < best && lerp(a.y, b.y, t) < (c.roof ??= height(c.x, c.z) + (c.hw ? (c.hw > 5 ? 11 : 5) : c.r > 4 ? 8 : 14))) best = t;
      }
      return best;
    },
    // True inside a building, below its roof.
    inside(p) {
      return colliders.some((c) => { if (c.off || !(c.r >= 2.4 || (c.hw >= 1.9 && c.hd >= 1.9)) || p.y >= (c.roof ?? 0)) return false; const dx = p.x - c.x, dz = p.z - c.z; return c.r ? Math.hypot(dx, dz) < c.r + 0.15 : Math.abs(dx * c.c - dz * c.s) < c.hw + 0.15 && Math.abs(dx * c.s + dz * c.c) < c.hd + 0.15; });
    },
    // Slides a point sideways until it is a hand's breadth clear of every building.
    expel(p) {
      for (const c of colliders) {
        if (c.off || !(c.r >= 2.4 || (c.hw >= 1.9 && c.hd >= 1.9)) || p.y >= (c.roof ?? 0)) continue;
        const dx = p.x - c.x, dz = p.z - c.z;
        if (c.r) { const d = Math.hypot(dx, dz) || 1, R = c.r + 0.2; if (d < R) { p.x = c.x + dx / d * R; p.z = c.z + dz / d * R; } continue; }
        let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; const ex = c.hw + 0.2 - Math.abs(lx), ez = c.hd + 0.2 - Math.abs(lz); if (ex <= 0 || ez <= 0) continue;
        if (ex < ez) lx += Math.sign(lx) * ex; else lz += Math.sign(lz) * ez;
        p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c;
      }
    },
    // Counts what stands between two points, for choosing a camera angle.
    clutter(a, b) {
      let n = world_sight(a, b) < 1 ? 5 : 0; const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz;
      for (const c of colliders) { if (c.off || !c.r || c.r > 2.4) continue; const t = ((c.x - a.x) * dx + (c.z - a.z) * dz) / l; if (t < 0.3 || t > 1.25) continue; const d = Math.hypot(c.x - a.x - dx * t, c.z - a.z - dz * t) - c.r; if (d < 0.7) n += 1.4 - d; }
      return n;
    },
    // Pushes a circle out of every obstacle it overlaps.
    resolve(p, r, y) {
      for (const c of colliders) {
        if (c.off) continue;
        // Treetops, posts and rocks can be flown over.
        if (y !== undefined && c.r < 1.2 && y > (c.top ??= height(c.x, c.z) + 4.6)) continue;
        const dx = p.x - c.x, dz = p.z - c.z;
        if (c.r) {
          const d = Math.hypot(dx, dz), m = c.r + r;
          if (d <= 1e-4) p.z = c.z + m; // dead centre: any way out will do
          else if (d < m) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
        } else {
          const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, ox = c.hw + r - Math.abs(lx), oz = c.hd + r - Math.abs(lz);
          if (ox > 0 && oz > 0) {
            const nx = ox < oz ? lx + Math.sign(lx) * ox : lx, nz = ox < oz ? lz : lz + Math.sign(lz) * oz;
            p.x = c.x + nx * c.c + nz * c.s; p.z = c.z - nx * c.s + nz * c.c;
          }
        }
      }
    },
  };
  return api;
}

// Walks a body over the island: slides along water and cliffs.
export function walk(p, dx, dz, r, world) {
  const ok = (x, z) => {
    const h = ground(x, z); if (h < 0.12) return false;
    const l = Math.hypot(dx, dz) || 1, a = 0.35, h2 = ground(x + dx / l * a, z + dz / l * a);
    return h2 > 0.02 && Math.abs(h2 - ground(p.x, p.z)) / (a + l) < 1.15;
  };
  if (ok(p.x + dx, p.z + dz)) { p.x += dx; p.z += dz; }
  else { const d0 = dx, d1 = dz; dz = 0; if (ok(p.x + d0, p.z)) p.x += d0; dz = d1; dx = 0; if (ok(p.x, p.z + d1)) p.z += d1; dx = d0; }
  const bx = p.x, bz = p.z;
  world.resolve(p, r);
  if (ground(p.x, p.z) < 0.05) { p.x = bx; p.z = bz; }
}
