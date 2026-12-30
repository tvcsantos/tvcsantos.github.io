// Every character and prop, built from primitives. No external model files.
import * as THREE from './lib/three.min.js';
import {
  Builder, blob, box, cyl, cone, sph, ico, octa, torus, toon, paint, glowMat, seeThrough, halo, label, canvasTexture, shadowed, rng, smooth, U,
} from './gfx.js';

const PI = Math.PI;
export const INK = 0x22303a, IRON = 0x44606c, GOLD = 0xf2bd45, CORAL = 0xf0705a, TEAL = 0x2f7f8c, CREAM = 0xf6ead0, STONE = 0xb8b0a0, WOOD = 0x8a5a3a;

const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

/* ================= characters ================= */
export function sword() {
  const b = new Builder();
  b.add(box(0.075, 0.74, 0.022), [0xdfeef2, 0xffffff], [0, 0.5, 0]);
  b.add(cone(0.053, 0.14, 4), 0xffffff, [0, 0.94, 0], [0, PI / 4, 0], [1, 1, 0.3]);
  b.add(box(0.26, 0.055, 0.07), GOLD, [0, 0.12, 0]);
  b.add(sph(0.045, 8, 6), CORAL, [0, 0.12, 0.03]);
  b.add(cyl(0.028, 0.028, 0.18, 8), 0x2b4a63, [0, 0.02, 0]);
  b.add(sph(0.042, 8, 6), GOLD, [0, -0.08, 0]);
  const m = b.mesh(), glow = new THREE.Group();
  glow.add(at(new THREE.Mesh(box(0.13, 0.86, 0.07), glowMat(0x9fefff, 0.55, true)), 0, 0.56, 0), at(halo(0x8fe6ff, 0.9, 0.8), 0, 0.85, 0));
  glow.visible = false; m.add(glow); m.userData.glow = glow;
  return m;
}

export function shield() {
  const b = new Builder();
  b.add(cyl(0.25, 0.25, 0.05, 20), 0x2b5f77, [0, 0, 0], [PI / 2, 0, 0]);
  b.add(torus(0.25, 0.028, 8, 24), GOLD);
  const m = b.mesh();
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), new THREE.MeshToonMaterial({
    map: label('{ }', { w: 128, h: 128, font: '700 74px Almendra, serif', color: '#f6ead0', bg: '#2b5f77' }),
  }));
  face.position.z = 0.028;
  m.add(face);
  return m;
}

export function hero() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const SKIN = 0xf0c09a, HAIR = 0x3a2820, TUNIC = [0x2c7f88, 0x3d9aa0], NAVY = 0x23344f;

  // Tunic, belt and collar.
  const t = new Builder();
  t.add(cyl(0.17, 0.27, 0.5, 40), TUNIC, [0, 0.68, 0]);
  t.add(cyl(0.272, 0.285, 0.05, 40), 0xd9e6df, [0, 0.44, 0]);
  t.add(cyl(0.222, 0.228, 0.075, 40), 0x7a4b2c, [0, 0.64, 0]);
  t.add(box(0.09, 0.085, 0.03), GOLD, [0, 0.64, 0.222]);
  t.add(cyl(0.1, 0.165, 0.08, 28), NAVY, [0, 0.95, 0]);
  const torso = t.mesh();

  // Head: dark hair, glasses, goatee.
  const h = new Builder();
  h.add(sph(0.255, 40, 28), SKIN, [0, 0.2, 0], [0, 0, 0], [1, 0.98, 0.95]);
  h.add(sph(0.05, 8, 6), SKIN, [0.25, 0.17, 0.0], [0, 0, 0], [0.6, 1.1, 0.9]);
  h.add(sph(0.05, 8, 6), SKIN, [-0.25, 0.17, 0.0], [0, 0, 0], [0.6, 1.1, 0.9]);
  h.add(sph(0.036, 8, 6), 0xe6ab84, [0, 0.145, 0.245]);
  h.add(new THREE.SphereGeometry(0.275, 40, 20, 0, PI * 2, 0, PI * 0.5), HAIR, [0, 0.215, -0.03], [-0.32, 0, 0], [1.02, 1.05, 1.02]);
  h.add(sph(0.2, 24, 16), HAIR, [0, 0.14, -0.1], [0, 0, 0], [1.18, 1, 0.9]);
  for (const [x, y, z, r, s] of [[-0.13, 0.41, 0.15, 0.5, 0.1], [0.0, 0.445, 0.165, 0.1, 0.115], [0.13, 0.415, 0.145, -0.4, 0.105], [0.06, 0.49, 0.02, -0.2, 0.12], [-0.09, 0.48, 0.03, 0.3, 0.12]]) {
    h.add(sph(s, 20, 14), HAIR, [x, y, z], [0.3, 0, r], [1.15, 0.6, 1.1]);
  }
  for (const s of [-1, 1]) {
    h.add(sph(0.05, 10, 8), 0xffffff, [s * 0.092, 0.2, 0.205], [0, s * 0.35, 0], [0.95, 1.2, 0.5]);
    h.add(sph(0.032, 10, 8), 0x2c1b14, [s * 0.09, 0.197, 0.23], [0, s * 0.35, 0], [0.9, 1.3, 0.5]);
    h.add(sph(0.011, 6, 5), 0xffffff, [s * 0.09 + 0.012, 0.217, 0.246]);
    h.add(box(0.095, 0.024, 0.03), HAIR, [s * 0.095, 0.29, 0.223], [0, s * 0.35, s * -0.1]);
    // Glasses.
    const gx = s * 0.1, gz = 0.258;
    h.add(box(0.135, 0.013, 0.013), 0x2a2a32, [gx, 0.247, gz], [0, s * 0.3, 0]);
    h.add(box(0.125, 0.009, 0.01), 0x6a6a74, [gx, 0.157, gz], [0, s * 0.3, 0]);
    h.add(box(0.011, 0.09, 0.011), 0x2a2a32, [gx + s * 0.063, 0.202, gz - 0.02]);
    h.add(box(0.011, 0.09, 0.011), 0x2a2a32, [gx - s * 0.063, 0.202, gz + 0.016]);
    h.add(box(0.01, 0.012, 0.25), 0x2a2a32, [s * 0.215, 0.24, 0.12], [0, s * 0.34, 0]);
  }
  h.add(box(0.07, 0.01, 0.01), 0x2a2a32, [0, 0.215, 0.272]);
  h.add(sph(0.07, 10, 6), HAIR, [0, 0.1, 0.218], [0.1, 0, 0], [1.25, 0.24, 0.4]);
  h.add(sph(0.045, 10, 8), HAIR, [0, 0.0, 0.178], [0.5, 0, 0], [1.15, 0.8, 0.45]); h.add(sph(0.017, 8, 6), HAIR, [0, 0.043, 0.219]);
  h.add(box(0.07, 0.013, 0.012), 0xa85b4c, [0, 0.068, 0.24]);
  const head = at(h.mesh(), 0, 0.97, 0);
  const e = new Builder(); for (const s of [-1, 1]) e.add(sph(0.053, 12, 10), 0xe2ad86, [s * 0.092, 0.2, 0.208], [0, s * 0.35, 0], [1.02, 1.22, 0.62]);
  const lids = e.mesh(); lids.visible = false; head.add(lids);

  const arm = (s) => {
    const a = new Builder();
    a.add(sph(0.085, 18, 12), 0x3d9aa0);
    a.add(cyl(0.075, 0.065, 0.2, 20), TUNIC, [0, -0.1, 0]);
    a.add(cyl(0.05, 0.05, 0.14, 10), CREAM, [0, -0.24, 0]);
    a.add(cyl(0.062, 0.055, 0.07, 10), 0x7a4b2c, [0, -0.29, 0]);
    a.add(sph(0.068, 18, 12), SKIN, [0, -0.36, 0]);
    const g = group(a.mesh()); at(g, s * 0.225, 0.86, 0); g.rotation.z = s * 0.18;
    return g;
  };
  const leg = (s) => {
    const l = new Builder();
    l.add(cyl(0.085, 0.075, 0.28, 20), CREAM, [0, -0.12, 0]);
    l.add(cyl(0.09, 0.085, 0.2, 20), 0x7a4b2c, [0, -0.3, 0]);
    l.add(cyl(0.1, 0.1, 0.04, 10), 0x5b3621, [0, -0.2, 0]);
    l.add(sph(0.1, 20, 12), 0x7a4b2c, [0, -0.42, 0.045], [0, 0, 0], [0.9, 0.65, 1.4]);
    return at(group(l.mesh()), s * 0.105, 0.49, 0);
  };
  // Arms are named for the hero's own left and right (it faces +z).
  const armR = arm(-1), armL = arm(1), legR = leg(-1), legL = leg(1);
  const blade = sword(), guard = shield();
  blade.position.set(0, -0.37, 0.02); blade.rotation.set(1.75, 0, 0);
  guard.position.set(0.1, -0.24, 0.03); guard.rotation.set(0, PI / 2, 0);
  blade.visible = guard.visible = false;
  armR.add(blade); armL.add(guard);
  body.add(torso, head, armR, armL, legR, legL);

  // Scarf: a knot plus a ribbon simulated in world space (see actors.js).
  const k = new Builder();
  k.add(torus(0.135, 0.055, 8, 18), CORAL, [0, 0.985, 0], [PI / 2, 0, 0], [1, 1, 1.1]);
  k.add(sph(0.06, 8, 6), 0xd95a48, [0.06, 0.97, -0.15]);
  body.add(k.mesh());
  return { root, body, torso, head, lids, armR, armL, legR, legL, blade, guard };
}

// A sailcloth: two curved panels on a wooden bar.
export function glider() {
  const g = new THREE.Group(), b = new Builder(), W = 1.35, n = 14;
  b.add(cyl(0.025, 0.025, 0.95, 8), WOOD, [0, 0.05, 0], [0, 0, PI / 2]); for (const s of [-1, 1]) b.add(cyl(0.012, 0.012, 0.62, 5), 0xe3c488, [s * 0.62, 0.32, 0.02], [0, 0, s * -0.72]);
  g.add(b.mesh());
  const P = [], C = [], I = [], c = new THREE.Color();
  for (let j = 0; j <= 6; j++) for (let i = 0; i <= n; i++) {
    const u = i / n * 2 - 1, v = j / 6, w = W * (1 - v * 0.35); P.push(u * w, 0.95 - u * u * 0.42 - v * 0.16 + Math.sin(v * PI) * 0.12, 0.5 - v * 1.05 - Math.abs(u) * 0.18);
    c.set(Math.abs(u) > 0.86 || j === 6 ? 0xc9972e : Math.floor((u + 1) * 3.5) % 2 ? 0xd05a46 : 0xd9ccb0); C.push(c.r, c.g, c.b);
    if (i < n && j < 6) { const a = j * (n + 1) + i; I.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1); }
  }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); s.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); s.setIndex(I); s.computeVertexNormals();
  const m = new THREE.Mesh(s, paint({ side: THREE.DoubleSide, rim: 0 })); m.castShadow = true; g.add(m); return g;
}

