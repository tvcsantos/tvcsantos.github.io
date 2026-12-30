// Everything with a shape: the hero, the bugs, blocks, props and vehicles.

import {
  BoxGeometry, CapsuleGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  ExtrudeGeometry, Group, IcosahedronGeometry, InstancedMesh, LatheGeometry, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, Object3D, OctahedronGeometry, PlaneGeometry,
  RoundedBoxGeometry, Shape, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry,
  Vector2, AdditiveBlending,
} from './lib/three.min.js';
import * as tex from './textures.js';

/* ---------- Helpers ---------- */

const mats = new Map();
export function mat(color, opts = {}) {
  const id = color + JSON.stringify(opts);
  if (!mats.has(id)) mats.set(id, new MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, ...opts }));
  return mats.get(id);
}

const geos = new Map();
const geo = (id, make) => {
  if (!geos.has(id)) geos.set(id, make());
  return geos.get(id);
};

// Two shapes as one, so that instances can share it.
function join(a, b) {
  [a, b] = [a, b].map((g) => (g.index ? g.toNonIndexed() : g));
  for (const [name, old] of Object.entries(a.attributes)) {
    const all = new Float32Array([...old.array, ...b.attributes[name].array]);
    a.setAttribute(name, new old.constructor(all, old.itemSize));
  }
  a.clearGroups();
  return a;
}