// Chevrons that close in on whatever the hero has locked on to.
export function reticle() {
  const arrows = (size, tip, base, half, line) => canvasTexture(size, size, (g) => { g.translate(size / 2, size / 2); g.lineJoin = 'round'; for (let i = 0; i < 4; i++) { g.rotate(PI / 2); g.beginPath(); g.moveTo(0, -tip); g.lineTo(-half, -base); g.lineTo(half, -base); g.closePath(); g.lineWidth = line; g.strokeStyle = '#1d2b33'; g.stroke(); g.fillStyle = '#ffd34d'; g.fill(); } });
  const map = arrows(128, 30, 54, 13, 7), wide = arrows(256, 92, 119, 14, 7); // the wide one goes around the Monolith
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 9; s.visible = false; s.userData = { map, wide }; return s;
}

// Hems hang so near the ground that their undersides stripe it: cast shadows from the outside.
const robed = (m) => { m.material.shadowSide = THREE.FrontSide; return m; };
// Arms hang from the shoulder, with the hand 0.38 below it, so people can wave and gesture.
const SKIN = 0xe3b48f;
const arm = (sleeve, x, y, z, rest, cuff) => {
  const b = new Builder(); b.add(cyl(0.055, cuff ? 0.065 : 0.095, 0.36, 14), sleeve, [0, -0.18, 0]); b.add(sph(0.056, 12, 8), sleeve, [0, 0, 0]); if (cuff) b.add(cyl(0.074, 0.074, 0.045, 14), CREAM, [0, -0.345, 0]); b.add(sph(0.062, 12, 9), SKIN, [0, -0.385, 0]);
  const g = at(group(b.mesh()), x, y, z); g.rotation.set(...rest); g.userData.rest = rest; return g;
};
// Hair lies so close to the skin that a head shadows itself in stripes. It casts nothing;
// a plain ball inside it throws the shadow instead.
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const head = (b, y) => {
  const m = b.mesh(), g = at(new THREE.Mesh(sph(0.17, 14, 10), ghost), 0, y, 0); m.castShadow = false; g.castShadow = true; m.add(g); return m;
};
const lids = (x, y, z, r) => { const b = new Builder(); for (const s of [-1, 1]) b.add(sph(r, 10, 8), SKIN, [s * x, y, z]); const m = b.mesh(); m.castShadow = m.visible = false; return m; };
export function sage() {
  const b = new Builder(), h = new Builder();
  b.add(cone(0.42, 1.05, 36), [0x5b4a86, 0x8d78bd], [0, 0.52, 0]);
  b.add(cyl(0.43, 0.45, 0.07, 36), GOLD, [0, 0.05, 0]);
  h.add(sph(0.24, 28, 20), 0xe3b48f, [0, 1.12, 0]);
  h.add(cone(0.19, 0.55, 24), [0xffffff, 0xe9ecef], [0, 0.83, 0.13], [PI + 0.12, 0, 0], [1, 1, 0.6]);
  h.add(sph(0.05, 16, 12), 0xd9987a, [0, 1.1, 0.23]);
  for (const s of [-1, 1]) {
    h.add(sph(0.022, 10, 8), 0x2a211d, [s * 0.085, 1.15, 0.22]);
    h.add(sph(0.06, 14, 10), 0xffffff, [s * 0.09, 1.21, 0.2], [0, 0, s * -0.35], [1.2, 0.4, 0.6]);
  }
  h.add(cyl(0.34, 0.36, 0.05, 36), 0x5b4a86, [0, 1.27, 0]);
  h.add(cone(0.23, 0.62, 30), [0x5b4a86, 0x8d78bd], [0, 1.58, -0.02], [-0.12, 0, 0]);
  b.add(cyl(0.03, 0.035, 1.6, 8), WOOD, [0.36, 0.8, 0.32]);
  const m = robed(b.mesh({ fresh: true }));
  const orb = at(new THREE.Mesh(ico(0.1, 1), glowMat(0x9ff5e6)), 0.36, 1.68, 0.32);
  const arms = [-1, 1].map((s) => arm(0x7a66a8, s * 0.208, 0.849, 0.011, [-0.7, 0, s * 0.35])), lid = lids(0.085, 1.15, 0.22, 0.028);
  m.add(orb, at(halo(0x6fe9d5, 0.8, 0.6), 0.36, 1.68, 0.32), ...arms, lid, head(h, 1.14));
  Object.assign(m.userData, { arms, lid, staff: true }); return m;
}

export function villager(shirt, hair, hat) {
  const b = new Builder(), h = new Builder();
  b.add(cyl(0.17, 0.3, 0.62, 32), [shirt, shirt], [0, 0.5, 0]);
  b.add(cyl(0.3, 0.31, 0.06, 32), CREAM, [0, 0.21, 0]);
  for (const s of [-1, 1]) {
    b.add(sph(0.1, 16, 10), 0x5b3621, [s * 0.11, 0.07, 0.04], [0, 0, 0], [1, 0.7, 1.4]);
    h.add(sph(0.05, 10, 8), 0xe3b48f, [s * 0.225, 0.99, 0], [0, 0, 0], [0.6, 1.1, 0.9]); h.add(sph(0.04, 16, 10), 0xe39a80, [s * 0.135, 0.955, 0.178], [0, s * 0.65, 0], [1, 0.7, 0.25]);
  }
  h.add(sph(0.23, 28, 20), 0xe3b48f, [0, 1.0, 0]);
  h.add(sph(0.036, 16, 12), 0xd9987a, [0, 0.98, 0.225]); h.add(new THREE.TorusGeometry(0.05, 0.009, 5, 10, PI * 0.8), 0x8a4a3a, [0, 0.935, 0.214], [0.2, 0, PI * 1.1]);
  b.add(cyl(0.224, 0.236, 0.055, 32), 0x7a4b2c, [0, 0.55, 0]); b.add(box(0.075, 0.07, 0.03), GOLD, [0, 0.55, 0.232]);
  for (const s of [-1, 1]) h.add(sph(0.026, 14, 10), 0x2a211d, [s * 0.085, 1.03, 0.205]);
  h.add(new THREE.SphereGeometry(0.25, 40, 20, 0, PI * 2, 0, PI * 0.52), hair, [0, 1.03, -0.025], [-0.35, 0, 0]);
  if (hat) {
    h.add(cyl(0.24, 0.43, 0.075, 28), [0xd4ab4e, 0xf0d27c], [0, 1.165, 0], [-0.06, 0, 0]); h.add(cyl(0.15, 0.22, 0.17, 24), 0xe8c66b, [0, 1.27, 0]); h.add(sph(0.15, 20, 8), 0xe8c66b, [0, 1.35, 0], [0, 0, 0], [1, 0.3, 1]); h.add(cyl(0.225, 0.236, 0.05, 24), CORAL, [0, 1.215, 0]);
    b.add(torus(0.155, 0.038, 12, 48), CREAM, [0, 0.805, 0], [PI / 2, 0, 0]);
  } else {
    // A neckerchief, and a satchel for the road.
    b.add(torus(0.135, 0.045, 8, 24), CORAL, [0, 0.81, 0], [PI / 2, 0, 0]); b.add(cone(0.1, 0.17, 4), CORAL, [0, 0.72, 0.185], [PI - 0.25, 0, 0], [1, 1, 0.3]);
    b.add(box(0.09, 0.2, 0.24), 0x8a5a38, [0.31, 0.36, -0.04], [0, 0, 0.12]); b.add(box(0.1, 0.09, 0.25), 0x7a4b2c, [0.312, 0.425, -0.04], [0, 0, 0.12]); b.add(box(0.02, 0.03, 0.04), GOLD, [0.366, 0.39, -0.04]);
  }
  const m = robed(b.mesh({ fresh: true })), arms = [-1, 1].map((s) => arm(shirt, s * 0.208, 0.769, 0.02, [0, 0, s * 0.35], true)), lid = lids(0.085, 1.03, 0.205, 0.032);
  m.add(...arms, lid, head(h, 1.02)); Object.assign(m.userData, { arms, lid }); return m;
}

// Hens and hearts come and go all game long, so each kind shares one shape.
let henModel, heartModel;
export const hen = () => (henModel ||= newHen()).clone();
function newHen() {
  const b = new Builder();
  b.add(sph(0.2, 12, 10), [0xefe7dc, 0xffffff], [0, 0.27, 0], [0, 0, 0], [0.9, 0.9, 1.15]);
  b.add(sph(0.11, 10, 8), 0xffffff, [0, 0.48, 0.15]);
  b.add(cone(0.12, 0.24, 6), 0xffffff, [0, 0.38, -0.22], [-0.9, 0, 0]);
  b.add(cone(0.035, 0.09, 6), 0xf0a02c, [0, 0.47, 0.28], [PI / 2, 0, 0]);
  for (const z of [0.1, 0.16, 0.21]) b.add(sph(0.032, 6, 5), 0xe0402f, [0, 0.595 - Math.abs(z - 0.16) * 0.3, z]);
  b.add(sph(0.025, 6, 5), 0xe0402f, [0, 0.41, 0.25]);
  for (const s of [-1, 1]) {
    b.add(sph(0.015, 6, 5), 0x1f1a18, [s * 0.075, 0.51, 0.22]);
    b.add(cyl(0.012, 0.012, 0.14, 5), 0xf0a02c, [s * 0.07, 0.07, 0]);
  }
  const root = b.mesh();
  for (const s of [-1, 1]) { const w = new Builder(); w.add(sph(0.12, 8, 6), 0xf6f0e8, [s * 0.015, -0.06, -0.02], [0.2, 0, 0], [0.4, 0.8, 1.15]); root.add(at(w.mesh(), s * 0.15, 0.35, 0)); }
  return root;
}

export function bug(color = 0x7a3fa0) {
  const root = new THREE.Group(), b = new Builder();
  b.add(new THREE.SphereGeometry(0.42, 18, 10, 0, PI * 2, 0, PI * 0.5), [color, 0xb56bd6], [0, 0.17, 0], [0, 0, 0], [1, 0.95, 1.2]);
  b.add(cyl(0.41, 0.36, 0.09, 18), 0x3a2747, [0, 0.14, 0], [0, 0, 0], [1, 1, 1.2]);
  b.add(box(0.025, 0.02, 0.86), 0x3a2747, [0, 0.5, -0.06], [0, 0, 0], [1, 1, 0.8]);
  for (const [x, y, z, r] of [[0.2, 0.47, 0.1, 0.075], [-0.2, 0.47, 0.1, 0.075], [0.22, 0.42, -0.22, 0.065], [-0.22, 0.42, -0.22, 0.065]]) b.add(sph(r, 8, 6), 0xf7d76a, [x, y, z], [0, 0, 0], [1, 0.45, 1]);
  b.add(sph(0.22, 14, 10), 0x3a2747, [0, 0.24, 0.48]);
  for (const s of [-1, 1]) {
    b.add(sph(0.085, 10, 8), 0xfff6d8, [s * 0.11, 0.33, 0.6]);
    b.add(sph(0.04, 8, 6), 0xd9322a, [s * 0.1, 0.33, 0.675]);
    b.add(cone(0.035, 0.18, 6), 0xf0e4c4, [s * 0.08, 0.16, 0.7], [PI / 2 + 0.3, 0, s * 0.35]);
    b.add(cyl(0.012, 0.016, 0.3, 5), 0x3a2747, [s * 0.12, 0.55, 0.55], [0.5, 0, s * -0.35]);
    b.add(sph(0.035, 6, 5), CORAL, [s * 0.175, 0.69, 0.62]);
  }
  const shell = b.mesh({ fresh: true });
  root.add(shell);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1, l = new Builder();
    l.add(cyl(0.03, 0.02, 0.3, 6), 0x3a2747, [s * 0.12, -0.05, 0], [0, 0, s * 0.95]);
    const m = at(l.mesh(), s * 0.34, 0.16, ((i >> 1) - 1) * 0.3); legs.push(m); root.add(m);
  }
  return { root, shell, legs };
}

// Lint, the guide: a mote of light with four wings.
export function lint() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(sph(0.085, 12, 10), glowMat(0xf2fffb));
  const glow = halo(0x7ff0de, 1.0, 0.85), wings = [];
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? 1 : -1, w = new THREE.Mesh(new THREE.CircleGeometry(0.12, 10), glowMat(0xbdfbf0, 0.55));
    w.material.side = THREE.DoubleSide; w.scale.set(0.55, i < 2 ? 1.2 : 0.85, 1);
    w.geometry.translate(0, 0.13, 0); w.rotation.z = s * (i < 2 ? -0.8 : -2.1); wings.push(w); g.add(w);
  }
  g.add(core, glow);
  return { root: g, wings, glow };
}

/* ================= the Monolith ================= */
export const SERVICES = [0xf0705a, 0xf2bd45, 0x46b7a6, 0x6f8fe0];
export function slab(i, face) {
  const b = new Builder(), w = 2.5 - i * 0.14, h = 0.92, R = rng(i + 3);
  b.add(box(w, h, w), [0x5a5a66, 0x7d7c86]);
  b.add(box(w + 0.12, 0.12, w + 0.12), 0x4a4a55, [0, -h / 2 + 0.06, 0]);
  b.add(box(w + 0.12, 0.12, w + 0.12), 0x8d8c94, [0, h / 2 - 0.06, 0]);
  for (let k = 0; k < 6; k++) b.add(box(0.3 + R() * 0.4, 0.12, 0.08), 0x4a4a55, [(R() - 0.5) * w * 0.7, (R() - 0.5) * 0.4, w / 2 * (k % 2 && !face ? 1 : -1)]);
  const m = b.mesh({ fresh: true, cutout: true, graze: true });
  const glyph = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.1, w + 0.04), seeThrough(glowMat(SERVICES[i]))); m.add(glyph);
  m.userData = { h, glyph };
  if (face) {
    const lamp = seeThrough(new THREE.MeshBasicMaterial({ color: 0xffe08a })), dark = toon({ color: 0x2b2b33, cutout: true, rim: 0.1 }), z = w / 2;
    const eyes = [-1, 1].map((s) => at(new THREE.Mesh(box(0.3, 0.24, 0.08), lamp), s * 0.4, 0.08, z + 0.03)), brows = [-1, 1].map((s) => at(new THREE.Mesh(box(0.56, 0.14, 0.16), dark), s * 0.38, 0.28, z + 0.03)), mouth = at(new THREE.Mesh(box(0.9, 0.12, 0.1), dark), 0, -0.22, z);
    m.add(...eyes, ...brows, mouth); m.userData.face = { lamp, eyes, brows, mouth, y: 0 };
  }
  return m;
}

// Small gold stars that circle a dazed head.
export function daze() {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * PI / 5, r = i % 2 ? 0.11 : 0.25; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }), mat = seeThrough(glowMat(0xffd257)), root = new THREE.Group();
  for (let i = 0; i < 4; i++) root.add(new THREE.Mesh(geo, mat));
  root.visible = false; return root;
}

/* ================= collectables ================= */
const GEMS = [0x9b6bff, 0xf08a3c, 0x7cc24a, 0x3f9be8, 0x2fbfa5, 0x4a6bd8, 0xf5a623, 0xa64ac9, 0xe04848, 0x58c7f0, 0xf26d9b, 0xb8d94a, 0x7f8ca8, 0xe8c04a];
export const gemColor = (i) => GEMS[i % GEMS.length];
export function gem(i) {
  const m = shadowed(new THREE.Mesh(cyl(0.2, 0.2, 0.34, 6), toon({ color: gemColor(i), emissive: gemColor(i), glow: 0.35, rim: 0.9 })));
  for (const s of [1, -1]) { const c = new THREE.Mesh(cone(0.2, 0.2, 6), m.material); c.position.y = s * 0.27; if (s < 0) c.rotation.x = PI; m.add(c); }
  const g = group(m); g.add(halo(gemColor(i), 1.3, 0.45));
  return g;
}

export const heartMesh = () => (heartModel ||= newHeart()).clone();
function newHeart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.2); s.bezierCurveTo(-0.34, 0.03, -0.2, 0.3, 0, 0.13); s.bezierCurveTo(0.2, 0.3, 0.34, 0.03, 0, -0.2);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 8 });
  g.translate(0, 0, -0.035);
  return shadowed(new THREE.Mesh(g, toon({ color: 0xef4b5a, emissive: 0xef4b5a, glow: 0.3 })));
}

// The three sigils are the three thirds of one ring; each holds its own glyph.
export const SIGILS = [
  { name: 'Sigil of Proof', glyph: '∴', color: 0x6cc46a },
  { name: 'Sigil of Signal', glyph: '≋', color: 0x4fb4e8 },
  { name: 'Sigil of Structure', glyph: '⌂', color: 0xf0705a },
];
export function sigil(i) {
  const g = new THREE.Group(), s = SIGILS[i];
  const mat = toon({ color: s.color, emissive: s.color, glow: 0.35, rim: 0.8 });
  const gold = toon({ color: GOLD, emissive: 0x8a5a10, glow: 0.5, rim: 0.8 });
  const arc = shadowed(new THREE.Mesh(torus(0.42, 0.075, 10, 20, PI * 2 / 3 - 0.14), gold));
  arc.rotation.z = PI / 2 - PI / 3 + i * PI * 2 / 3 + 0.07;
  g.add(arc);
  const a = PI / 2 + i * PI * 2 / 3;
  const stone = shadowed(new THREE.Mesh(octa(0.2), mat)); stone.scale.z = 0.5;
  stone.position.set(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0); g.add(stone);
  const h = halo(s.color, 1.7, 0.5); h.position.copy(stone.position); g.add(h);
  // Centred on its own mass when carried alone; the sanctum resets this.
  g.userData.offset = new THREE.Vector3(-Math.cos(a) * 0.28, -Math.sin(a) * 0.28, 0);
  return g;
}

export function projectItem(title) {
  const b = new Builder(); let extra = [];
  switch (title) {
    case 'Pulse': // ultrasonic sensor
      b.add(box(0.72, 0.34, 0.07), 0x1f7a5c);
      for (const s of [-1, 1]) { b.add(cyl(0.13, 0.13, 0.17, 18), 0xd6dce0, [s * 0.2, 0, 0.11], [PI / 2, 0, 0]); b.add(cyl(0.1, 0.1, 0.02, 18), 0x39424a, [s * 0.2, 0, 0.2], [PI / 2, 0, 0]); }
      for (const [i, c] of [[0, 0x59d36a], [1, 0xf7cf4a], [2, 0xf05a4a]]) extra.push(at(new THREE.Mesh(sph(0.03, 8, 6), glowMat(c)), -0.06 + i * 0.06, 0.13, 0.05));
      for (let i = 0; i < 4; i++) b.add(cyl(0.01, 0.01, 0.14, 5), GOLD, [-0.09 + i * 0.06, -0.22, 0]);
      break;
    case 'Versu': // a version tag
      b.add(box(0.5, 0.4, 0.07), 0xf0705a, [-0.06, 0, 0]);
      b.add(cyl(0.283, 0.283, 0.07, 4), 0xf0705a, [0.19, 0, 0], [PI / 2, 0, 0], [0.8, 1, 0.71]);
      b.add(torus(0.055, 0.018, 8, 16), CREAM, [0.25, 0, 0.04]);
      extra.push(at(new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), new THREE.MeshBasicMaterial({ map: label('v1.0', { w: 128, h: 80, font: '700 52px Almendra, serif' }), transparent: true })), -0.08, 0, 0.04));
      break;
    case 'RetroSync': // a cartridge
      b.add(box(0.52, 0.5, 0.11), 0x8b8f9c, [0, 0.04, 0]); b.add(box(0.4, 0.12, 0.1), 0x6b6f7c, [0, -0.25, 0]);
      b.add(box(0.4, 0.28, 0.02), 0xf2bd45, [0, 0.07, 0.06]); b.add(box(0.4, 0.07, 0.025), 0x5a4fc0, [0, 0.12, 0.06]);
      for (let i = 0; i < 5; i++) b.add(box(0.04, 0.05, 0.11), GOLD, [-0.13 + i * 0.065, -0.3, 0]);
      break;
    case 'v2c-any': // an energy meter
      b.add(cyl(0.29, 0.29, 0.13, 24), 0xe9eef0, [0, 0, 0], [PI / 2, 0, 0]); b.add(torus(0.29, 0.035, 8, 24), 0x3b6fc4);
      b.add(cone(0.11, 0.26, 3), 0xf7c531, [0.035, 0.08, 0.08], [0, 0, 0.3], [0.7, 1, 0.3]); b.add(cone(0.11, 0.26, 3), 0xf7c531, [-0.035, -0.08, 0.08], [0, 0, PI + 0.3], [0.7, 1, 0.3]);
      break;
    default: // a scroll
      b.add(cyl(0.09, 0.09, 0.6, 12), CREAM, [0, 0, 0], [0, 0, PI / 2]);
      for (const s of [-1, 1]) b.add(sph(0.11, 10, 8), GOLD, [s * 0.33, 0, 0]);
  }
  const m = b.mesh(); extra.forEach((e) => m.add(e));
  return m;
}