export const rbox = (w, h, d, r = 0.08) => geo(`r${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, r));
export const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new BoxGeometry(w, h, d));
export const ball = (r, n = 20) => geo(`s${r},${n}`, () => new SphereGeometry(r, n, Math.ceil(n * 0.7)));
export const cyl = (a, b, h, n = 20) => geo(`c${a},${b},${h},${n}`, () => new CylinderGeometry(a, b, h, n));
export const cone = (r, h, n = 20) => geo(`k${r},${h},${n}`, () => new ConeGeometry(r, h, n));
export const pillGeo = (r, l) => geo(`p${r},${l}`, () => new CapsuleGeometry(r, l, 6, 14));
export const ring = (r, t, arc = Math.PI * 2) => geo(`t${r},${t},${arc}`, () => new TorusGeometry(r, t, 10, 32, arc));
// A pitched roof with its ridge running left to right.
export const gable = () => geo('gable', () => {
  const g = new CylinderGeometry(0.72, 0.72, 1.35, 3);
  g.rotateY(Math.PI / 6);
  g.rotateZ(Math.PI / 2);
  g.rotateX(-Math.PI / 2);
  g.scale(1, 0.62, 1);
  return g;
});
export const plane = (w, h) => geo(`q${w},${h}`, () => new PlaneGeometry(w, h));

export function mesh(geometry, material, x = 0, y = 0, z = 0, parent = null, shadow = true) {
  const m = new Mesh(geometry, typeof material === 'string' ? mat(material) : material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  parent?.add(m);
  return m;
}

const dummy = new Object3D();
export function place(inst, i, x, y, z, s = 1, ry = 0, rz = 0) {
  dummy.position.set(x, y, z);
  if (Array.isArray(s)) dummy.scale.set(...s); else dummy.scale.setScalar(s);
  dummy.rotation.set(0, ry, rz);
  dummy.updateMatrix();
  inst.setMatrixAt(i, dummy.matrix);
}

// items: { p: [x, y, z], s, ry, rz, c }
export function scatter(geometry, material, items, parent, shadow = true) {
  if (!items.length) return null;
  const inst = new InstancedMesh(geometry, typeof material === 'string' ? mat(material) : material, items.length);
  const color = new Color();
  items.forEach((it, i) => {
    place(inst, i, ...it.p, it.s ?? 1, it.ry, it.rz);
    if (it.c) inst.setColorAt(i, color.set(it.c));
  });
  inst.castShadow = shadow;
  inst.receiveShadow = shadow;
  inst.frustumCulled = false;
  parent?.add(inst);
  return inst;
}

export function halo(color, size, x, y, z, parent, opacity = 0.6) {
  const s = new Sprite(new SpriteMaterial({ map: tex.glow(), color, opacity, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size);
  s.position.set(x, y, z);
  parent.add(s);
  return s;
}

/* ---------- Hero ---------- */

const SKIN = '#eeb48f';
const HAIR = '#2c221f';
const SWEATER = '#b4bac6';
const NAVY = '#27365c';
const CORAL = '#f0594a';

export function hero() {
  const root = new Group();
  const pose = new Group();
  root.add(pose);
  const own = [];
  const m = (color, opts) => {
    const material = new MeshStandardMaterial({ color, roughness: 0.6, ...opts });
    own.push(material);
    return material;
  };
  const skin = m(SKIN);
  const hair = m(HAIR, { roughness: 0.75 });
  const knit = m(SWEATER, { roughness: 0.9 });
  const navy = m(NAVY, { roughness: 0.8 });
  const coral = m(CORAL, { roughness: 0.45 });
  const white = m('#fbfbfb');
  const dark = m('#1b1a20', { roughness: 0.25 });

  // Body
  const torso = new Group();
  torso.position.y = 0.36;
  pose.add(torso);
  const belly = mesh(pillGeo(0.235, 0.16), knit, 0, 0.22, 0, torso);
  belly.scale.set(1.05, 1, 0.9);
  const hem = mesh(ring(0.215, 0.04), knit, 0, 0.06, 0, torso);
  hem.rotation.x = Math.PI / 2;
  const collar = mesh(ring(0.13, 0.045), navy, 0, 0.42, 0.01, torso);
  collar.rotation.x = Math.PI / 2 - 0.15;
  const pack = mesh(rbox(0.36, 0.4, 0.2, 0.08), coral, 0, 0.24, -0.27, torso);
  mesh(rbox(0.26, 0.16, 0.08, 0.035), coral, 0, -0.08, -0.12, pack);

  // Head
  const head = new Group();
  head.position.y = 0.46;
  torso.add(head);
  const skull = mesh(ball(0.35, 28), skin, 0, 0.27, 0, head);
  skull.scale.set(0.98, 1, 0.95);
  mesh(ball(0.075), skin, -0.345, 0.25, 0, head);
  mesh(ball(0.075), skin, 0.345, 0.25, 0, head);
  mesh(ball(0.06), skin, 0, 0.23, 0.345, head);
  const cap = mesh(geo('hair', () => new SphereGeometry(0.38, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.53)), hair, 0, 0.3, -0.035, head);
  cap.rotation.x = -0.42;
  for (const [x, y, z, r] of [[-0.2, 0.53, 0.2, 0.12], [-0.05, 0.57, 0.23, 0.13], [0.12, 0.55, 0.22, 0.125], [0.24, 0.49, 0.16, 0.1], [0.02, 0.63, 0.06, 0.15]]) {
    mesh(ball(r, 14), hair, x, y, z, head);
  }
  mesh(rbox(0.05, 0.16, 0.12, 0.024), hair, -0.33, 0.33, 0.07, head);
  mesh(rbox(0.05, 0.16, 0.12, 0.024), hair, 0.33, 0.33, 0.07, head);

  // Face: eyes, rectangular glasses, moustache and goatee
  const eyes = [-1, 1].map((s) => {
    const eye = mesh(ball(0.046, 14), dark, s * 0.125, 0.3, 0.318, head, false);
    eye.scale.set(0.85, 1.35, 0.5);
    mesh(ball(0.014, 8), white, 0.012, 0.018, 0.045, eye, false);
    return eye;
  });
  const frame = geo('frame', () => {
    const s = new Shape();
    s.moveTo(-0.1, -0.062); s.lineTo(0.1, -0.062); s.lineTo(0.112, 0.062); s.lineTo(-0.112, 0.062); s.closePath();
    const hole = new Shape();
    hole.moveTo(-0.084, -0.046); hole.lineTo(0.084, -0.046); hole.lineTo(0.094, 0.046); hole.lineTo(-0.094, 0.046); hole.closePath();
    s.holes.push(hole);
    return new ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false });
  });
  const lens = new MeshStandardMaterial({ color: '#dff1ff', transparent: true, opacity: 0.22, roughness: 0.05 });
  for (const s of [-1, 1]) {
    const f = mesh(frame, dark, s * 0.128, 0.3, 0.345, head, false);
    f.rotation.y = s * 0.2;
    mesh(plane(0.18, 0.1), lens, 0, 0, 0.012, f, false);
    const arm = mesh(box(0.014, 0.018, 0.3), dark, s * 0.31, 0.33, 0.17, head, false);
    arm.rotation.y = s * -0.27;
    const brow = mesh(pillGeo(0.017, 0.09), hair, s * 0.13, 0.402, 0.32, head, false);
    brow.rotation.z = Math.PI / 2 + s * -0.12;
    const tache = mesh(pillGeo(0.024, 0.075), hair, s * 0.055, 0.155, 0.328, head, false);
    tache.rotation.z = Math.PI / 2 + s * -0.3;
  }
  mesh(box(0.05, 0.016, 0.016), dark, 0, 0.32, 0.36, head, false);
  const chin = mesh(ball(0.052, 12), hair, 0, 0.012, 0.268, head, false);
  chin.scale.set(1.05, 0.9, 0.6);
  const mouth = mesh(ring(0.045, 0.011, Math.PI), m('#a3493f'), 0, 0.118, 0.325, head, false);
  mouth.rotation.z = Math.PI;

  // Graduation cap, worn once the MSc is in
  const grad = new Group();
  grad.position.set(0, 0.6, -0.02);
  grad.rotation.x = -0.1;
  head.add(grad);
  mesh(cyl(0.27, 0.3, 0.17), navy, 0, 0, 0, grad);
  const top = mesh(rbox(0.72, 0.045, 0.72, 0.02), navy, 0, 0.1, 0, grad);
  top.rotation.y = Math.PI / 4;
  const gold = m('#ffc83d');
  mesh(ball(0.035, 10), gold, 0, 0.135, 0, grad);
  const tassel = new Group();
  tassel.position.set(0.3, 0.12, 0.2);
  grad.add(tassel);
  mesh(cyl(0.012, 0.012, 0.18, 6), gold, 0, -0.09, 0, tassel);
  mesh(cone(0.045, 0.12, 8), gold, 0, -0.22, 0, tassel);

  // Limbs pivot at the shoulder and hip
  const arms = [-1, 1].map((s) => {
    const g = new Group();
    g.position.set(s * 0.255, 0.34, 0);
    torso.add(g);
    mesh(pillGeo(0.078, 0.17), knit, s * 0.02, -0.11, 0, g);
    mesh(ball(0.085, 14), skin, s * 0.02, -0.25, 0, g);
    return g;
  });
  const legs = [-1, 1].map((s) => {
    const g = new Group();
    g.position.set(s * 0.115, 0.4, 0);
    pose.add(g);
    mesh(pillGeo(0.092, 0.13), navy, 0, -0.13, 0, g);
    const shoe = mesh(rbox(0.19, 0.15, 0.32, 0.07), coral, 0, -0.31, 0.05, g);
    mesh(rbox(0.2, 0.05, 0.34, 0.02), white, 0, -0.065, 0, shoe);
    return g;
  });

  let blink = 2;
  let squash = 0;
  let spin = 0;
  let turn = 0;
  let phase = 0;
  let scale = 0.66;
  const tint = new Color();

  return {
    root,
    bounce(v) { squash = v; },
    flip() { spin = Math.PI * 2; },
    // p is the simulated hero; look overrides the way they face
    update(p, state, dt, time) {
      const speed = Math.abs(p.vx);
      const air = !p.grounded && state === 'play';
      const target = p.power > 0 ? 1.02 : 0.66;
      scale += (target - scale) * Math.min(1, dt * 9);
      squash += (0 - squash) * Math.min(1, dt * 12);
      root.scale.set(scale * (1 + squash * 0.7), scale * (1 - squash), scale * (1 + squash * 0.7));
      root.position.set(p.x, p.y, 0);

      const facing = state === 'finished' || state === 'dead' ? 0 : state === 'title' ? 0.42 : p.face * 1.12;
      turn += (facing - turn) * Math.min(1, dt * 16);
      spin = Math.max(0, spin - dt * 15);
      root.rotation.y = turn;

      grad.visible = p.power === 2;
      tassel.rotation.x = Math.max(-1, Math.min(1, p.vy * 0.05)) - speed * 0.05;

      phase += speed * dt * 2.1;
      const swing = Math.min(1, speed / 6);
      const s = Math.sin(phase);
      pose.position.y = 0;
      pose.rotation.set(0, 0, 0);
      torso.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      if (state === 'dead') {
        pose.rotation.z = time * 6;
        arms[0].rotation.set(0, 0, -2.4);
        arms[1].rotation.set(0, 0, 2.4);
        legs[0].rotation.set(0, 0, -0.5);
        legs[1].rotation.set(0, 0, 0.5);
      } else if (state === 'slide') {
        arms[0].rotation.set(-2.6, 0, 0);
        arms[1].rotation.set(-2.2, 0, 0);
        legs[0].rotation.set(-0.9, 0, 0);
        legs[1].rotation.set(-0.5, 0, 0);
      } else if (state === 'finished') {
        const w = Math.sin(time * 9);
        arms[0].rotation.set(0, 0, -2.5 + w * 0.25);
        arms[1].rotation.set(0, 0, 2.5 + w * 0.25);
        legs.forEach((l) => l.rotation.set(0, 0, 0));
        pose.position.y = Math.abs(Math.sin(time * 5)) * 0.18;
      } else if (p.pound && state === 'play') {
        // Tuck and spin once, then drop seat first
        pose.rotation.x = p.pound > 0 ? -(1 - p.pound / 0.2) * Math.PI * 2 : 0;
        pose.position.y = p.pound > 0 ? 0.25 : 0;
        arms[0].rotation.set(-0.5, 0, -1.3);
        arms[1].rotation.set(-0.5, 0, 1.3);
        legs[0].rotation.set(-1.45, 0, 0);
        legs[1].rotation.set(-1.45, 0, 0);
      } else if (air) {
        const up = p.vy > 0;
        arms[0].rotation.set(up ? -2.7 : -0.9, 0, up ? -0.1 : -1.1);
        arms[1].rotation.set(up ? 0.5 : -0.9, 0, up ? 0.3 : 1.1);
        legs[0].rotation.x = up ? -0.95 : -0.35;
        legs[1].rotation.x = up ? 0.55 : 0.35;
        torso.rotation.x = up ? 0.08 : -0.06;
        pose.rotation.x = -spin * -1;
        pose.position.y = spin ? Math.sin((spin / (Math.PI * 2)) * Math.PI) * 0.2 : 0;
      } else if (speed > 0.4) {
        legs[0].rotation.set(s * 1.05 * swing, 0, 0);
        legs[1].rotation.set(-s * 1.05 * swing, 0, 0);
        const fast = speed > 8 ? 0.35 : 0;
        arms[0].rotation.set(-s * 1.1 * swing + fast, 0, -0.18);
        arms[1].rotation.set(s * 1.1 * swing + fast, 0, 0.18);
        pose.position.y = Math.abs(Math.cos(phase)) * 0.07 * swing;
        const skid = p.vx * p.face < 0;
        torso.rotation.x = skid ? -0.35 : 0.14 * swing + fast * 0.35;
        head.rotation.x = skid ? 0.2 : -0.06;
      } else {
        const b = Math.sin(time * 2.4);
        torso.scale.y = 1 + b * 0.012;
        arms[0].rotation.set(b * 0.05, 0, -0.14);
        arms[1].rotation.set(-b * 0.05, 0, 0.14);
        legs.forEach((l) => l.rotation.set(0, 0, 0));
        head.rotation.y = Math.sin(time * 0.7) * 0.18;
        // A wave every few seconds while the title is up
        const wave = state === 'title' ? Math.max(0, Math.min(1, Math.sin(time * 1.1) * 3)) : 0;
        if (wave) arms[1].rotation.set(0, 0, 0.14 + wave * (2.25 + Math.sin(time * 11) * 0.3));
      }

      blink -= dt;
      if (blink < -0.12) blink = 1.6 + Math.random() * 3;
      for (const e of eyes) e.scale.y = blink < 0 ? 0.15 : 1.35;

      root.visible = !(p.safe > 0 && state === 'play' && Math.floor(time * 16) % 2);
      const star = p.star > 0;
      tint.setHSL((time * 1.6) % 1, 1, 0.5);
      const strength = star ? (p.star < 2 && Math.floor(time * 8) % 2 ? 0.08 : 0.5) : 0;
      for (const o of own) {
        o.emissive.copy(tint);
        o.emissiveIntensity = strength;
      }
    },
  };
}

/* ---------- Enemies ---------- */

export function bug(kind, accent = '#7a3ff2') {
  const root = new Group();
  const shell = mat({ alias: '#22c7c7', fly: '#ff8a3d', boss: '#e23b3b' }[kind] || accent, { roughness: 0.25 });
  const dark = mat('#231d33', { roughness: 0.4 });
  const white = mat('#ffffff', { roughness: 0.3 });
  const bodyPart = new Group();
  bodyPart.position.y = 0.16;
  root.add(bodyPart);
  const dome = mesh(geo('dome', () => new SphereGeometry(0.46, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2)), shell, 0, 0, 0, bodyPart);
  dome.scale.set(1.06, 1.15, 0.95);
  mesh(cyl(0.48, 0.42, 0.1, 24), dark, 0, -0.02, 0, bodyPart);
  for (const [x, y, z, r] of [[-0.2, 0.38, 0.22, 0.09], [-0.33, 0.2, 0.28, 0.08], [0.02, 0.5, -0.05, 0.1], [-0.2, 0.35, -0.24, 0.09], [0.1, 0.36, 0.33, 0.07]]) {
    mesh(ball(r, 12), dark, x, y, z, bodyPart, false);
  }
  const face = mesh(ball(0.27, 20), dark, 0.36, 0.13, 0, bodyPart);
  for (const z of [-0.12, 0.12]) {
    const eye = mesh(ball(0.095, 14), white, 0.19, 0.09, z, face, false);
    mesh(ball(0.045, 10), dark, 0.07, -0.01, 0, eye, false);
    const lid = mesh(box(0.06, 0.05, 0.2), dark, 0.05, 0.085, 0, eye, false);
    lid.rotation.x = z > 0 ? 0.5 : -0.5;
    const feeler = mesh(cyl(0.013, 0.013, 0.3, 6), dark, 0.1, 0.34, z, face, false);
    feeler.rotation.z = -0.5;
    mesh(ball(0.04, 8), shell, 0, 0.16, 0, feeler, false);
  }
  if (kind === 'boss') {
    // Horns and a crown, so nobody mistakes it for a big ladybird.
    const gold = mat('#ffc83d', { roughness: 0.2, metalness: 0.5, emissive: '#ff9d00', emissiveIntensity: 0.3 });
    const crown = new Group();
    crown.position.set(0.02, 0.55, 0);
    bodyPart.add(crown);
    mesh(cyl(0.2, 0.17, 0.1, 20), gold, 0, 0, 0, crown);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh(cone(0.055, 0.16, 8), gold, Math.cos(a) * 0.16, 0.11, Math.sin(a) * 0.16, crown);
    }
    for (const z of [-0.15, 0.15]) {
      const horn = mesh(cone(0.05, 0.22, 10), mat('#fff3dc'), 0.15, 0.24, z, face);
      horn.rotation.z = -0.7;
      const tooth = mesh(cone(0.03, 0.1, 8), mat('#fff3dc'), 0.22, -0.14, z * 0.6, face, false);
      tooth.rotation.z = Math.PI;
    }
  }
  const legs = [];
  for (let i = 0; i < 3; i++) for (const z of [-1, 1]) {
    const leg = mesh(pillGeo(0.045, 0.12), dark, -0.24 + i * 0.24, 0.08, z * 0.32, root, false);
    legs.push(leg);
  }
  const wings = [];
  if (kind === 'fly') {
    const film = new MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.65, roughness: 0.2 });
    for (const z of [-1, 1]) {
      const g = new Group();
      g.position.set(-0.05, 0.55, z * 0.15);
      const w = mesh(ball(0.3, 14), film, 0, 0.1, z * 0.28, g, false);
      w.scale.set(0.7, 0.12, 1.2);
      bodyPart.add(g);
      wings.push([g, z]);
    }
  }
  let turn = 0;
  let flat = 0;
  let size = 2.5;
  return {
    root,
    update(e, dt, time) {
      root.position.set(e.x, e.y, 0);
      turn += ((e.dir > 0 ? -0.4 : Math.PI + 0.4) - turn) * Math.min(1, dt * 10);
      root.rotation.y = turn;
      const t = time * 13 + e.x0;
      legs.forEach((l, i) => { l.rotation.z = Math.sin(t + i * 2.1) * 0.7; });
      bodyPart.rotation.z = Math.sin(t * 0.5) * 0.06;
      if (kind === 'boss') {
        size += (e.size * 2.5 - size) * Math.min(1, dt * 8);
        const low = e.mode === 'crouch' ? 0.28 : e.mode === 'rest' ? Math.max(0, 0.3 - e.timer) : 0;
        const tall = e.mode === 'leap' ? 1 + Math.min(0.2, Math.abs(e.vy) * 0.012) : 1;
        root.scale.set(size * (1 + low * 0.6), size * (1 - low) * tall, size * (1 + low * 0.6));
        root.visible = !(e.safe > 0 && Math.floor(time * 14) % 2);
        return;
      }
      for (const [w, z] of wings) w.rotation.x = Math.sin(time * 45) * 0.6 * z;
      if (!e.alive) {
        flat = Math.min(1, flat + dt * 14);
        root.scale.set(1 + flat * 0.35, 1 - flat * 0.85, 1 + flat * 0.35);
      }
    },
  };
}

export function monolith() {
  const root = new Group();
  const stone = mat('#7d86a8', { roughness: 0.8 });
  const deep = mat('#4b5272', { roughness: 0.8 });
  const body = new Group();
  body.position.y = 1.2;
  root.add(body);
  mesh(rbox(2.3, 2.4, 1.7, 0.16), stone, 0, 0, 0, body);
  mesh(rbox(2.42, 0.34, 1.82, 0.12), deep, 0, 1.03, 0, body);
  mesh(rbox(2.42, 0.34, 1.82, 0.12), deep, 0, -1.03, 0, body);
  for (const s of [-1, 1]) {
    mesh(rbox(0.6, 0.42, 0.14, 0.06), mat('#fff6d8', { emissive: '#ffcf5a', emissiveIntensity: 0.35 }), s * 0.5, 0.28, 0.83, body, false);
    mesh(ball(0.12), mat('#241d2e'), s * 0.44, 0.24, 0.9, body, false);
    const brow = mesh(rbox(0.8, 0.2, 0.22, 0.07), deep, s * 0.5, 0.55, 0.88, body);
    brow.rotation.z = s * 0.32;
  }
  for (let i = 0; i < 5; i++) mesh(rbox(0.2, 0.24, 0.12, 0.04), mat('#f5f0e4'), -0.46 + i * 0.23, -0.42, 0.85, body, false);
  return {
    root,
    update(e, dt, time) {
      root.position.set(e.x + (e.mode === 'shake' ? Math.sin(time * 70) * 0.06 : 0), e.y, 0);
      if (!e.alive) root.visible = false;
    },
  };
}

/* ---------- Pick-ups ---------- */

export const coinGeo = () => geo('coin', () => {
  const pts = [[0, 0.05], [0.2, 0.05], [0.23, 0.085], [0.31, 0.085], [0.34, 0.05], [0.34, -0.05], [0.31, -0.085], [0.23, -0.085], [0.2, -0.05], [0, -0.05]];
  const g = new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 28);
  g.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  const mark = new RoundedBoxGeometry(0.21, 0.21, 0.17, 2, 0.03);
  mark.rotateZ(Math.PI / 4);
  return join(g, mark);
});
export const coinMat = () => mat('#ffc629', { roughness: 0.22, metalness: 0.45, emissive: '#ff9d00', emissiveIntensity: 0.32 });

// The three medals hidden in every world.
export function medal() {
  const g = new Group();
  const rim = mesh(ring(0.6, 0.1), mat('#ffc629', { roughness: 0.2, metalness: 0.5, emissive: '#ff9d00', emissiveIntensity: 0.35 }), 0, 0, 0, g);
  rim.scale.z = 1.3;
  mesh(cyl(0.58, 0.58, 0.12, 32), mat('#e8503f', { roughness: 0.25, emissive: '#c02a1a', emissiveIntensity: 0.25 }), 0, 0, 0, g).rotation.x = Math.PI / 2;
  const s = starShape(0.42, 0.19);
  const star = geo('medal-star', () => {
    const e = new ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.04, bevelSegments: 2 });
    e.center();
    return e;
  });
  mesh(star, mat('#ffe27a', { roughness: 0.2, metalness: 0.4, emissive: '#ffb300', emissiveIntensity: 0.6 }), 0, 0, 0, g);
  halo('#ffd98a', 3, 0, 0, -0.1, g, 0.4);
  return g;
}

export function checkpoint() {
  const g = new Group();
  const cloth = mesh(rbox(0.85, 0.5, 0.05, 0.02), new MeshStandardMaterial({ color: '#c9cfde', roughness: 0.6 }), 0.47, 0, 0, g);
  const pole = new Group();
  mesh(cyl(0.06, 0.08, 2.4, 12), mat('#ffffff', { roughness: 0.4 }), 0, 1.2, 0, pole);
  mesh(ball(0.13), mat('#ffc83d', { roughness: 0.25, metalness: 0.4 }), 0, 2.45, 0, pole);
  mesh(cyl(0.3, 0.38, 0.16, 20), '#98a1ba', 0, 0.08, 0, pole);
  g.position.y = 0.75;
  pole.add(g);
  return { root: pole, flag: g, cloth };
}

function starShape(outer, inner) {
  const s = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

export const cartridge = (color) => {
  const g = new Group();
  mesh(rbox(0.62, 0.7, 0.14, 0.05), mat('#5b6070'), 0, 0, 0, g);
  mesh(rbox(0.46, 0.36, 0.04, 0.015), mat(color, { roughness: 0.35 }), 0, 0.08, 0.07, g, false);
  mesh(box(0.4, 0.08, 0.1), mat('#3a3d49'), 0, -0.33, 0, g, false);
  return g;
};

export function powerUp(item) {
  const g = new Group();
  if (item === 'star') {
    const star = geo('star', () => {
      const e = new ExtrudeGeometry(starShape(0.42, 0.2), { depth: 0.1, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 4 });
      e.center();
      return e;
    });
    mesh(star, mat('#ffe14a', { emissive: '#ffb300', emissiveIntensity: 0.7, roughness: 0.3 }), 0, 0, 0, g);
    for (const x of [-0.09, 0.09]) mesh(ball(0.04, 10), '#2a2130', x, 0.03, 0.15, g, false).scale.y = 1.8;
  } else if (item === 'cap') {
    mesh(cyl(0.24, 0.27, 0.18), '#27365c', 0, -0.06, 0, g);
    const t = mesh(rbox(0.68, 0.06, 0.68, 0.02), '#27365c', 0, 0.06, 0, g);
    t.rotation.y = Math.PI / 4;
    mesh(cyl(0.015, 0.015, 0.26, 6), '#ffc83d', 0.3, -0.06, 0.2, g);
    mesh(cone(0.06, 0.14, 8), '#ffc83d', 0.3, -0.22, 0.2, g);
  } else if (item === 'degree') {
    const roll = mesh(cyl(0.15, 0.15, 0.72), '#fff7e2', 0, 0, 0, g);
    roll.rotation.z = Math.PI / 2 - 0.25;
    mesh(cyl(0.17, 0.17, 0.12), CORAL, 0, 0, 0, roll);
    mesh(ball(0.08, 12), CORAL, 0, 0, 0.17, g);
  } else {
    mesh(cyl(0.27, 0.21, 0.46), '#ffffff', 0, 0, 0, g);
    mesh(cyl(0.23, 0.23, 0.04), '#5b3520', 0, 0.225, 0, g);
    mesh(ring(0.13, 0.045), '#ffffff', 0.29, 0, 0, g);
    mesh(cyl(0.262, 0.236, 0.14), CORAL, 0, 0, 0, g);
  }
  halo(item === 'star' ? '#ffe27a' : '#fff1c4', 2.2, 0, 0, -0.2, g, 0.55);
  return g;
}

/* ---------- Props ---------- */

export function pipe(w, h, color, horizontal = false) {
  const g = new Group();
  const shell = mat(color, { roughness: 0.28 });
  const inside = mat('#141225', { roughness: 1 });
  const r = w / 2;
  mesh(cyl(r * 0.86, r * 0.86, h, 36), shell, 0, h / 2, 0, g);
  mesh(cyl(r * 1.04, r * 1.04, 0.6, 36), shell, 0, h - 0.3, 0, g);
  const rim = mesh(ring(r * 0.94, r * 0.1), shell, 0, h, 0, g);
  rim.rotation.x = Math.PI / 2;
  const hole = mesh(geo('disc', () => new CircleGeometry(1, 36)), inside, 0, h + 0.01, 0, g, false);
  hole.rotation.x = -Math.PI / 2;
  hole.scale.setScalar(r * 0.88);
  if (horizontal) {
    const outer = new Group();
    g.rotation.z = Math.PI / 2;
    g.position.set(h, r, 0);
    outer.add(g);
    return outer;
  }
  return g;
}

export function sign(title, line, trim, dim = '#ffffff') {
  const g = new Group();
  const wood = mat('#a8693c', { roughness: 0.8 });
  for (const x of [-1.15, 1.15]) mesh(cyl(0.09, 0.11, 2, 10), wood, x, 0.9, -0.1, g);
  mesh(rbox(3.5, 1.9, 0.22, 0.1), mat(trim, { roughness: 0.4 }), 0, 2.15, 0, g);
  const face = mesh(plane(3.2, 1.62), new MeshStandardMaterial({ map: tex.board(title, line), roughness: 1, color: dim }), 0, 2.15, 0.115, g, false);
  face.receiveShadow = true;
  return g;
}

export function van(color, length = 3.4, height = 1.1) {
  const g = new Group();
  const paint = mat(color, { roughness: 0.2, metalness: 0.15 });
  const glass = mat('#27354d', { roughness: 0.08, metalness: 0.3 });
  const tyre = mat('#22232b', { roughness: 0.9 });
  const steel = mat('#dfe4ee', { roughness: 0.25, metalness: 0.6 });
  const s = new Shape();
  const l = length / 2 - 0.08;
  s.moveTo(-l, 0.1);
  s.lineTo(l, 0.1);
  s.lineTo(l, height * 0.5);
  s.quadraticCurveTo(l - 0.05, height * 0.62, l - 0.22, height * 0.66);
  s.lineTo(l - 0.42, height - 0.08);
  s.lineTo(-l + 0.05, height - 0.08);
  s.quadraticCurveTo(-l, height - 0.08, -l, height - 0.25);
  s.closePath();
  const body = geo(`van${length},${height}`, () => {
    const e = new ExtrudeGeometry(s, { depth: 1.3, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.1, bevelSegments: 4, curveSegments: 8 });
    e.translate(0, 0, -0.65);
    return e;
  });
  mesh(body, paint, 0, 0, 0, g);
  const n = 3;
  const span = length - 1.1;
  for (let i = 0; i < n; i++) {
    const w = span / n - 0.1;
    mesh(rbox(w, height * 0.3, 0.05, 0.02), glass, -l + 0.32 + w / 2 + i * (w + 0.1), height * 0.68, 0.76, g, false);
  }
  mesh(rbox(length * 0.94, 0.05, 0.04, 0.015), steel, 0, height * 0.4, 0.77, g, false);
  mesh(rbox(0.1, 0.16, 0.9, 0.04), mat('#fff6d6', { emissive: '#ffe9a8', emissiveIntensity: 1.3 }), l + 0.06, height * 0.4, 0, g, false);
  mesh(rbox(0.08, 0.16, 0.9, 0.03), mat('#ff4a4a', { emissive: '#ff2a2a', emissiveIntensity: 0.9 }), -l - 0.06, height * 0.45, 0, g, false);
  for (const x of [-l + 0.55, l - 0.62]) for (const z of [-0.7, 0.72]) {
    const wheel = mesh(cyl(0.29, 0.29, 0.26, 22), tyre, x, 0.08, z, g);
    wheel.rotation.x = Math.PI / 2;
    mesh(cyl(0.15, 0.15, 0.3, 14), steel, 0, 0, 0, wheel, false);
    const arch = mesh(cyl(0.36, 0.36, 0.02, 22), glass, x, 0.1, z > 0 ? 0.756 : -0.756, g, false);
    arch.rotation.x = Math.PI / 2;
  }
  return g;
}

export function phone() {
  const g = new Group();
  const red = mat('#e8453c', { roughness: 0.22 });
  const cream = mat('#fff3dc');
  const dark = mat('#2a2130');
  const base = mesh(cyl(0.52, 0.92, 0.5, 4), red, 0, 0.25, 0, g);
  base.rotation.y = Math.PI / 4;
  base.scale.z = 0.8;
  const dial = new Group();
  dial.position.set(0, 0.27, 0.47);
  dial.rotation.x = -0.42;
  g.add(dial);
  mesh(cyl(0.21, 0.21, 0.05, 28), cream, 0, 0, 0, dial).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    mesh(ball(0.03, 8), dark, Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0.03, dial, false);
  }
  const handset = new Group();
  handset.position.y = 0.66;
  g.add(handset);
  const grip = mesh(pillGeo(0.1, 1.05), red, 0, 0.04, 0, handset);
  grip.rotation.z = Math.PI / 2;
  for (const x of [-0.68, 0.68]) mesh(cyl(0.2, 0.24, 0.2, 20), red, x, -0.06, 0, handset);
  return { root: g, handset };
}

export function bubble(w, tint) {
  const [fill, ink] = [['#5b8cff', '#ffffff'], ['#ff7d6b', '#ffffff'], ['#2ec4b6', '#ffffff']][tint];
  const g = new Group();
  const m = mat(fill, { roughness: 0.3 });
  mesh(rbox(w, 0.8, 1.7, 0.36), m, 0, 0.4, 0, g);
  const tail = mesh(cone(0.28, 0.6, 16), m, -w / 2 + 0.75, -0.15, 0.3, g);
  tail.rotation.z = Math.PI - 0.35;
  const dots = [-0.42, 0, 0.42].map((x) => mesh(ball(0.12, 14), ink, x, 0.4, 0.8, g, false));
  return { root: g, dots };
}

export function tree(kind, r) {
  const g = new Group();
  if (kind === 'pine') {
    mesh(cyl(0.12, 0.17, 0.9, 10), '#8a5a3a', 0, 0.45, 0, g);
    for (let i = 0; i < 3; i++) mesh(cone(0.95 - i * 0.22, 1.15, 18), ['#2f8f5b', '#38a368', '#46b878'][i], 0, 1.25 + i * 0.62, 0, g);
  } else {
    const [a, b] = kind === 'blossom' ? ['#ff9fb8', '#ffc4d2'] : ['#4fb046', '#74cc57'];
    mesh(cyl(0.13, 0.2, 1.3, 10), '#8a5a3a', 0, 0.65, 0, g);
    mesh(ball(0.85), a, 0, 1.95, 0, g);
    mesh(ball(0.6), b, -0.5, 1.65, 0.25, g);
    mesh(ball(0.62), b, 0.48, 1.8, 0.2, g);
    mesh(ball(0.5), b, 0.05, 2.5, 0.1, g);
  }
  g.scale.setScalar(r);
  return g;
}

export function crystal(color, n = 4, seed = 1) {
  const g = new Group();
  const m = mat(color, { emissive: color, emissiveIntensity: 0.55, roughness: 0.12 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28 + seed;
    const h = 0.7 + ((seed * 7 + i * 13) % 10) * 0.12;
    const c = mesh(geo('gem', () => new OctahedronGeometry(0.3)), m, i ? Math.cos(a) * 0.32 : 0, h * 0.5, i ? Math.sin(a) * 0.32 : 0, g);
    c.scale.set(0.8, h * 2.2, 0.8);
    c.rotation.z = i ? -Math.cos(a) * 0.4 : 0;
  }
  halo(color, 4, 0, 0.7, 0, g, 0.35);
  return g;
}

export function lamp() {
  const g = new Group();
  const steel = mat('#59607c', { roughness: 0.4, metalness: 0.4 });
  mesh(cyl(0.07, 0.1, 5, 10), steel, 0, 2.5, 0, g);
  mesh(rbox(1.2, 0.09, 0.14, 0.04), steel, 0.5, 5, 0, g);
  mesh(rbox(0.6, 0.1, 0.24, 0.04), new MeshBasicMaterial({ color: '#fff0c2' }), 0.8, 4.93, 0, g, false);
  halo('#ffdf9a', 4.5, 0.8, 4.8, 0, g, 0.5);
  return g;
}

export function campus() {
  const g = new Group();
  const wall = mat('#fbf6ea', { roughness: 0.8 });
  const glass = mat('#5fa8cf', { roughness: 0.12 });
  const trim = mat('#e07a4f');
  mesh(rbox(9, 3.6, 3, 0.1), wall, 0, 1.8, 0, g);
  mesh(rbox(3, 5.2, 3.4, 0.1), wall, -2, 2.6, 0.1, g);
  mesh(rbox(9.3, 0.3, 3.3, 0.1), trim, 0, 3.7, 0, g);
  mesh(rbox(3.3, 0.3, 3.7, 0.1), trim, -2, 5.3, 0.1, g);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) mesh(rbox(0.85, 0.9, 0.08, 0.03), glass, 0.4 + i * 1.12, 1 + j * 1.5, 1.52, g, false);
  for (let j = 0; j < 3; j++) mesh(rbox(2.2, 0.8, 0.08, 0.03), glass, -2, 1.7 + j * 1.25, 1.82, g, false);
  mesh(rbox(1.3, 1.1, 0.08, 0.03), trim, -2, 0.5, 1.84, g, false);
  return g;
}

export function castle() {
  const g = new Group();
  const stone = mat('#fdf5e6', { roughness: 0.8 });
  const roof = mat('#e2603f', { roughness: 0.6 });
  const blue = mat('#2f62c9');
  mesh(rbox(6, 4, 4, 0.12), stone, 0, 2, 0, g);
  for (let i = 0; i < 6; i++) mesh(rbox(0.6, 0.6, 0.6, 0.06), stone, -2.6 + i * 1.04, 4.25, 1.7, g);
  mesh(rbox(2.6, 3, 2.6, 0.1), stone, 0, 5.3, -0.4, g);
  const spire = mesh(cone(2.1, 2.4, 4), roof, 0, 8, -0.4, g);
  spire.rotation.y = Math.PI / 4;
  const pennants = [];
  for (const [x, z, h] of [[-3, 1.4, 5.4], [3, 1.4, 5.4], [-3, -1.6, 6.4], [3, -1.6, 6.4]]) {
    mesh(cyl(0.85, 0.95, h, 24), stone, x, h / 2, z, g);
    mesh(cyl(1.02, 0.9, 0.4, 24), blue, x, h - 0.1, z, g);
    mesh(cone(1.1, 1.9, 24), roof, x, h + 1.05, z, g);
    mesh(cyl(0.03, 0.03, 0.9, 6), '#5d6477', x, h + 2.3, z, g);
    pennants.push(mesh(rbox(0.6, 0.32, 0.04, 0.015), CORAL, x + 0.32, h + 2.55, z, g));
  }
  mesh(cyl(0.85, 0.85, 0.12, 28), '#2a2130', 0, 1.5, 2, g, false).rotation.x = Math.PI / 2;
  mesh(box(1.7, 1.5, 0.12), '#2a2130', 0, 0.75, 2, g, false);
  mesh(ring(0.92, 0.12, Math.PI), blue, 0, 1.5, 2.02, g);
  for (const x of [-0.92, 0.92]) mesh(rbox(0.24, 1.5, 0.24, 0.05), blue, x, 0.75, 2.02, g);
  // Lit windows with a frame, bars and a flower box
  const pane = mat('#ffd97a', { emissive: '#ffb84a', emissiveIntensity: 0.6 });
  for (const [x, y, z] of [[-1.9, 2.6, 2.02], [1.9, 2.6, 2.02], [0, 5.65, 0.92]]) {
    mesh(rbox(0.86, 1.26, 0.1, 0.05), blue, x, y, z, g, false);
    mesh(rbox(0.64, 1.04, 0.1, 0.04), pane, x, y, z + 0.03, g, false);
    mesh(box(0.07, 1.04, 0.06), blue, x, y, z + 0.07, g, false);
    mesh(box(0.64, 0.07, 0.06), blue, x, y + 0.1, z + 0.07, g, false);
    mesh(rbox(0.98, 0.2, 0.26, 0.05), '#a8693c', x, y - 0.7, z + 0.12, g);
    for (let i = 0; i < 4; i++) mesh(ball(0.12, 10), i % 2 ? CORAL : '#5dc052', x - 0.33 + i * 0.22, y - 0.55, z + 0.15, g, false);
  }
  // Slits in the front towers and a band of tiles along the wall
  for (const x of [-3, 3]) for (const y of [1.7, 3.6]) mesh(rbox(0.2, 0.62, 0.12, 0.05), '#4a3a4a', x, y, 2.28, g, false);
  for (let i = 0; i < 12; i++) {
    const x = -2.03 + (i % 6) * 0.2 + (i > 5 ? 3.06 : 0);
    mesh(rbox(0.17, 0.17, 0.05, 0.02), i % 2 ? '#f2b63c' : blue, x, 1.2, 2.02, g, false);
  }
  return { root: g, pennants };
}

export const chunk = () => geo('chunk', () => new IcosahedronGeometry(1, 1));