/* ================= props ================= */
export function chest() {
  const b = new Builder();
  b.add(box(1.1, 0.55, 0.72), [0x7c4a2b, 0x9a6238], [0, 0.3, 0]);
  for (const x of [-0.42, 0.42]) b.add(box(0.13, 0.58, 0.76), GOLD, [x, 0.3, 0]);
  b.add(box(1.14, 0.09, 0.76), GOLD, [0, 0.06, 0]);
  const l = new Builder();
  l.add(new THREE.CylinderGeometry(0.36, 0.36, 1.1, 14, 1, false, 0, PI), [0x9a6238, 0x9a6238], [0, 0, 0.36], [0, 0, PI / 2]);
  for (const x of [-0.42, 0.42]) l.add(new THREE.CylinderGeometry(0.385, 0.385, 0.13, 14, 1, false, 0, PI), GOLD, [x, 0, 0.36], [0, 0, PI / 2]);
  l.add(box(0.22, 0.24, 0.08), GOLD, [0, 0.02, 0.74]); l.add(sph(0.05, 8, 6), CORAL, [0, 0.03, 0.79]);
  const root = group(b.mesh({ grain: true })), lid = at(group(l.mesh({ side: THREE.DoubleSide, grain: true })), 0, 0.575, -0.36);
  // Light pours out while it is being opened.
  const uA = { value: 0 }, shine = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.62, 1.5, 4, 1, true, PI / 4).scale(1, 1, 0.66).translate(0, 1.33, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA, uTime: U.uTime },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float uA, uTime; void main() { float s = 0.6 + 0.25 * sin(vU.x * 50.0 + uTime * 1.3) + 0.15 * sin(vU.x * 94.0 - uTime * 1.9); gl_FragColor = vec4(1.0, 0.80, 0.36, pow(max(0.0, 1.0 - vU.y), 1.7) * 0.62 * s * uA); }',
  }));
  const hoard = at(new THREE.Mesh(box(0.98, 0.02, 0.6), glowMat(0xffd76a, 0.99)), 0, 0.585, 0), warm = at(halo(0xffc766, 2.6, 0), 0, 0.8, 0.1);
  const glow = (k) => { uA.value = k; hoard.material.opacity = k; warm.material.opacity = k * 0.55; shine.visible = hoard.visible = warm.visible = k > 0.001; }; glow(0); root.add(shine, hoard, warm);
  return { root, lid, glow };
}

// A slow wheel of light behind a treasure held up high.
export function rays() {
  const map = canvasTexture(256, 256, (g) => {
    g.translate(128, 128); const R = rng(12); for (let i = 0; i < 14; i++) { const a = i * PI / 7 + (R() - 0.5) * 0.12, w = 0.07 + R() * 0.09, r = 92 + R() * 34, f = g.createRadialGradient(0, 0, 0, 0, 0, r); f.addColorStop(0, 'rgba(255,255,255,.95)'); f.addColorStop(0.45, 'rgba(255,255,255,.5)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a - w, a + w); g.fill(); }
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xfff0b4, transparent: true, opacity: 0, depthWrite: false, fog: false })); s.visible = false; return s;
}

export const windowMat = glowMat(0x4a6478); // tinted per time of day in world.js

function roofGable(b, w, d, h, color, y, z = 0) {
  const s = Math.hypot(w / 2, h), a = Math.atan2(h, w / 2);
  for (const k of [-1, 1]) b.add(box(s + 0.35, 0.16, d + 0.6), [color, color], [k * (w / 4 + 0.06), y + h / 2, z], [0, 0, -k * a]);
  const tri = new THREE.Shape(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, h);
  b.add(new THREE.ExtrudeGeometry(tri, { depth: d, bevelEnabled: false }), 0xf0e2c4, [0, y, z - d / 2]);
}

export function house({ w = 5, d = 4.2, h = 2.5, roof = CORAL, chimney = true } = {}) {
  const b = new Builder();
  b.add(box(w + 0.3, 0.8, d + 0.3), STONE, [0, 0, 0]);
  b.add(box(w, h, d), [0xefdcb8, CREAM], [0, h / 2 + 0.3, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(box(0.24, h, 0.24), WOOD, [x * w / 2, h / 2 + 0.3, z * d / 2]);
  b.add(box(w + 0.1, 0.18, d + 0.1), WOOD, [0, h + 0.25, 0]);
  roofGable(b, w + 0.5, d, 1.9, roof, h + 0.3);
  b.add(box(0.2, 0.2, d + 0.9), 0x6b3f28, [0, h + 2.25, 0]);
  b.add(box(1.1, 1.75, 0.14), 0x6b3f28, [0, 1.1, d / 2 + 0.02]);
  b.add(cyl(0.55, 0.55, 0.14, 16), 0x6b3f28, [0, 1.95, d / 2 + 0.02], [PI / 2, 0, 0]);
  b.add(sph(0.06, 8, 6), GOLD, [0.35, 1.1, d / 2 + 0.13]);
  if (chimney) { b.add(box(0.65, 1.8, 0.65), STONE, [w * 0.28, h + 1.6, -d * 0.2]); b.add(box(0.8, 0.18, 0.8), 0x8c8478, [w * 0.28, h + 2.5, -d * 0.2]); }
  const panes = [];
  // The back: a shuttered window between braces, ivy up one corner, and a loft window in each gable.
  b.add(box(0.95, 0.95, 0.1), WOOD, [0, 1.6, -d / 2 - 0.02]); panes.push([0, 1.6, -d / 2 - 0.075, 0]);
  for (const x of [-1, 1]) {
    b.add(box(0.42, 0.95, 0.08), roof, [x * 0.72, 1.6, -d / 2 - 0.04]);
    b.add(box(0.16, 2.3, 0.1), WOOD, [x * (w / 2 - 0.58), 1.6, -d / 2 - 0.01], [0, 0, x * 0.42]);
    b.add(cyl(0.36, 0.36, 0.1, 16), WOOD, [0, h + 0.95, x * (d / 2 + 0.01)], [PI / 2, 0, 0]); panes.push([0, h + 0.95, x * (d / 2 + 0.05), 0, 0.5]);
  }
  for (let i = 0; i < 22; i++) b.add(blob(0.27 - i * 0.006, 1, 0.5, i + 3, 0.8), [0x3f8a3e, 0x6fb548], [w / 2 + 0.02 - Math.abs(Math.sin(i * 2.3)) * (0.62 - i * 0.022), 0.4 + i * 0.105, -d / 2 - 0.04], [0, 0, i], [1, 1, 0.55]);
  for (const x of [-1, 1]) {
    b.add(box(0.95, 0.95, 0.1), WOOD, [x * w * 0.33, 1.6, d / 2 + 0.02]);
    b.add(box(1.1, 0.16, 0.3), 0x9a6238, [x * w * 0.33, 1.05, d / 2 + 0.12]);
    for (let i = 0; i < 5; i++) b.add(blob(0.14, 1, 0.5, i + 7, 0.7), [0x3f8a3e, 0x6fb548], [x * w * 0.33 - 0.42 + i * 0.21, 1.17, d / 2 + 0.15]);
    for (let i = 0; i < 6; i++) {
      const fx = x * w * 0.33 - 0.42 + i * 0.17, fy = 1.27 + (i % 2) * 0.07, fz = d / 2 + 0.23;
      for (let k = 0; k < 5; k++) b.add(sph(0.036, 5, 3), [0xf26d9b, 0xffd34d, 0xffffff][i % 3], [fx + Math.cos(k * 1.257) * 0.045, fy + Math.sin(k * 1.257) * 0.045, fz]);
      b.add(sph(0.028, 5, 4), i % 3 === 1 ? CORAL : 0xf7c531, [fx, fy, fz + 0.02]);
    }
    panes.push([x * w * 0.33, 1.6, d / 2 + 0.075, 0]);
    b.add(box(0.1, 0.95, 0.95), WOOD, [x * w / 2, 1.6, 0]);
    panes.push([x * (w / 2 + 0.055), 1.6, 0, PI / 2]);
  }
  const m = b.mesh({ graze: true, brick: 'worn', grain: true, tiles: true });
  for (const [x, y, z, r, s = 1] of panes) { const p = at(new THREE.Mesh(s < 1 ? cyl(0.27, 0.27, 0.03, 16).rotateX(PI / 2) : box(0.72, 0.72, 0.03), windowMat), x, y, z); p.rotation.y = r; m.add(p); }
  return m;
}

export function windmill() {
  const b = new Builder();
  b.add(cyl(2.7, 2.9, 0.6, 20), STONE, [0, 0.1, 0]);
  b.add(cyl(1.7, 2.45, 6.4, 48), [0xefdcb8, 0xfff6e2], [0, 3.4, 0]);
  b.add(cyl(2.0, 2.0, 0.25, 20), WOOD, [0, 6.6, 0]);
  b.add(cone(2.15, 2.1, 20), [0x2f7f8c, 0x4fa7ae], [0, 7.75, 0]);
  b.add(sph(0.2, 8, 6), GOLD, [0, 8.85, 0]);
  b.add(box(1.2, 2, 0.4), 0x6b3f28, [0, 1.3, 2.25]); b.add(cyl(0.6, 0.6, 0.4, 16), 0x6b3f28, [0, 2.3, 2.25], [PI / 2, 0, 0]);
  b.add(cyl(0.2, 0.2, 1.4, 10), WOOD, [0, 6, 2.1], [PI / 2, 0, 0]);
  const root = b.mesh({ brick: true, graze: true, grain: true, tiles: true });
  const s = new Builder();
  s.add(cyl(0.38, 0.38, 0.4, 14), GOLD, [0, 0, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    s.at([0, 0, 0], [0, 0, i * PI / 2]);
    s.add(box(0.16, 4.3, 0.14), WOOD, [0, 2.2, 0]);
    s.add(box(1.05, 3.2, 0.05), i % 2 ? CREAM : CORAL, [0.6, 2.6, 0]);
    for (let k = 0; k < 4; k++) s.add(box(1.15, 0.07, 0.1), WOOD, [0.6, 1.15 + k * 0.97, 0]);
  }
  s.at();
  const sails = at(s.mesh({ side: THREE.DoubleSide }), 0, 6, 2.95);
  root.add(sails, at(new THREE.Mesh(cyl(0.42, 0.42, 0.1, 14).rotateX(PI / 2), windowMat), 0, 4.2, 2.03));
  root.userData.sails = sails;
  return root;
}

export function lighthouse() {
  const b = new Builder();
  b.add(cyl(3.3, 3.7, 0.9, 24), STONE, [0, 0.1, 0]);
  const H = 12, bands = 6;
  for (let i = 0; i < bands; i++) {
    const r0 = 2.3 - i * 0.18, r1 = 2.3 - (i + 1) * 0.18;
    b.add(cyl(r1, r0, H / bands, 56), i % 2 ? CORAL : 0xfff6e8, [0, 0.5 + (i + 0.5) * H / bands, 0]);
  }
  b.add(cyl(1.95, 1.5, 0.4, 24), 0x2b4a63, [0, 12.6, 0]);
  for (let i = 0; i < 12; i++) b.add(cyl(0.04, 0.04, 0.7, 5), 0x2b4a63, [Math.cos(i / 12 * PI * 2) * 1.8, 13.1, Math.sin(i / 12 * PI * 2) * 1.8]);
  b.add(torus(1.8, 0.05, 6, 28), 0x2b4a63, [0, 13.45, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 8; i++) b.add(cyl(0.05, 0.05, 1.7, 5), 0x2b4a63, [Math.cos(i / 8 * PI * 2) * 1.02, 13.6, Math.sin(i / 8 * PI * 2) * 1.02]);
  b.add(cone(1.5, 1.4, 24), [CORAL, 0xf58a74], [0, 15.1, 0]); b.add(sph(0.2, 8, 6), GOLD, [0, 15.9, 0]);
  b.add(box(1.3, 2.1, 0.5), 0x2b4a63, [0, 1.5, 2.05]); b.add(cyl(0.65, 0.65, 0.5, 16), 0x2b4a63, [0, 2.55, 2.05], [PI / 2, 0, 0]);
  const root = b.mesh({ brick: true, graze: true });
  const lamp = at(new THREE.Mesh(sph(0.55, 16, 12), glowMat(0x5f6f7a)), 0, 13.6, 0);
  const flare = at(halo(0xffe9a8, 9, 0), 0, 13.6, 0);
  const beams = at(new THREE.Group(), 0, 13.6, 0);
  for (const s of [0, PI]) {
    const m = new THREE.Mesh(cyl(3.6, 0.35, 40, 20, true).translate(0, 20, 0).rotateX(PI / 2), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight },
      vertexShader: 'varying float vZ; void main() { vZ = position.z / 40.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vZ; uniform float uNight; void main() { gl_FragColor = vec4(1.0, 0.92, 0.66, pow(max(0.0, 1.0 - vZ), 1.6) * mix(0.16, 0.30, uNight)); }',
    }));
    m.rotation.y = s; beams.add(m);
  }
  beams.visible = false;
  root.add(lamp, flare, beams);
  root.userData = { lamp, flare, beams };
  return root;
}

// Standing-stone temple: columns, lintel, carved doors that part.
export function temple() {
  const b = new Builder(), S = [0x8f9a86, 0xb9c0a8], D = 0x7a8674;
  b.add(box(9, 0.5, 7), D, [0, 0.05, 0]); b.add(box(8.2, 0.4, 6.2), 0xa3ab96, [0, 0.45, 0]);
  b.add(box(6.6, 3.9, 3.2), S, [0, 2.5, -1.2]);
  b.add(box(2.3, 3.0, 0.5), 0x2a332c, [0, 2.1, 0.32]);
  for (const x of [-3.2, -1.7, 1.7, 3.2]) {
    b.add(cyl(0.36, 0.44, 3.6, 24), S, [x, 2.4, 2.2]); b.add(box(1.0, 0.3, 1.0), D, [x, 4.3, 2.2]); b.add(box(1.0, 0.24, 1.0), D, [x, 0.75, 2.2]);
  }
  b.add(box(8.2, 0.65, 5.6), S, [0, 4.75, 0.2]);
  const tri = new THREE.Shape(); tri.moveTo(-4.3, 0); tri.lineTo(4.3, 0); tri.lineTo(0, 1.9);
  b.add(new THREE.ExtrudeGeometry(tri, { depth: 5.2, bevelEnabled: false }), S, [0, 5.05, -2.4]);
  const R = rng(4);
  for (let i = 0; i < 26; i++) b.add(blob(0.3 + R() * 0.45, 1, 0.5, i, 0.6), [0x4c8a3f, 0x79b850], [(R() - 0.5) * 8, 5.1 + R() * 0.3, (R() - 0.5) * 5.4 + 0.2]);
  for (let i = 0; i < 10; i++) b.add(cyl(0.05, 0.02, 0.8 + R(), 5), 0x5f9f48, [(R() - 0.5) * 7.6, 4.3 - R() * 0.3, 2.95]);
  const root = b.mesh({ brick: true, graze: true });
  const doors = [-1, 1].map((s) => {
    const d = new Builder(); d.add(box(1.1, 2.9, 0.22), [0x7a8674, 0x98a28c]);
    d.add(torus(0.42, 0.06, 6, 16, PI), GOLD, [-s * 0.55, 0.2, 0.12], [0, 0, s * PI / 2]);
    const m = at(d.mesh(), s * 0.55, 2.1, 0.62); root.add(m); return m;
  });
  root.userData.doors = doors;
  return root;
}

export function citadel() {
  const b = new Builder(), W = [0xc9c2b4, 0xe6dfd0], T = 0x3a5a74;
  const tower = (x, z, r, h) => {
    b.add(cyl(r, r * 1.12, h, 40), W, [x, h / 2, z]); b.add(cyl(r * 1.17, r * 1.17, 3.2, 40), 0xb5ad9d, [x, -1.3, z]); b.add(cyl(r * 1.22, r * 1.05, 0.7, 40), 0xb5ad9d, [x, h, z]);
    for (let i = 0; i < 9; i++) b.add(box(0.42, 0.5, 0.35), 0xc9c2b4, [x + Math.cos(i / 9 * 6.28) * r * 1.12, h + 0.55, z + Math.sin(i / 9 * 6.28) * r * 1.12], [0, -i / 9 * 6.28 + PI / 2, 0]);
    b.add(cone(r * 1.2, r * 2.1, 36), [T, 0x55809c], [x, h + r * 1.05 + 0.3, z]); b.add(cyl(0.05, 0.05, 1.5, 5), INK, [x, h + r * 2.1 + 0.8, z]);
    b.add(box(0.95, 0.5, 0.04), CORAL, [x + 0.5, h + r * 2.1 + 1.25, z]);
  };
  // Footings, for where the hill falls away behind it.
  b.add(box(15.2, 3.2, 4.2), 0xb5ad9d, [0, -1.3, -1]); b.add(box(7.2, 3.2, 5.2), 0xb5ad9d, [0, -1.3, -3]);
  b.add(box(15, 6, 4), W, [0, 3, -1]); b.add(box(15.4, 0.5, 4.4), 0xb5ad9d, [0, 6, -1]);
  for (let i = 0; i < 10; i++) b.add(box(0.85, 0.7, 0.5), 0xc9c2b4, [-6.75 + i * 1.5, 6.5, 0.95]);
  b.add(box(7, 11, 5), W, [0, 5.5, -3]); b.add(box(7.5, 0.6, 5.5), 0xb5ad9d, [0, 11, -3]);
  b.add(cone(4.9, 4.2, 4), [T, 0x55809c], [0, 13.4, -3], [0, PI / 4, 0]);
  tower(-7.5, 0, 1.7, 9); tower(7.5, 0, 1.7, 9); tower(-4, -5, 1.35, 13.5); tower(4, -5, 1.35, 13.5);
  b.add(box(3.1, 3.7, 0.5), 0x3a2b22, [0, 1.9, 1]); b.add(cyl(1.55, 1.55, 0.5, 18), 0x3a2b22, [0, 3.7, 1], [PI / 2, 0, 0]);
  for (let i = 0; i < 5; i++) b.add(box(0.1, 4.6, 0.12), GOLD, [-1.2 + i * 0.6, 2.4, 1.28]);
  b.add(torus(1.72, 0.2, 8, 24).rotateZ(0), 0xb5ad9d, [0, 3.7, 1.02], [0, 0, 0], [1, 1, 1]); for (const x of [-1.72, 1.72]) b.add(box(0.42, 3.8, 0.5), 0xb5ad9d, [x, 1.9, 1.05]);
  // Frames, buttresses and a pair of banners.
  for (const [x, y, z] of [[-1.8, 8, -0.46], [0, 8, -0.46], [1.8, 8, -0.46], [-4.6, 4, 1.02], [4.6, 4, 1.02]]) { b.add(box(0.86, 0.14, 0.2), 0xa39a89, [x, y - 0.72, z]); b.add(box(0.86, 0.2, 0.18), 0xa39a89, [x, y + 0.74, z]); for (const s of [-0.37, 0.37]) b.add(box(0.12, 1.4, 0.14), 0xa39a89, [x + s, y, z]); }
  for (const s of [-1, 1]) {
    b.add(box(0.75, 4.2, 0.5), W, [s * 6, 2.1, 1.1]); b.add(box(0.85, 0.25, 0.7), 0xb5ad9d, [s * 6, 4.25, 1.1]);
    b.add(box(1.0, 2.5, 0.05), [0xb8402f, 0xd95a48], [s * 2.95, 3.9, 1.08]); b.add(cone(0.7, 0.55, 4), 0xb8402f, [s * 2.95, 2.4, 1.08], [PI, PI / 4, 0], [1, 1, 0.05]); b.add(cyl(0.05, 0.05, 1.3, 8), GOLD, [s * 2.95, 5.2, 1.14], [0, 0, PI / 2]); b.add(octa(0.26), GOLD, [s * 2.95, 4.05, 1.11], [0, 0, 0], [0.8, 1.2, 0.2]);
  }
  const root = b.mesh({ brick: true, graze: true, tiles: true });
  for (const [x, y, z] of [[-1.8, 8, -0.46], [0, 8, -0.46], [1.8, 8, -0.46], [-4.6, 4, 1.02], [4.6, 4, 1.02]]) { root.add(at(new THREE.Mesh(box(0.6, 1.3, 0.06), windowMat), x, y, z)); }
  return root;
}

// The sanctum at the heart of the village: a round shrine with a three-lock door.
export function sanctum() {
  const b = new Builder(), S = [0xcfc6b2, 0xf1e9d6];
  b.add(cyl(4.6, 4.9, 0.5, 64), 0xb5ad9d, [0, 0.1, 0]); b.add(cyl(4.0, 4.3, 0.4, 64), 0xc9c0ae, [0, 0.5, 0]);
  b.add(cyl(2.7, 2.8, 3.6, 56), S, [0, 2.4, 0]);
  for (let i = 0; i < 9; i++) {
    const a = PI / 2 + (i + 0.5) / 9 * PI * 2, x = Math.cos(a) * 3.55, z = Math.sin(a) * 3.55;
    b.add(cyl(0.24, 0.3, 3.4, 22), S, [x, 2.3, z]); b.add(box(0.72, 0.22, 0.72), 0xb5ad9d, [x, 4.05, z], [0, -a, 0]);
  }
  b.add(cyl(4.05, 4.05, 0.5, 64), 0xc9c0ae, [0, 4.4, 0]);
  b.add(new THREE.SphereGeometry(3.7, 56, 20, 0, PI * 2, 0, PI / 2), [0x2f7f8c, 0x63b9b8], [0, 4.6, 0], [0, 0, 0], [1, 0.72, 1]);
  // Copper seams over the dome, held by a gilded band and collar.
  for (let i = 0; i < 12; i++) b.add(torus(3.7, 0.075, 6, 22, PI / 2), [0x2a7180, 0x4ea6a8], [0, 4.6, 0], [0, (i + 0.5) / 12 * PI * 2, 0], [1, 0.72, 1]);
  b.add(torus(3.74, 0.1, 8, 56), GOLD, [0, 4.72, 0], [PI / 2, 0, 0]); b.add(cyl(0.42, 0.62, 0.22, 20), GOLD, [0, 7.26, 0]);
  b.add(cyl(0.12, 0.2, 0.9, 10), GOLD, [0, 7.6, 0]); b.add(sph(0.26, 12, 10), GOLD, [0, 8.1, 0]);
  b.add(box(2.1, 2.9, 0.4), 0x1f2a30, [0, 2.1, 2.62]);
  const root = b.mesh({ brick: true, graze: true });
  const doors = [-1, 1].map((s) => {
    const d = new Builder(); d.add(box(1.0, 2.8, 0.2), [0x23566a, 0x34788c]); d.add(box(0.9, 0.08, 0.24), GOLD, [0, 1.1, 0]); d.add(box(0.9, 0.08, 0.24), GOLD, [0, -1.1, 0]);
    const m = at(d.mesh(), s * 0.5, 2.1, 2.86); root.add(m); return m;
  });
  const locks = SIGILS.map((s, i) => {
    const a = PI / 2 + i * PI * 2 / 3;
    const m = at(new THREE.Mesh(cyl(0.2, 0.2, 0.12, 18).rotateX(PI / 2), toon({ color: 0x56646b, fresh: true })), Math.cos(a) * 0.42, 2.35 + Math.sin(a) * 0.42, 3.0); root.add(m); return m;
  });
  const ring = at(shadowed(new THREE.Mesh(torus(0.66, 0.06, 8, 30), toon({ color: GOLD }))), 0, 2.35, 2.99); root.add(ring);
  // What the doors hide: one glowing page, floating in warm light.
  const page = at(new THREE.Group(), 0, 2.5, 3.0), sheet = canvasTexture(256, 340, (g) => {
    g.fillStyle = '#fff6dc'; g.fillRect(0, 0, 256, 340); g.strokeStyle = '#c99a3a'; g.lineWidth = 7; g.strokeRect(13, 13, 230, 314);
    SIGILS.forEach((s, i) => { const a = -PI / 2 + i * PI * 2 / 3; g.fillStyle = new THREE.Color(s.color).getStyle(); g.beginPath(); g.arc(128 + Math.cos(a) * 24, 82 + Math.sin(a) * 24, 17, 0, PI * 2); g.fill(); });
    g.fillStyle = '#6d5a3c'; for (let i = 0; i < 8; i++) g.fillRect(40, 146 + i * 20, i % 4 === 3 ? 104 : 176, 7);
  });
  page.add(at(halo(0xffd890, 3.4, 0.85), 0, 0, -0.02), new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), new THREE.MeshBasicMaterial({ map: sheet, side: THREE.DoubleSide })));
  page.visible = false; root.add(page);
  root.userData = { doors, locks, ring, page };
  return root;
}

export function stele(glyph, color = '#e9fff2') {
  const b = new Builder();
  b.add(box(1.7, 1.1, 1.0), 0x8c8a80, [0, -0.275, 0]); b.add(box(1.3, 2.1, 0.42), [0x9a988c, 0xc0bdae], [0, 1.25, 0]);
  b.add(cyl(0.65, 0.65, 0.4, 20), 0xc0bdae, [0, 2.3, 0], [PI / 2, 0, 0]);
  // A raised border around the face, and stones settled against the foot.
  for (const s of [-1, 1]) b.add(box(0.1, 1.95, 0.1), 0xcfccbd, [s * 0.55, 1.35, 0.21]); b.add(box(1.2, 0.1, 0.1), 0xcfccbd, [0, 0.42, 0.21]); b.add(torus(0.55, 0.055, 6, 24, PI), 0xcfccbd, [0, 2.31, 0.2]);
  b.add(box(1.46, 0.14, 0.58), 0xa8a598, [0, 0.33, 0]);
  const R = rng(glyph.length * 9 + 4); boulder(b, R, 0.27, 0.75, [-0.68, 0.24, 0.42]); boulder(b, R, 0.19, 0.8, [0.66, 0.22, 0.45]); boulder(b, R, 0.12, 0.8, [0.42, 0.2, 0.55]);
  const m = b.mesh({ cutout: true, stone: true });
  const f = at(new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), seeThrough(new THREE.MeshBasicMaterial({ map: label(glyph, { w: 256, h: 256, font: '700 112px Almendra, serif', color, edge: '#4a4638' }), transparent: true }))), 0, 1.75, 0.22);
  m.add(f);
  return m;
}

export function crystal(glyph, color = 0x8ff0c4) {
  const b = new Builder();
  b.add(cyl(0.6, 0.78, 0.5, 8), 0x8c8a80, [0, 0.2, 0]); b.add(cyl(0.4, 0.5, 0.6, 8), 0xaaa798, [0, 0.7, 0]);
  const root = b.mesh();
  const mat = toon({ color: 0x6b7a82, emissive: color, glow: 0.08, rim: 0.9, fresh: true });
  const c = at(shadowed(new THREE.Mesh(octa(0.5), mat)), 0, 1.75, 0); c.scale.set(0.75, 1.15, 0.75);
  const h = at(halo(color, 3, 0), 0, 1.75, 0);
  root.add(c, h);
  if (glyph) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTexture(128, 128, (g) => { g.fillStyle = '#1d3440'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.strokeStyle = '#8ff0c4'; g.lineWidth = 6; g.stroke(); g.fillStyle = '#fff'; g.font = '700 80px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, 64, 68); }), transparent: true, depthWrite: false }));
    s.position.y = 3.0; s.scale.setScalar(1.15); root.add(s);
  }
  const lit = (on) => { mat.color.set(on ? color : 0x6b7a82); mat.emissiveIntensity = on ? 0.6 : 0.08; h.material.opacity = on ? 0.7 : 0; };
  root.userData = { crystal: c, lit };
  return root;
}

export function relay() {
  const root = new THREE.Group();
  const ring = at(shadowed(new THREE.Mesh(torus(1.15, 0.09, 8, 32), toon({ color: 0x8ca0aa, emissive: 0x4fb4e8, glow: 0.05, fresh: true }))), 0, 1.4, 0);
  const b = new Builder(); b.add(cyl(0.5, 0.65, 0.35, 10), 0x8c8a80, [0, 0.1, 0]);
  const h = at(halo(0x4fc3ff, 3.6, 0), 0, 1.4, 0);
  root.add(ring, b.mesh(), h);
  root.userData = { ring, state(s) { const k = [0.05, 0.9, 0.5][s]; ring.material.emissive.set(s === 2 ? 0x59d38a : 0x4fb4e8); ring.material.emissiveIntensity = k; h.material.color.set(s === 2 ? 0x59d38a : 0x4fc3ff); h.material.opacity = [0, 0.8, 0.35][s]; } };
  return root;
}

export function bell() {
  const b = new Builder();
  for (const s of [-1, 1]) b.add(cyl(0.11, 0.14, 2.6, 8), WOOD, [s * 0.85, 1.3, 0]);
  b.add(box(2.3, 0.2, 0.24), WOOD, [0, 2.6, 0]); b.add(cone(0.35, 0.5, 4), CORAL, [0, 2.95, 0], [0, PI / 4, 0], [3.6, 1, 0.8]);
  const root = b.mesh({ grain: true });
  const c = new Builder(); c.add(cyl(0.2, 0.48, 0.75, 18), [0xc98f2c, 0xf5d06f], [0, -0.55, 0]); c.add(sph(0.2, 12, 8), 0xf5d06f, [0, -0.18, 0]); c.add(torus(0.48, 0.05, 6, 20), GOLD, [0, -0.92, 0], [PI / 2, 0, 0]); c.add(sph(0.1, 8, 6), INK, [0, -1.0, 0]);
  const swing = at(c.mesh(), 0, 2.5, 0); root.add(swing); root.userData.swing = swing;
  return root;
}

export function pedestal(color = 0x8c8a80) {
  const b = new Builder();
  b.add(cyl(0.95, 1.1, 0.35, 12), color, [0, 0.12, 0]); b.add(cyl(0.7, 0.8, 0.75, 12), [color, 0xc0bdae], [0, 0.6, 0]); b.add(cyl(0.9, 0.75, 0.18, 12), 0xc0bdae, [0, 1.05, 0]);
  return b.mesh({ brick: true, graze: true });
}

export function shed() { // the garage for Pulse
  const b = new Builder();
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.add(box(0.28, 3.5, 0.28), WOOD, [x * 2, 1.15, z * 2]);
  b.add(box(4.2, 3.2, 0.16), [0xa8744a, 0xb98556], [0, 1.1, -2]); for (const x of [-1, 1]) b.add(box(0.16, 3.2, 4), [0xa8744a, 0xb98556], [x * 2, 1.1, 0]);
  roofGable(b, 5, 4.4, 1.3, TEAL, 2.8);
  return b.mesh({ cutout: true, grain: 'planks', tiles: true });
}
export function cart() {
  const b = new Builder();
  b.add(box(1.4, 0.14, 2.1), WOOD, [0, 0.65, 0]);
  for (const s of [-1, 1]) { b.add(box(0.1, 0.45, 2.1), 0x9a6238, [s * 0.7, 0.9, 0]); for (const z of [-0.6, 0.6]) { b.add(torus(0.4, 0.06, 6, 18), INK, [s * 0.86, 0.42, z], [0, PI / 2, 0]); for (let i = 0; i < 3; i++) b.add(box(0.05, 0.76, 0.05), WOOD, [s * 0.86, 0.42, z], [i * PI / 3, 0, 0]); } }
  b.add(box(1.3, 0.45, 0.1), 0x9a6238, [0, 0.9, -1]);
  for (const [x, z, c] of [[-0.3, -0.4, 0xf08a3c], [0.3, -0.5, 0xf08a3c], [0, 0.1, 0x9ccc58], [-0.3, 0.5, 0xf08a3c], [0.35, 0.4, 0x9ccc58]]) b.add(sph(0.29, 10, 8), c, [x, 0.92, z], [0, 0, 0], [1, 0.85, 1]);
  return b.mesh({ grain: true });
}

export function milestone(text, i) {
  const b = new Builder(), h = 1.1 + i * 0.35;
  b.add(box(1.2, 1, 0.7), 0x8c8a80, [0, -0.295, 0]); b.add(box(0.95, h, 0.4), [0xb0a999, 0xd8d1c0], [0, h / 2 + 0.2, 0]); b.add(cyl(0.475, 0.475, 0.38, 18), 0xd8d1c0, [0, h + 0.2, 0], [PI / 2, 0, 0]);
  const m = b.mesh({ cutout: true, stone: true });
  const sign = at(new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), seeThrough(new THREE.MeshBasicMaterial({ map: label(text, { w: 384, h: 256, font: '700 112px Almendra, serif', color: '#fff' }), transparent: true }))), 0, h - 0.02, 0.21);
  const ink = new THREE.Color(0x3a4a52), pale = new THREE.Color(0xf6ecd2); sign.onBeforeRender = () => sign.material.color.lerpColors(ink, pale, U.uNight.value); // dark on the bright stone, pale at night
  m.add(sign);
  return m;
}

export function arcade() { // a sea-worn game cabinet for RetroSync
  const b = new Builder();
  b.add(box(2.2, 3.6, 1.5), [0x4b3f94, 0x6e5fc4], [0, 1.6, -0.2], [-0.05, 0, 0.06]); b.add(box(2.4, 0.7, 1.7), CORAL, [-0.18, 3.45, -0.15], [-0.05, 0, 0.06]);
  b.add(box(2.1, 0.25, 0.9), 0x35305f, [0, 1.35, 0.8], [0.25, 0, 0.06]); b.add(cyl(0.05, 0.05, 0.35, 6), INK, [-0.5, 1.6, 0.85]); b.add(sph(0.13, 10, 8), CORAL, [-0.5, 1.8, 0.85]);
  for (const [x, c] of [[0.2, GOLD], [0.5, 0x59d38a]]) b.add(cyl(0.1, 0.1, 0.1, 12), c, [x, 1.53, 0.85]);
  b.add(blob(0.5, 1, 0.5, 2, 0.6), 0x6fae48, [-0.9, 0.2, 0.7]); b.add(blob(0.4, 1, 0.5, 9, 0.6), 0x5a9a42, [1, 0.2, 0.3]);
  const m = b.mesh({ cutout: true });
  const c = document.createElement('canvas'); c.width = 64; c.height = 48;
  const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
  const s = at(new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.25), seeThrough(new THREE.MeshBasicMaterial({ map: tex }))), -0.06, 2.4, 0.6); s.rotation.set(-0.05, 0, 0.06); m.add(s);
  const g = c.getContext('2d'), cols = ['#59d38a', '#f2bd45', '#f0705a', '#4fb4e8'];
  // A tiny attract mode: marching bugs and a paddle.
  m.userData.tick = (t) => {
    g.fillStyle = '#10142c'; g.fillRect(0, 0, 64, 48);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) { g.fillStyle = cols[j]; const x = 6 + i * 9 + Math.round(Math.sin(t * 1.5) * 4), y = 5 + j * 7; g.fillRect(x, y, 5, 2); g.fillRect(x + ((t * 3 | 0) % 2), y + 2, 1, 2); g.fillRect(x + 4 - ((t * 3 | 0) % 2), y + 2, 1, 2); }
    g.fillStyle = '#fff'; g.fillRect(26 + Math.round(Math.sin(t * 0.9) * 18), 42, 11, 2); g.fillRect(31 + Math.round(Math.sin(t * 0.9) * 18), 40 - ((t * 26) % 34 | 0), 1, 3);
    tex.needsUpdate = true;
  };
  return m;
}

export function postbox() {
  const b = new Builder();
  b.add(cyl(0.13, 0.17, 1.1, 8), WOOD, [0, 0.55, 0]); b.add(box(0.95, 0.5, 0.6), CORAL, [0, 1.3, 0]);
  b.add(new THREE.CylinderGeometry(0.3, 0.3, 0.95, 16, 1, false, 0, PI), CORAL, [0, 1.55, 0], [0, 0, PI / 2]);
  b.add(box(0.5, 0.06, 0.02), INK, [0, 1.45, 0.305]); b.add(box(0.05, 0.4, 0.05), GOLD, [0.52, 1.7, 0]); b.add(box(0.05, 0.16, 0.24), GOLD, [0.52, 1.85, 0.1]);
  return b.mesh({ grain: true });
}

export function signpost(text) {
  const b = new Builder(); b.add(cyl(0.07, 0.09, 1.5, 7), WOOD, [0, 0.7, 0]); b.add(box(1.5, 0.62, 0.1), [0x9a6238, 0xb57a4a], [0, 1.35, 0.05]);
  const m = b.mesh({ grain: true });
  m.add(at(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.58), new THREE.MeshBasicMaterial({ map: label(text, { w: 320, h: 128, font: '700 50px Almendra, serif', color: '#fff3d6' }), transparent: true })), 0, 1.35, 0.105));
  return m;
}

export function lantern() {
  const b = new Builder(); b.add(cyl(0.06, 0.09, 2.3, 7), IRON, [0, 1.1, 0]); b.add(cyl(0.13, 0.17, 0.3, 7), IRON, [0, 0.1, 0]); b.add(box(0.7, 0.07, 0.07), IRON, [0.25, 2.25, 0]); b.add(box(0.05, 0.42, 0.05), IRON, [0.17, 2.1, 0], [0, 0, -0.75]); b.add(cone(0.24, 0.2, 4), IRON, [0.5, 2.1, 0], [0, PI / 4, 0]); b.add(box(0.26, 0.05, 0.26), IRON, [0.5, 1.68, 0]);
  const m = b.mesh(); m.add(at(new THREE.Mesh(box(0.2, 0.3, 0.2), windowMat), 0.5, 1.86, 0));
  const h = at(halo(0xffc35a, 4, 0), 0.5, 1.86, 0); m.add(h); m.userData.halo = h;
  return m;
}

export function pot() {
  const b = new Builder(); b.add(sph(0.3, 14, 10), [0xb5643c, 0xd98855], [0, 0.32, 0], [0, 0, 0], [1, 1.05, 1]); b.add(cyl(0.2, 0.16, 0.16, 14), 0xd98855, [0, 0.66, 0]); b.add(cyl(0.24, 0.22, 0.06, 14), 0xb5643c, [0, 0.75, 0]); b.add(torus(0.3, 0.025, 6, 20), CREAM, [0, 0.36, 0], [PI / 2, 0, 0]);
  return b.mesh();
}

export function bridge(a, bEnd) {
  const L = Math.hypot(bEnd[0] - a[0], bEnd[1] - a[1]), b = new Builder(), n = Math.round(L / 0.5);
  const y = (t) => Math.sin(t * PI) * 0.7;
  for (let i = 0; i <= n; i++) b.add(box(2.9, 0.12, 0.42), i % 2 ? 0xa8744a : 0x96653f, [0, y(i / n) - 0.06, (i / n - 0.5) * L], [0, (i * 7 % 5 - 2) * 0.012, 0]);
  for (const s of [-1, 1]) for (let i = 0; i <= 8; i++) {
    b.add(cyl(0.09, 0.11, 3, 7), WOOD, [s * 1.4, y(i / 8) - 0.55, (i / 8 - 0.5) * L]);
    if (i < 8) b.add(cyl(0.035, 0.035, L / 8, 5), 0xe3c488, [s * 1.4, (y(i / 8) + y((i + 1) / 8)) / 2 + 0.75, ((i + 0.5) / 8 - 0.5) * L], [PI / 2 - Math.atan2(y((i + 1) / 8) - y(i / 8), L / 8), 0, 0]);
  }
  return b.mesh({ grain: true });
}

export const fencePiece = () => { const b = new Builder(); for (const x of [-0.75, 0.75]) b.add(box(0.14, 0.95, 0.14), WOOD, [x, 0.45, 0]); for (const y of [0.38, 0.7]) b.add(box(1.7, 0.11, 0.07), 0xa8744a, [0, y, 0]); return b.geometry(); };

/* ---------- foliage (instanced geometry) ---------- */
// A clump of leaves (or needles, or petals) for one foliage card.
export function leafTexture(kind) {
  const R = rng(kind.length * 7 + 3);
  return canvasTexture(128, 128, (g) => {
    const n = kind === 'needle' ? 46 : kind === 'petal' ? 21 : 30;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * (kind === 'needle' ? 30 : 42), v = 205 + (i / n) * 50 | 0;
      g.save(); g.translate(64 + Math.cos(a) * d, 64 + Math.sin(a) * d); g.rotate(a + (R() - 0.5) * 1.5);
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath();
      if (kind === 'needle') g.ellipse(9, 0, 23, 3.6, 0, 0, 6.29); else if (kind === 'petal') {
        // A five-petalled blossom, over a darker one that sets it off from its neighbours.
        const s = 0.85 + R() * 0.35, five = (q, tone) => { g.fillStyle = tone; for (let p = 0; p < 5; p++) { g.beginPath(); g.ellipse(Math.cos(p * 1.2566) * 8.4 * s, Math.sin(p * 1.2566) * 8.4 * s, 7.6 * s * q, 5.6 * s * q, p * 1.2566, 0, 6.29); g.fill(); } };
        five(1.18, `rgb(${v - 46},${v - 70},${v - 58})`); five(1, `rgb(${v},${v},${v})`); g.fillStyle = `rgb(${v - 40},${v - 105},${v - 95})`; g.beginPath(); g.arc(0, 0, 2.9 * s, 0, 6.29);
      }
      else { g.moveTo(-15, 0); g.quadraticCurveTo(0, -13, 19, 0); g.quadraticCurveTo(0, 13, -15, 0); }
      g.fill(); g.restore();
    }
  });
}

// Scatters leaf cards over the surface of a set of clumps.
function cards(clumps, size, seed) {
  const R = rng(seed), P = [], N = [], C = [], K = [], UV = [], a = new THREE.Color(), b = new THREE.Color(), c = new THREE.Color();
  for (const k of clumps) for (let i = 0; i < k.n; i++) {
    let x, y, z, nx, ny, nz, t;
    if (k.cone) { t = Math.pow(R(), 0.72); const an = R() * 6.28, r = k.r * t * (0.86 + R() * 0.16); x = Math.cos(an) * r; z = Math.sin(an) * r; y = k.y + k.h * (1 - t); nx = Math.cos(an) * 0.8; nz = Math.sin(an) * 0.8; ny = 0.6; t = 1 - t * 0.85; }
    else { ny = 1 - (i + R()) / k.n * 1.8; const an = i * 2.39996 + R() * 0.9, s = Math.sqrt(1 - ny * ny), r = k.r * (0.82 + R() * 0.24); nx = Math.cos(an) * s; nz = Math.sin(an) * s; x = k.x + nx * r; y = k.y + ny * r * 0.86; z = k.z + nz * r; t = (ny + 1) / 2; }
    a.set(k.c[0]); b.set(k.c[1]); c.lerpColors(a, b, Math.min(1, Math.max(0, t * 1.05 + (R() - 0.5) * 0.35)));
    const s = size * (0.75 + R() * 0.5), rot = R() * 6.28;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { P.push(x, y, z); N.push(nx, ny, nz); C.push(c.r, c.g, c.b); K.push((u - 0.5) * s, (v - 0.5) * s, rot); UV.push(u, v); }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, d, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['corner', K, 3], ['uv', UV, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(d, s));
  return g;
}
const OAK = [[0x3f8f3c, 0xa6d85c], [0x35803a, 0x8fcb52]], PINK = [[0xdc7a99, 0xffd0da], [0xcf6a8b, 0xfbbccb]];
const crown = (c, q) => [{ x: 0, y: 3.2, z: 0, r: 1.42, n: 78 * q, c: c[0] }, { x: 1.05, y: 2.7, z: 0.35, r: 0.92, n: 36 * q, c: c[1] }, { x: -0.95, y: 2.75, z: -0.25, r: 0.88, n: 34 * q, c: c[1] }, { x: -0.1, y: 2.75, z: 1.0, r: 0.78, n: 28 * q, c: c[0] }, { x: 0.15, y: 2.7, z: -1.0, r: 0.75, n: 26 * q, c: c[1] }];
export function leafGeo(kind, q = 1) {
  if (kind === 'pine') return cards([0, 1, 2, 3].map((i) => ({ cone: true, r: 1.6 - i * 0.33, h: 1.55, y: 0.95 + i * 0.95, n: (92 - i * 17) * q, c: [0x1f6650, 0x62b47a] })), 0.62, 5);
  if (kind === 'bush') return cards([{ x: 0, y: 0.36, z: 0, r: 0.5, n: 26 * q, c: OAK[1] }, { x: 0.42, y: 0.26, z: 0.15, r: 0.33, n: 14 * q, c: OAK[0] }], 0.42, 8);
  return cards(crown(kind === 'blossom' ? PINK : OAK, q), 0.8, kind === 'blossom' ? 3 : 2);
}
export function treeGeo(kind) {
  const b = new Builder();
  if (kind === 'pine') {
    b.add(cyl(0.05, 0.26, 4.2, 8), 0x6b4a34, [0, 1.95, 0]);
    for (let i = 0; i < 4; i++) b.add(cone(1.02 - i * 0.22, 1.5, 20), [0x1f6650, 0x3d8f66], [0, 1.7 + i * 0.95, 0], [0, i, 0]);
  } else if (kind === 'palm') {
    for (let i = 0; i < 6; i++) b.add(cyl(0.13, 0.17, 0.72, 8), i % 2 ? 0xa57c50 : 0x94693f, [i * i * 0.035, 0.3 + i * 0.66, 0], [0, 0, -0.07 * i]);
    for (let i = 0; i < 7; i++) { b.at([0.95, 4.15, 0], [0, i / 7 * 6.28, 0]); b.add(sph(0.5, 8, 6), [0x3f9a4c, 0x8fcf5a], [0.95, -0.1, 0], [0, 0, -0.45], [1.9, 0.13, 0.55]); }
    b.at(); for (let i = 0; i < 3; i++) b.add(sph(0.15, 8, 6), 0x7a4b2c, [0.95 + Math.cos(i * 2.1) * 0.2, 3.95, Math.sin(i * 2.1) * 0.2]);
  } else {
    const c = kind === 'blossom' ? [0xa94f76, 0xd07898] : [0x24582e, 0x357536];
    b.add(cyl(0.15, 0.34, 2.8, 9), 0x7d5638, [0, 1.3, 0]); b.add(cyl(0.09, 0.14, 1.0, 7), 0x7d5638, [0.4, 1.85, 0], [0, 0, -0.8]);
    for (const k of crown([[c, c], [c, c]], 1)) b.add(sph(k.r * 0.54, 12, 8), c, [k.x, k.y, k.z], [0, 0, 0], [1, 0.85, 1]);
  }
  return b.geometry();
}
export function bushGeo() { const b = new Builder(); b.add(sph(0.34, 8, 6), [0x2c6e34, 0x5fa544], [0, 0.32, 0]); b.add(sph(0.2, 8, 6), [0x2c6e34, 0x5fa544], [0.42, 0.22, 0.15]); return b.geometry(); }
// A boulder split along flat planes, with its edges worn pale. On land moss settles on top; at sea the foot is dark and wet.
function boulder(b, R, r, squash, at, sea) {
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), n = 17, P = [];
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, a = i * 2.39996 + R() * 0.7, s = Math.sqrt(1 - y * y); P.push({ n: V3(Math.cos(a) * s, y + (R() - 0.5) * 0.3, Math.sin(a) * s).normalize(), h: r * (0.78 + R() * 0.2) }); }
  const c = new THREE.Color(), lo = new THREE.Color(sea ? 0x4d4f58 : 0x7c736e), hi = new THREE.Color(sea ? 0xa39f9c : 0xb9afa3), moss = new THREE.Color(0x7fb04a), pale = new THREE.Color(0xd9d0c2), nn = V3(), up = V3(0, 1, 0);
  const tri = (vs, ns, cs) => { for (let i = 0; i < 3; i++) { b.pos.push(vs[i].x + at[0], vs[i].y * squash + at[1], vs[i].z + at[2]); nn.copy(ns[i]); nn.y /= squash; nn.normalize(); b.nor.push(nn.x, nn.y, nn.z); b.col.push(cs[i].r, cs[i].g, cs[i].b); } };
  for (const p of P) {
    const u = V3().crossVectors(Math.abs(p.n.y) > 0.9 ? V3(1, 0, 0) : up, p.n).normalize(), w = V3().crossVectors(p.n, u), o = p.n.clone().multiplyScalar(p.h);
    let f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => o.clone().addScaledVector(u, x * r * 3).addScaledVector(w, y * r * 3));
    for (const q of P) { // keep the part of the face behind every other plane
      if (q === p) continue; const g = [];
      f.forEach((v, i) => { const t = f[(i + 1) % f.length], d = v.dot(q.n) - q.h, e = t.dot(q.n) - q.h; if (d <= 0) g.push(v); if (d * e < 0) g.push(v.clone().lerp(t, d / (d - e))); });
      f = g; if (f.length < 3) break;
    }
    if (f.length < 3) continue;
    const mid = f.reduce((s, v) => s.add(v), V3()).divideScalar(f.length), tone = (R() - 0.5) * 0.24, green = !sea && p.n.y > 0.72;
    const shade = (v) => { const k = Math.min(1, Math.max(0, v.y / r * 0.5 + 0.5)); return new THREE.Color().lerpColors(lo, hi, sea ? smooth(0.42, 0.72, k + tone * 0.4) : k + tone).lerp(moss, green ? 0.85 : 0); };
    const inner = f.map((v) => { const d = V3().subVectors(mid, v), l = d.length(); return v.clone().addScaledVector(d, Math.min(0.4, r * 0.055 / l)); }), worn = f.map((v) => v.clone().normalize().lerp(p.n, 0.4).normalize());
    f.forEach((v, i) => {
      const j = (i + 1) % f.length, a = shade(inner[i]), d = shade(inner[j]), rim = (x) => c.copy(shade(x)).lerp(pale, green ? 0.15 : sea ? 0.22 : 0.45).clone(), ea = rim(v), eb = rim(f[j]);
      tri([mid, inner[i], inner[j]], [p.n, p.n, p.n], [shade(mid), a, d]);
      tri([inner[i], v, f[j]], [p.n, worn[i], worn[j]], [a, ea, eb]); tri([inner[i], f[j], inner[j]], [p.n, worn[j], p.n], [a, eb, d]);
    });
  }
}
export function rockGeo(sea) {
  const b = new Builder(), R = rng(sea ? 12 : 5);
  boulder(b, R, 0.86, 0.78, [0, 0.3, 0], sea); boulder(b, R, 0.36, 0.8, [0.62, 0.08, 0.42], sea); boulder(b, R, 0.24, 0.8, [-0.5, 0.02, 0.62], sea);
  return b.geometry();
}
export function flowerGeo() {
  const b = new Builder();
  for (let k = 0; k < 4; k++) { const x = Math.cos(k * 1.9) * 0.22, z = Math.sin(k * 1.9) * 0.22, h = 0.34 + k * 0.05; b.add(cyl(0.012, 0.016, h + 0.1, 4), [0x3a7f38, 0x5fa544], [x, h / 2 - 0.05, z]); for (const s of [-1, 1]) b.add(cone(0.035, 0.17, 3), [0x4a9440, 0x7cbf52], [x + s * 0.055, h * 0.3 + s * 0.03, z], [0, k, s * -0.85], [1, 1, 0.35]); for (let i = 0; i < 5; i++) b.add(sph(0.045, 5, 3), 0xffffff, [x + Math.cos(i * 1.257) * 0.055, h, z + Math.sin(i * 1.257) * 0.055], [0, 0, 0], [1, 0.5, 1]); b.add(sph(0.035, 5, 4), 0xf7c531, [x, h + 0.02, z]); }
  return b.geometry();
}
