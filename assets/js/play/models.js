// People, buildings, plants and props. Fronts face +z (south, towards the camera).
import * as T from '../../lib/three.min.js';
import { Build, label } from './build.js';
import { canvasTexture, rng } from './materials.js';

/* ---------- People ---------- */
export const HERO = { skin: '#eab68f', hair: '#2e2420', top: '#aab1bb', hem: '#949ca7', collar: '#22305a', legs: '#3a4a69', shoes: '#f2eee4', bag: '#3f7186', glasses: true, beard: true };
export const FOLK = [
  { skin: '#e6ad84', hair: '#80492a', top: '#dd5f55', collar: '#fff4e6', legs: '#4d5568', shoes: '#f0e6d8', long: true },
  { skin: '#cf9468', hair: '#e2e0de', top: '#4f7a62', collar: '#f6eedc', legs: '#6a5545', shoes: '#4a392d', glasses: true },
  { skin: '#94603f', hair: '#231a17', top: '#f3b944', collar: '#fff4e6', legs: '#33557a', shoes: '#f4f0ea', long: true },
  { skin: '#f0c19c', hair: '#4a3026', top: '#33465a', collar: '#e4ebef', legs: '#2c323d', shoes: '#22242a' },
  { skin: '#bf8055', hair: '#553220', top: '#4fb0a6', collar: '#fff4e6', legs: '#7a674e', shoes: '#4a392d' },
  { skin: '#f3c8a5', hair: '#d79340', top: '#9160bd', collar: '#fff4e6', legs: '#44445f', shoes: '#f0ecf4', long: true },
];

export function person(p) {
  const root = new T.Group();
  const b = new Build({ ao: false }), look = new Build({ ao: false }), dark = '#1c1a22';
  // Body
  b.box(0.46, 0.44, 0.34, p.top, 0, 0.3, 0, { r: 0.14, seg: 3 });
  b.box(0.45, 0.09, 0.335, p.hem || p.legs, 0, 0.3, 0, { r: 0.04, seg: 2 });
  b.ring(0.115, 0.04, p.collar, 0, 0.73, 0.01, { x: Math.PI / 2 + 0.15 });
  b.cyl(0.08, 0.09, 0.12, p.skin, 0, 0.69, 0);
  // Head
  b.box(0.6, 0.54, 0.54, p.skin, 0, 0.78, 0, { r: 0.23, seg: 4 });
  for (const s of [-1, 1]) {
    b.ball(0.075, p.skin, s * 0.3, 1.03, -0.01, { sx: 0.55 });
    look.ball(0.05, '#ffffff', s * 0.13, 0.005, 0.252, { sy: 1.35, sz: 0.35 });
    look.ball(0.043, dark, s * 0.128, 0, 0.262, { sy: 1.45, sz: 0.35 });
    look.ball(0.014, '#ffffff', s * 0.128 + 0.014, 0.03, 0.277);
    b.box(0.11, 0.026, 0.03, p.hair, s * 0.135, 1.14, 0.255, { z: -s * 0.12, r: 0.01 });
    b.ball(0.045, '#f0957f', s * 0.2, 0.955, 0.225, { sz: 0.3, sy: 0.7 });
  }
  b.ball(0.032, p.skin, 0, 0.99, 0.275);
  // Hair: a cap with a swept fringe
  b.ball(0.325, p.hair, 0, 1.13, -0.045, { sx: 1.0, sy: 0.78, sz: 0.95 });
  b.box(0.58, 0.36, 0.24, p.hair, 0, 0.93, -0.19, { r: 0.11, seg: 3 });
  for (const s of [-1, 1]) b.box(0.07, 0.2, 0.2, p.hair, s * 0.285, 1.02, 0.03, { r: 0.034, seg: 2 });
  [[-0.2, 1.235, 0.15, 0.3], [-0.08, 1.275, 0.18, 0.15], [0.05, 1.285, 0.18, -0.1], [0.18, 1.25, 0.14, -0.4]].forEach(([x, y, z, r]) =>
    b.ball(0.125, p.hair, x, y, z, { sx: 1.05, sy: 0.62, sz: 0.85, z: r, x: 0.35 }));
  if (p.long) {
    b.box(0.6, 0.46, 0.2, p.hair, 0, 0.6, -0.2, { r: 0.095, seg: 3 });
    for (const s of [-1, 1]) b.box(0.1, 0.4, 0.18, p.hair, s * 0.28, 0.72, -0.05, { r: 0.048, seg: 2 });
    b.ball(0.022, '#d9665f', 0, 0.9, 0.262, { sx: 2, sy: 0.7, sz: 0.5 });
  } else if (!p.beard) b.box(0.09, 0.018, 0.02, '#9c5648', 0, 0.892, 0.258, { r: 0 });
  if (p.beard) {
    for (const s of [-1, 1]) b.ball(0.042, p.hair, s * 0.042, 0.94, 0.262, { sx: 1.35, sy: 0.42, sz: 0.4, z: -s * 0.25 });
    b.box(0.08, 0.018, 0.02, '#a85f50', 0, 0.9, 0.26, { r: 0 });
    b.ball(0.06, p.hair, 0, 0.838, 0.222, { sx: 1.1, sy: 0.75, sz: 0.6 });
  }
  if (p.glasses) {
    for (const s of [-1, 1]) {
      b.ring(0.078, 0.0095, '#22222a', s * 0.13, 1.045, 0.287, { sy: 0.82, sx: 1.12 });
      b.box(0.014, 0.014, 0.28, '#22222a', s * 0.285, 1.06, 0.14, { y: s * 0.1, r: 0 });
    }
    b.box(0.07, 0.014, 0.014, '#22222a', 0, 1.06, 0.29, { r: 0 });
  }
  if (p.bag) {
    b.box(0.4, 0.42, 0.2, p.bag, 0, 0.31, -0.245, { r: 0.085, seg: 3 });
    b.box(0.41, 0.17, 0.215, '#345f72', 0, 0.57, -0.245, { r: 0.08, seg: 3 });
    b.box(0.27, 0.17, 0.08, '#e9b64c', 0, 0.35, -0.345, { r: 0.035, seg: 2 });
    for (const s of [-1, 1]) b.box(0.07, 0.36, 0.05, '#345f72', s * 0.145, 0.38, 0.155, { r: 0.02, seg: 2 });
  }
  const torso = b.group(), eyes = look.group();
  eyes.position.y = 1.045;
  torso.add(eyes);
  root.add(torso);

  const limb = (x, y, draw) => {
    const l = new Build({ ao: false });
    draw(l);
    const g = l.group();
    g.position.set(x, y, 0);
    root.add(g);
    return g;
  };
  const leg = l => {
    l.box(0.17, 0.27, 0.18, p.legs, 0, -0.27, 0, { r: 0.065, seg: 2 });
    l.box(0.18, 0.12, 0.27, p.shoes, 0, -0.33, 0.035, { r: 0.055, seg: 3 });
    l.box(0.182, 0.035, 0.272, '#5b5560', 0, -0.335, 0.035, { r: 0.015 });
  };
  const arm = s => l => {
    l.box(0.14, 0.31, 0.15, p.top, 0, -0.28, 0, { r: 0.068, seg: 3, z: s * 0.12 });
    l.ball(0.07, p.skin, s * 0.02, -0.3, 0.01);
  };
  const legs = [limb(-0.115, 0.335, leg), limb(0.115, 0.335, leg)];
  const arms = [limb(-0.27, 0.68, arm(-1)), limb(0.27, 0.68, arm(1))];

  root.userData.walk = (phase, amount) => {
    const s = Math.sin(phase) * 0.8 * amount;
    legs[0].rotation.x = s; legs[1].rotation.x = -s;
    arms[0].rotation.set(-s, 0, 0); arms[1].rotation.set(s, 0, 0);
    torso.position.y = Math.abs(Math.cos(phase)) * 0.045 * amount;
    torso.rotation.z = Math.sin(phase) * 0.03 * amount;
  };
  // Breathing and blinking; `seed` keeps people out of step with each other
  root.userData.idle = (t, seed = 0) => {
    torso.scale.y = 1 + Math.sin(t * 2.1 + seed) * 0.012;
    eyes.scale.y = (t + seed * 1.7) % 3.4 < 0.11 ? 0.12 : 1;
  };
  root.userData.cheer = t => {
    arms[0].rotation.set(-0.25, 0, -2.6 - Math.sin(t * 11) * 0.18);
    arms[1].rotation.set(-0.25, 0, 2.6 + Math.sin(t * 11) * 0.18);
    root.position.y = Math.abs(Math.sin(t * 5.5)) * 0.24;
  };
  return root;
}

/* ---------- Buildings: footprint 7 wide, 4 deep, centred on the origin ---------- */
const WARM = '#ffcf7a';

function windows(b, cols, rows, { w = 0.6, h = 0.6, x0, dx, y0, dy = 0, z, color = WARM, frame = '#fffaf0', shutters = null, sill = true, bars = true }) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = x0 + i * dx, y = y0 + j * dy;
    b.box(w + 0.16, h + 0.16, 0.1, frame, x, y - 0.08, z, { r: 0.025 });
    b.glass(g => g.box(w, h, 0.04, color, x, y, z + 0.045, { r: 0 }));
    if (bars) {
      b.box(0.04, h, 0.05, frame, x, y, z + 0.055, { r: 0 });
      b.box(w, 0.04, 0.05, frame, x, y + h * 0.58, z + 0.055, { r: 0 });
    }
    if (sill) b.box(w + 0.26, 0.07, 0.2, frame, x, y - 0.13, z + 0.06);
    if (shutters) for (const s of [-1, 1]) {
      b.box(w * 0.42, h + 0.08, 0.06, shutters, x + s * (w * 0.72 + 0.08), y - 0.04, z + 0.03, { r: 0.015 });
      for (let k = 0; k < 4; k++) b.box(w * 0.32, 0.03, 0.03, '#ffffff', x + s * (w * 0.72 + 0.08), y + 0.06 + k * h * 0.24, z + 0.06, { r: 0 });
    }
  }
}
function door(b, z, color = '#7a5038', w = 1, y = 0) {
  b.box(w + 0.28, 1.5, 0.14, '#fffaf0', 0, y, z, { r: 0.04 });
  b.box(w, 1.36, 0.1, color, 0, y, z + 0.05, { r: 0.03 });
  for (const s of [-1, 1]) for (const [py, ph] of [[0.12, 0.42], [0.66, 0.28]]) b.box(w * 0.36, ph, 0.05, color, s * w * 0.23, y + py, z + 0.09, { r: 0.02 });
  b.glass(g => g.box(w * 0.78, 0.22, 0.03, WARM, 0, y + 1.04, z + 0.095, { r: 0 }));
  b.ball(0.05, '#ffd66b', w * 0.38, y + 0.62, z + 0.15);
  b.box(w + 0.6, 0.1, 0.6, '#cfc6b4', 0, y, z + 0.3);
  b.box(w * 0.8, 0.03, 0.34, '#a65a48', 0, y + 0.1, z + 0.34, { r: 0.01 });
}
// Clay-tile gable roof, ridge along x
function tiles(b, width, slope, angle, y, dz, color = '#d9744c') {
  for (const s of [-1, 1]) {
    b.box(width, 0.14, slope, '#a94f33', 0, y, s * dz, { x: s * angle });
    const n = Math.round(width / 0.27);
    for (let i = 0; i < n; i++) {
      const x = -width / 2 + (i + 0.5) * width / n;
      b.cyl(0.105, 0.115, slope + 0.08, i % 3 === 1 ? '#e58659' : i % 3 ? color : '#cf6843', x, y + 0.1 - slope / 2 + 0.02, s * dz, 8, { x: s * (angle + Math.PI / 2) });
    }
  }
  b.cyl(0.15, 0.15, width + 0.16, '#c9603f', 0, y + 0.07 + Math.sin(angle) * slope / 2 - (width + 0.16) / 2 + 0.06, 0, 10, { z: Math.PI / 2 });
}
function planter(b, x, y, z, w, seed = 1) {
  const rand = rng(seed);
  b.box(w, 0.2, 0.26, '#b0683f', x, y, z, { r: 0.05 });
  for (let i = 0; i < w * 9; i++) {
    const px = x + (rand() - 0.5) * (w - 0.1);
    b.ball(0.08, '#4c9a48', px, y + 0.22 + rand() * 0.06, z + (rand() - 0.5) * 0.18);
    if (i % 2) b.ball(0.055, ['#ff6f7d', '#ffd35a', '#ffffff', '#ff9bc0'][rand() * 4 | 0], px, y + 0.31 + rand() * 0.05, z + 0.06 + rand() * 0.06);
  }
}
function bush(b, x, z, r = 0.4) {
  const rand = rng(Math.round(x * 31 + z * 17));
  clump(b, rand, x, r * 0.62, z, r, 0.85, 6, '#3f8f42', '#9ad464', { leaves: 60, leaf: r * 0.24 });
}

const BUILDINGS = {
  home(b) {
    b.box(5.3, 2.15, 3.1, '#fffaf0', 0, 0, 0, { r: 0.06 });
    b.box(5.36, 0.42, 3.16, '#3f7fc0', 0, 0, 0, { r: 0.05 }); // blue skirting, as on southern Portuguese houses
    for (const x of [-2.62, 2.62]) b.box(0.2, 2.15, 0.2, '#3f7fc0', x, 0, 1.52, { r: 0.03 });
    b.box(5.2, 0.62, 1.5, '#fffaf0', 0, 2.05, 0);
    b.box(5.2, 0.35, 0.8, '#fffaf0', 0, 2.55, 0);
    tiles(b, 5.9, 2.25, 0.5, 2.45, 0.93);
    b.box(0.6, 1.3, 0.6, '#fffaf0', 1.6, 2.4, -0.55);
    b.box(0.78, 0.12, 0.78, '#3f7fc0', 1.6, 3.65, -0.55);
    for (const s of [-1, 1]) b.box(0.66, 0.05, 0.4, '#d9744c', 1.6, 3.9, -0.55 + s * 0.17, { x: s * 0.6 });
    windows(b, 2, 1, { x0: -1.75, dx: 3.5, y0: 0.88, z: 1.55, w: 0.78, h: 0.78, shutters: '#4f8fcf' });
    planter(b, -1.75, 0.5, 1.8, 1.1, 2); planter(b, 1.75, 0.5, 1.8, 1.1, 5);
    door(b, 1.55, '#4f8fcf');
    bush(b, -3, 1.3, 0.42); bush(b, 3, 1.35, 0.36); bush(b, 3.05, 0.4, 0.5);
    b.cyl(0.05, 0.05, 0.75, '#7a5237', 2.6, 0, 2.35, 8);
    b.box(0.3, 0.26, 0.42, '#dd5f55', 2.6, 0.72, 2.35, { r: 0.1, seg: 2 });
  },
  campus(b) {
    for (let i = 0; i < 3; i++) b.box(7 - i * 0.2, 0.13, 4 - i * 0.25, '#cdc3b0', 0, i * 0.12, 0.02 - i * 0.05);
    b.box(6.4, 2.75, 2.8, '#f6ecd6', 0, 0.36, -0.4, { r: 0.05 });
    b.box(6.5, 0.5, 2.9, '#dccfb4', 0, 0.36, -0.4);
    b.box(6.9, 0.2, 3.7, '#fff6e2', 0, 3.02, -0.1);
    b.box(6.7, 0.26, 3.5, '#e2d5b8', 0, 3.2, -0.1);
    b.box(7, 0.12, 3.8, '#fff6e2', 0, 3.44, -0.1);
    for (let i = 0; i < 24; i++) b.box(0.14, 0.12, 0.1, '#fff6e2', -3.22 + i * 0.28, 3.28, 1.66, { r: 0.02 });
    b.box(6, 0.75, 2.5, '#f0e4ca', 0, 3.5, -0.35);
    b.box(6.3, 0.14, 2.8, '#5c98a6', 0, 4.22, -0.35);
    for (const x of [-3, -1.75, 1.75, 3]) {
      b.cyl(0.17, 0.2, 2.3, '#fffaf0', x, 0.55, 1.42, 18);
      b.cyl(0.27, 0.27, 0.1, '#fff6e2', x, 0.36, 1.42); b.cyl(0.24, 0.27, 0.1, '#fff6e2', x, 0.45, 1.42);
      b.cyl(0.27, 0.2, 0.12, '#fff6e2', x, 2.8, 1.42); b.box(0.56, 0.12, 0.56, '#fff6e2', x, 2.9, 1.42);
    }
    windows(b, 2, 2, { x0: -2.38, dx: 4.76, y0: 0.92, dy: 1.12, z: 1.02, w: 0.62, h: 0.74 });
    b.cyl(0.92, 0.98, 0.5, '#f0e4ca', 0, 4.3, -0.35, 28); b.cyl(1.02, 1.02, 0.09, '#fff6e2', 0, 4.78, -0.35, 28);
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; b.box(0.13, 0.4, 0.1, '#fff6e2', Math.sin(a) * 0.95, 4.36, -0.35 + Math.cos(a) * 0.95, { y: a, r: 0.02 }); }
    b.ball(0.92, '#4c8a99', 0, 4.82, -0.35, { sy: 0.78, to: '#7fbcc6' });
    b.cyl(0.13, 0.16, 0.24, '#fff6e2', 0, 5.5, -0.35); b.cone(0.09, 0.5, '#ffd66b', 0, 5.72, -0.35);
    door(b, 1.02, '#7a4a32', 1.3, 0.36);
    bush(b, -3.1, 2.15, 0.34); bush(b, 3.1, 2.15, 0.34);
  },
  contact(b) {
    b.box(6.5, 3.7, 3.1, '#f7cdb4', 0, 0, -0.2, { r: 0.05 }); // Lisbon pastel facade
    b.box(6.62, 0.34, 3.2, '#e9e1d2', 0, 0, -0.2);
    b.box(6.75, 0.16, 3.35, '#fffaf0', 0, 1.78, -0.2);
    b.box(6.9, 0.2, 3.5, '#fffaf0', 0, 3.62, -0.2);
    for (let i = 0; i < 17; i++) b.box(0.13, 0.14, 0.12, '#fffaf0', -3.2 + i * 0.4, 3.5, 1.42, { r: 0.02 });
    for (const x of [-3.18, 3.18]) b.box(0.24, 3.4, 0.24, '#fffaf0', x, 0.3, 1.28, { r: 0.03 });
    b.box(6.6, 0.34, 0.2, '#fffaf0', 0, 3.8, 1.36); b.box(6.6, 0.34, 0.2, '#fffaf0', 0, 3.8, -1.76);
    for (const x of [-3.2, 3.2]) b.box(0.2, 0.34, 3.2, '#fffaf0', x, 3.8, -0.2);
    b.box(6.3, 0.08, 3, '#d98a62', 0, 3.8, -0.2, { r: 0 });
    windows(b, 2, 1, { x0: -2.25, dx: 4.5, y0: 0.62, z: 1.36, w: 1.05, h: 0.85 });
    windows(b, 5, 1, { x0: -2.5, dx: 1.25, y0: 2.38, z: 1.36, w: 0.52, h: 0.86, sill: false });
    for (let i = 0; i < 5; i++) { // wrought-iron balconies
      const x = -2.5 + i * 1.25;
      b.box(0.92, 0.07, 0.36, '#fffaf0', x, 2.2, 1.55);
      b.box(0.92, 0.04, 0.04, '#33424c', x, 2.58, 1.71, { r: 0 });
      for (let k = 0; k < 7; k++) b.box(0.025, 0.34, 0.025, '#33424c', x - 0.42 + k * 0.14, 2.26, 1.71, { r: 0 });
    }
    for (const s of [-1, 1]) { // striped awnings
      for (let k = 0; k < 6; k++) b.box(0.24, 0.05, 0.62, k % 2 ? '#fffaf0' : '#e0644f', s * 2.25 - 0.6 + k * 0.24, 1.5, 1.7, { x: 0.45, r: 0.01 });
    }
    // Rooftop antenna and headset
    b.cyl(0.04, 0.07, 1.9, '#d5dbe0', -2.2, 3.85, -0.6, 8);
    for (const y of [4.7, 5.1, 5.5]) b.box(0.95 - (y - 4.7) * 0.5, 0.04, 0.04, '#d5dbe0', -2.2, y, -0.6, { r: 0 });
    b.ring(0.78, 0.12, '#33475a', 1.3, 4.75, -0.2, {}, Math.PI);
    b.ring(0.78, 0.07, '#ffffff', 1.3, 4.72, -0.2, { sx: 0.88, sy: 0.88 }, Math.PI);
    for (const s of [-1, 1]) {
      b.ball(0.36, '#ff7f4a', 1.3 + s * 0.8, 4.55, -0.2, { sx: 0.6 });
      b.ball(0.3, '#33475a', 1.3 + s * 0.68, 4.55, -0.2, { sx: 0.5 });
    }
    b.ring(0.62, 0.04, '#33475a', 1.05, 4.5, 0.1, { z: Math.PI + 0.2, y: 0.25 }, 1.2);
    b.ball(0.13, '#ff7f4a', 1.06, 3.98, 0.24);
    door(b, 1.36, '#3a7391', 1.1);
    planter(b, -1.05, 0, 1.75, 0.6, 7); planter(b, 1.05, 0, 1.75, 0.6, 8);
  },
  tower(b) {
    b.box(7, 0.22, 4, '#c3cad0', 0, 0, 0);
    b.box(6.5, 2.1, 2.9, '#e9eef1', 0, 0.2, -0.35, { r: 0.05 });
    b.box(4.4, 3.5, 2.6, '#f4f7f9', -0.95, 2.3, -0.5, { r: 0.08, seg: 2 });
    b.box(1.95, 1.75, 2.4, '#3b4c5c', 2.2, 2.3, -0.5, { r: 0.08, seg: 2 });
    // Curtain wall
    b.box(4.1, 3.1, 0.1, '#2c3a47', -0.95, 2.48, 0.8, { r: 0.03 });
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) b.glass(g => g.box(0.6, 0.66, 0.05, (i * 7 + j * 5) % 4 ? '#ffd58c' : '#bfe4ff', -0.95 - 1.65 + i * 0.66, 2.56 + j * 0.76, 0.86, { r: 0 }));
    for (let j = 0; j < 5; j++) b.box(4.3, 0.07, 0.3, '#ffffff', -0.95, 2.42 + j * 0.76, 0.92, { r: 0.02 });
    windows(b, 2, 2, { x0: 1.8, dx: 0.8, y0: 2.55, dy: 0.76, z: 0.7, w: 0.58, h: 0.52, frame: '#2c3a47', color: '#cfeaff', bars: false, sill: false });
    b.glass(g => { for (const s of [-1, 1]) g.box(2.1, 1.35, 0.06, '#ffe2ac', s * 2.05, 0.4, 1.1, { r: 0 }); });
    for (const s of [-1, 1]) for (const d of [-1.05, -0.35, 0.35, 1.05]) b.box(0.07, 1.42, 0.12, '#2c3a47', s * 2.05 + d, 0.36, 1.12, { r: 0.01 });
    b.box(6.8, 0.14, 1.2, '#ffffff', 0, 2.02, 1.4, { r: 0.05 });
    b.box(6.8, 0.05, 1.18, '#4b9bbd', 0, 1.99, 1.4, { r: 0 });
    // Roof garden, plant and solar panels
    b.box(4.5, 0.16, 2.7, '#ffffff', -0.95, 5.78, -0.5); b.box(4.1, 0.06, 2.3, '#8ec56a', -0.95, 5.9, -0.5, { r: 0 });
    for (let i = 0; i < 3; i++) b.box(0.85, 0.05, 0.75, '#27507f', -2.1 + i * 1.1, 6.15, -0.4, { x: 0.45, r: 0.01 });
    for (let i = 0; i < 3; i++) b.box(0.06, 0.3, 0.5, '#aeb8c0', -2.1 + i * 1.1, 5.9, -0.5, { r: 0 });
    b.box(2.05, 0.14, 2.5, '#ffffff', 2.2, 4.02, -0.5);
    b.box(0.7, 0.4, 0.7, '#cfd6db', 2.3, 4.12, -0.7); b.cyl(0.22, 0.22, 0.06, '#56636e', 2.3, 4.52, -0.7);
    door(b, 1.12, '#4b9bbd', 1.4, 0.2);
    for (const s of [-1, 1]) { b.box(0.7, 0.4, 0.5, '#5b6a76', s * 3, 0.2, 1.9, { r: 0.05 }); }
  },
  hall(b) {
    for (let i = 0; i < 4; i++) b.box(9 - i * 0.32, 0.12, 4.3 - i * 0.32, '#e2d9c6', 0, i * 0.12, 0.05 - i * 0.05);
    b.box(7.9, 2.75, 2.9, '#fdf6e8', 0, 0.46, -0.4, { r: 0.05 });
    b.box(8, 0.4, 3, '#e4dac5', 0, 0.46, -0.4);
    b.box(8.6, 0.16, 3.8, '#fffaf0', 0, 3.18, -0.15);
    b.box(8.4, 0.26, 3.6, '#4f7f94', 0, 3.32, -0.15);
    b.box(8.7, 0.12, 3.9, '#fffaf0', 0, 3.56, -0.15);
    b.box(4.4, 1.25, 2.5, '#fdf6e8', 0, 3.66, -0.35);
    b.box(4.8, 0.14, 2.9, '#fffaf0', 0, 4.88, -0.35);
    b.cyl(1.05, 1.12, 0.45, '#fdf6e8', 0, 5, -0.35, 28); b.cyl(1.18, 1.18, 0.09, '#fffaf0', 0, 5.42, -0.35, 28);
    b.ball(1.05, '#4f7f94', 0, 5.46, -0.35, { sy: 0.85, to: '#86b7c6' });
    b.cyl(0.12, 0.15, 0.25, '#fffaf0', 0, 6.3, -0.35); b.ball(0.17, '#ffd66b', 0, 6.65, -0.35);
    for (const x of [-3.7, -2.35, 2.35, 3.7]) {
      b.cyl(0.18, 0.21, 2.35, '#ffffff', x, 0.64, 1.36, 18);
      b.cyl(0.29, 0.29, 0.1, '#fffaf0', x, 0.46, 1.36); b.cyl(0.25, 0.28, 0.1, '#fffaf0', x, 0.55, 1.36);
      b.cyl(0.29, 0.2, 0.12, '#fffaf0', x, 2.94, 1.36); b.box(0.6, 0.12, 0.6, '#fffaf0', x, 3.05, 1.36);
      b.cyl(0.03, 0.03, 0.9, '#c9a24a', x, 3.66, 1.4, 6);
      b.box(0.5, 0.34, 0.03, ['#e0644f', '#ffd35a', '#5fb8a8', '#5b9bd5'][Math.round((x + 3.7) / 2.5)], x + 0.27, 4.16, 1.4, { r: 0 });
    }
    windows(b, 2, 1, { x0: -3.02, dx: 6.04, y0: 1.1, z: 1.06, w: 0.66, h: 1.25 });
    windows(b, 2, 1, { x0: -1.4, dx: 2.8, y0: 3.98, z: 0.92, w: 0.6, h: 0.6 });
    door(b, 1.06, '#3f7186', 1.8, 0.46);
    planter(b, -1.75, 0.46, 1.4, 0.7, 11); planter(b, 1.75, 0.46, 1.4, 0.7, 12);
  },
};

// [y, z, width]; styles without an entry carry no name board
const SIGN_AT = { campus: [2.68, 1.72, 3.2], contact: [1.98, 1.5, 3], tower: [2.42, 2.02, 4.6], hall: [2.72, 1.7, 3.4] };

export function building(style, name) {
  const b = new Build();
  BUILDINGS[style](b);
  if (SIGN_AT[style]) {
    const [y, z, w] = SIGN_AT[style];
    b.box(w + 0.12, 0.84, 0.1, '#e6c36a', 0, y - 0.42, z - 0.065, { r: 0.03 });
  }
  const g = b.group();
  if (SIGN_AT[style]) {
    const [y, z, w] = SIGN_AT[style];
    const sign = label(name, w, { bg: style === 'tower' ? '#1a232b' : '#2f5566' });
    sign.position.set(0, y, z);
    g.add(sign);
  }
  if (style === 'contact') { // azulejo-tiled ground floor
    const tex = canvasTexture(128, 128, c => {
      c.fillStyle = '#f7fafc'; c.fillRect(0, 0, 128, 128);
      c.strokeStyle = '#d3dee6'; c.lineWidth = 3; c.strokeRect(0, 0, 128, 128);
      c.fillStyle = '#2f6fb5';
      for (let k = 0; k < 4; k++) {
        c.save(); c.translate(64, 64); c.rotate(k * Math.PI / 2);
        c.beginPath(); c.ellipse(0, -30, 11, 22, 0, 0, 7); c.fill();
        c.beginPath(); c.moveTo(-64, -64); c.arc(-64, -64, 30, 0, Math.PI / 2); c.fill();
        c.restore();
      }
      c.fillStyle = '#f2b84b'; c.beginPath(); c.arc(64, 64, 9, 0, 7); c.fill();
    }, { repeat: true });
    tex.repeat.set(22, 5);
    const wall = new T.Mesh(new T.PlaneGeometry(6.1, 1.42), new T.MeshLambertMaterial({ map: tex }));
    wall.position.set(0, 1.06, 1.358);
    wall.receiveShadow = true;
    g.add(wall);
  }
  return g;
}

/* ---------- Plants ---------- */
// Loose leaves: little folded quads at the given [x, y, z, nx, ny, nz] points.
// Phones get fewer, larger leaves.
const LUSH = window.matchMedia('(pointer: coarse)').matches ? 0.5 : 1;
function leafCards(points, size, rand, droop = 0) {
  size /= Math.sqrt(LUSH);
  const pos = [], nor = [], n = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), any = new T.Vector3();
  for (const [x, y, z, nx, ny, nz] of points) {
    n.set(nx, ny, nz).normalize();
    u.crossVectors(n, any.set(rand() - 0.5, rand() - 0.5, rand() - 0.5)).normalize();
    if (droop) u.set(nx, -droop, nz).normalize();
    v.crossVectors(n, u).normalize();
    u.addScaledVector(n, 0.55 + rand() * 0.4).normalize(); // lift the tip off the surface
    const l = size * (0.75 + rand() * 0.6), w = l * (droop ? 0.13 : 0.27);
    const at = (a, c) => [x + u.x * a + v.x * c, y + u.y * a + v.y * c, z + u.z * a + v.z * c];
    const base = at(0, 0), tip = at(l, 0), left = at(l * 0.38, w), right = at(l * 0.38, -w);
    pos.push(...base, ...right, ...tip, ...base, ...tip, ...left);
    for (let k = 0; k < 6; k++) nor.push(n.x, n.y, n.z);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
}
const clump = (b, rand, cx, cy, cz, R, flat, n, dark, light, { leaves = 34, leaf = 0.2 } = {}) => {
  leaves = Math.round(leaves * LUSH);
  const puff = [cx, cy - R * 0.4 * flat, cz], points = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = i ? R * (0.45 + rand() * 0.3) : 0, up = (rand() - 0.35) * R * 0.5 * flat, r = R * (0.42 + rand() * 0.18);
    const x = cx + Math.cos(a) * d, y = cy + up, z = cz + Math.sin(a) * d;
    b.add(new T.SphereGeometry(r, 8, 6), dark, x, y, z, { sy: flat, to: light, puff });
    for (let k = 0; k < leaves; k++) {
      const h = 1 - 1.7 * (k + 0.5) / leaves, q = Math.sqrt(1 - h * h), t = k * 2.4 + i;
      const nx = Math.cos(t) * q, nz = Math.sin(t) * q;
      points.push([x + nx * r * 0.94, y + h * r * flat * 0.94, z + nz * r * 0.94, nx, h, nz]);
    }
  }
  b.add(leafCards(points, leaf, rand), dark, 0, 0, 0, { to: light, puff, vary: 0.3 });
};
export function treeGeometry(kind) {
  const b = new Build({ ao: false }), rand = rng(kind.length * 7);
  if (kind === 'stonepine') { // umbrella pine, native to the south bank of the Tagus
    b.cyl(0.09, 0.17, 1.5, '#9a6a4a', 0, 0, 0, 8, { to: '#b98560' });
    for (const s of [-1, 1]) b.cyl(0.04, 0.07, 0.7, '#a87552', s * 0.2, 1.25, 0, 6, { z: -s * 0.7 });
    clump(b, rand, 0, 1.95, 0, 1.05, 0.5, 10, '#2a6b42', '#7fbe60', { leaves: 62, leaf: 0.17 });
  } else if (kind === 'oak') {
    b.cyl(0.12, 0.2, 0.9, '#7f5a40', 0, 0, 0, 8);
    clump(b, rand, 0, 1.45, 0, 0.95, 0.95, 12, '#2f7a3d', '#9ad464', { leaves: 66, leaf: 0.175 });
  } else {
    b.cyl(0.1, 0.16, 0.5, '#7a5237', 0, 0, 0, 7);
    [[0.86, 0.95, 0.3], [0.68, 0.85, 0.82], [0.48, 0.8, 1.32]].forEach(([r, h, y], t) => {
      const g = new T.ConeGeometry(r, h, 14, 3), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { // drooping, scalloped skirts
        const px = p.getX(i), pz = p.getZ(i), k = (h / 2 - p.getY(i)) / h, a = Math.atan2(pz, px);
        const f = 1 + k * 0.13 * Math.sin(a * 7 + t * 2);
        p.setXYZ(i, px * f, p.getY(i) - k * k * 0.09 * Math.cos(a * 7 + t * 2) + (k > 0.6 ? -0.03 : 0), pz * f);
      }
      g.computeVertexNormals();
      const to = ['#3f9a5a', '#4faa60', '#7cc973'][t], sprigs = [];
      b.add(g, '#1f6a47', 0, y + h / 2, 0, { to, y: t });
      const needles = Math.round((300 - t * 65) * LUSH);
      for (let k = 0; k < needles; k++) { // needles, thickest along the hem
        const f = Math.sqrt((k + 0.5) / needles), an = k * 2.4;
        sprigs.push([Math.cos(an) * r * f, y + h * (1 - f), Math.sin(an) * r * f, Math.cos(an), 0.75, Math.sin(an)]);
      }
      b.add(leafCards(sprigs, 0.23, rand, 0.7), '#22704a', 0, 0, 0, { to, vary: 0.35 });
    });
  }
  return b.geometry();
}

// Tapered, curved blades with upward normals so meadows light evenly.
export function bladesGeometry({ count, spread, min, max, width, root, tip, seed }) {
  const rand = rng(seed), pos = [], nor = [], col = [], c0 = new T.Color(root), c1 = new T.Color(tip);
  const push = (x, y, z, t) => {
    pos.push(x, y, z); nor.push(0, 1, 0);
    col.push(c0.r + (c1.r - c0.r) * t, c0.g + (c1.g - c0.g) * t, c0.b + (c1.b - c0.b) * t);
  };
  for (let i = 0; i < count; i++) {
    const x = (rand() - 0.5) * spread, z = (rand() - 0.5) * spread, h = min + rand() * (max - min), a = rand() * 6.28;
    const lean = (0.12 + rand() * 0.3) * h, dx = Math.cos(a) * lean, dz = Math.sin(a) * lean;
    const wx = Math.cos(a + 1.57 + rand()) * width, wz = Math.sin(a + 1.57 + rand()) * width * 0.6;
    const m = [x + dx * 0.3, h * 0.55, z + dz * 0.3];
    push(x - wx, 0, z - wz, 0); push(x + wx, 0, z + wz, 0); push(m[0] + wx * 0.75, m[1], m[2] + wz * 0.75, 0.5);
    push(x - wx, 0, z - wz, 0); push(m[0] + wx * 0.75, m[1], m[2] + wz * 0.75, 0.5); push(m[0] - wx * 0.75, m[1], m[2] - wz * 0.75, 0.5);
    push(m[0] - wx * 0.75, m[1], m[2] - wz * 0.75, 0.5); push(m[0] + wx * 0.75, m[1], m[2] + wz * 0.75, 0.5); push(x + dx, h, z + dz, 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}
export const tallGrassGeometry = () => bladesGeometry({ count: 30, spread: 1.12, min: 0.42, max: 0.74, width: 0.05, root: '#1c6534', tip: '#8fd35c', seed: 4 });
export const tuftGeometry = () => bladesGeometry({ count: 7, spread: 0.3, min: 0.1, max: 0.24, width: 0.022, root: '#4f9d42', tip: '#a5dc6c', seed: 8 });

export function flowerGeometry(petal) {
  const b = new Build({ ao: false }), rand = rng(petal.length + petal.charCodeAt(1));
  for (let k = 0; k < 3; k++) {
    const x = (rand() - 0.5) * 0.5, z = (rand() - 0.5) * 0.5, h = 0.14 + rand() * 0.1;
    b.add(new T.CylinderGeometry(0.01, 0.01, h, 4), '#4d9a3e', x, h / 2, z);
    for (let i = 0; i < 5; i++) b.add(new T.SphereGeometry(0.04, 6, 4), petal, x + Math.cos(i * 1.257) * 0.045, h, z + Math.sin(i * 1.257) * 0.045, { sy: 0.45 });
    b.add(new T.SphereGeometry(0.028, 6, 4), '#ffc93d', x, h + 0.012, z);
  }
  return b.geometry();
}
export function rockGeometry() {
  const g = new T.SphereGeometry(0.4, 9, 6), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 9 + z * 5) + 0.1 * Math.sin(y * 11);
    p.setXYZ(i, x * k, y * k * 0.7, z * k);
  }
  g.computeVertexNormals();
  return new Build({ ao: false }).add(g, '#8d8a86', 0, 0.1, 0, { to: '#d3cec4' }).geometry();
}
export function bushGeometry() {
  const b = new Build({ ao: false });
  clump(b, rng(31), 0, 0.34, 0, 0.52, 0.85, 7, '#357f3c', '#96d062', { leaves: 56, leaf: 0.12 });
  return b.geometry();
}

/* ---------- Props ---------- */
export function plaque() {
  const b = new Build();
  b.box(0.8, 0.2, 0.6, '#a59d8e', 0, 0, 0);
  b.box(0.62, 0.62, 0.36, '#cfc7b6', 0, 0.2, 0);
  b.box(0.76, 0.5, 0.08, '#4b6a78', 0, 0.72, 0.1, { x: -0.5 });
  b.box(0.56, 0.05, 0.09, '#ffe3a0', 0, 0.98, 0.1, { x: -0.5 });
  b.box(0.44, 0.05, 0.09, '#dce8ee', 0, 0.86, 0.17, { x: -0.5 });
  // Mortarboard
  b.box(0.3, 0.14, 0.3, '#22303a', 0, 1.24, -0.12);
  b.box(0.58, 0.05, 0.58, '#22303a', 0, 1.38, -0.12, { y: 0.785 });
  b.box(0.04, 0.22, 0.04, '#ffd66b', 0.3, 1.2, -0.02);
  return b.group();
}

export function signpost() {
  const b = new Build();
  b.box(0.1, 0.6, 0.1, '#7a5237', 0, 0, 0);
  b.box(0.86, 0.48, 0.12, '#a9764c', 0, 0.42, 0.02);
  b.box(0.7, 0.05, 0.02, '#f6e7c8', 0, 0.72, 0.09);
  b.box(0.5, 0.05, 0.02, '#f6e7c8', -0.1, 0.58, 0.09);
  return b.group();
}

export function lamp() {
  const b = new Build();
  b.cyl(0.13, 0.17, 0.16, '#2f4650', 0, 0, 0);
  b.cyl(0.04, 0.06, 1.75, '#2f4650', 0, 0.1, 0, 10);
  b.ball(0.07, '#2f4650', 0, 1.5, 0);
  b.box(0.42, 0.05, 0.04, '#2f4650', 0, 1.62, 0, { r: 0.015 });
  b.glass(g => g.cyl(0.17, 0.11, 0.32, '#ffd27a', 0, 1.85, 0, 8));
  b.cone(0.25, 0.17, '#2f4650', 0, 2.17, 0, 8);
  b.ball(0.045, '#ffd66b', 0, 2.36, 0);
  return b.group();
}

export function car() {
  const b = new Build(), body = '#d6dde3';
  b.box(2.4, 0.36, 1.12, body, 0, 0.24, 0, { r: 0.16, seg: 3 });
  b.box(2.2, 0.16, 1.14, '#2a323a', 0, 0.2, 0, { r: 0.06 });
  b.box(1.42, 0.46, 0.98, '#27323c', -0.16, 0.52, 0, { r: 0.2, seg: 4 });
  b.box(1.0, 0.1, 0.9, body, -0.18, 0.92, 0, { r: 0.045, seg: 2 });
  for (const s of [-1, 1]) for (const x of [-0.5, 0.16]) b.box(0.05, 0.4, 0.03, body, x, 0.55, s * 0.485, { r: 0.01 });
  for (const x of [-0.74, 0.76]) for (const z of [-0.5, 0.5]) {
    b.cyl(0.25, 0.25, 0.18, '#22262b', x, 0.16, z, 20, { x: Math.PI / 2 });
    b.cyl(0.15, 0.15, 0.2, '#e6eaed', x, 0.15, z, 10, { x: Math.PI / 2 });
  }
  for (const s of [-1, 1]) b.box(0.1, 0.08, 0.12, body, 0.42, 0.66, s * 0.56, { r: 0.03 });
  b.led(g => { for (const z of [-0.36, 0.36]) { g.box(0.06, 0.1, 0.24, '#fff6d8', 1.16, 0.42, z, { r: 0.02 }); g.box(0.06, 0.08, 0.26, '#ff4a3a', -1.17, 0.44, z, { r: 0.02 }); } });
  return b.group();
}

export function tram() {
  const b = new Build();
  for (const z of [-0.4, 0.4]) b.box(5.6, 0.04, 0.07, '#8b8f94', 0, 0, z, { r: 0 });
  b.box(2.6, 0.24, 1, '#3a3330', 0, 0.06, 0);
  b.box(3.4, 0.85, 1.26, '#f7c52e', 0, 0.26, 0, { r: 0.14, seg: 3 });
  b.box(3.42, 0.07, 1.28, '#fffaf0', 0, 0.92, 0, { r: 0.02 });
  b.box(3.3, 0.8, 1.18, '#fff6dc', 0, 1.0, 0, { r: 0.12, seg: 2 });
  b.box(3.65, 0.16, 1.4, '#f3ecd9', 0, 1.76, 0, { r: 0.075, seg: 2 });
  b.box(2.2, 0.14, 0.8, '#e0d8c2', 0, 1.9, 0, { r: 0.06, seg: 2 });
  b.glass(g => { for (let i = -2; i <= 2; i++) g.box(0.5, 0.52, 1.2, '#ffe0a0', i * 0.62, 1.14, 0, { r: 0 }); for (const s of [-1, 1]) g.box(1.68 * 2, 0.5, 0.8, '#ffe0a0', 0, 1.15, 0, { r: 0 }); });
  b.box(0.05, 0.95, 0.05, '#3a3330', 0.35, 1.95, 0, { z: 0.6, r: 0 });
  b.ring(0.13, 0.03, '#3a3330', 1.7, 0.66, 0, { y: Math.PI / 2 });
  b.led(g => g.ball(0.11, '#fff3c4', 1.7, 0.66, 0, { sx: 0.4 }));
  b.box(0.7, 0.18, 0.05, '#2f5566', 0, 1.62, 0.62, { r: 0.02 });
  return b.group();
}

// Red suspension bridge across the river, `len` tiles long, deck along z.
export function bridge(len) {
  const b = new Build(), RED = '#c8402f';
  const span = len * 0.27;
  for (const s of [-1, 1]) {
    b.box(0.18, 0.34, len, RED, s * 1.35, 0, 0);
    for (let z = -len / 2; z <= len / 2; z += 1) b.box(0.08, 0.6, 0.08, RED, s * 1.35, 0, z);
    b.box(0.1, 0.08, len, '#e06a52', s * 1.35, 0.6, 0);
    for (const t of [-1, 1]) {
      b.box(0.3, 5.4, 0.36, RED, s * 1.7, -0.4, t * span);
      b.box(0.8, 0.5, 0.9, '#a9a294', s * 1.75, -0.2, t * span);
    }
    // Main cable: sags between the towers, straight down to the banks
    const y = z => {
      const a = Math.abs(z);
      return a <= span ? 1 + 3.8 * (a / span) ** 2 : 4.8 - 4.2 * (a - span) / (len / 2 - span);
    };
    const step = len / 24;
    for (let i = 0; i < 24; i++) {
      const z0 = -len / 2 + i * step, z1 = z0 + step, dy = y(z1) - y(z0), L = Math.hypot(step, dy);
      b.box(0.09, 0.09, L + 0.05, '#e06a52', s * 1.7, (y(z0) + y(z1)) / 2, (z0 + z1) / 2, { x: -Math.atan2(dy, step) });
      if (i % 2) b.box(0.035, Math.max(0.1, y(z0) - 0.5), 0.035, '#e9a493', s * 1.6, 0.5, z0);
    }
  }
  for (const t of [-1, 1]) for (const y of [3.2, 4.6]) b.box(3.4, 0.24, 0.26, RED, 0, y, t * span);
  return b.group();
}

// Pedestal with a miniature of the project on top. `title` picks the miniature.
const MINI = {
  pulse(b) { // parking sensor: board with two ultrasonic eyes and status LEDs
    b.box(0.8, 0.5, 0.1, '#1f7a8c', 0, 0.1, 0);
    for (const s of [-1, 1]) {
      b.cyl(0.17, 0.17, 0.18, '#d7dde2', s * 0.2, 0.28, 0.12, 12, { x: Math.PI / 2 });
      b.cyl(0.12, 0.12, 0.2, '#39444d', s * 0.2, 0.28, 0.13, 12, { x: Math.PI / 2 });
    }
    b.led(g => ['#5ee07a', '#ffd35a', '#ff5a4a'].forEach((c, i) => g.ball(0.06, c, (i - 1) * 0.2, 0.68, 0)));
  },
  versu(b) { // version tag with commit graph
    b.box(0.7, 0.44, 0.1, '#f29f3d', 0.08, 0.2, 0);
    b.box(0.31, 0.31, 0.1, '#f29f3d', -0.27, 0.265, 0, { z: 0.785 });
    b.ball(0.06, '#ffffff', -0.3, 0.42, 0.06);
    b.box(0.4, 0.04, 0.04, '#ffffff', 0.14, 0.4, 0.06);
    for (const x of [-0.06, 0.14, 0.34]) b.ball(0.06, '#7a3f10', x, 0.42, 0.08);
  },
  retrosync(b) { // cartridge
    b.box(0.62, 0.74, 0.16, '#8f97a3', 0, 0.05, 0);
    b.box(0.48, 0.36, 0.04, '#e2546b', 0, 0.32, 0.08);
    b.box(0.3, 0.1, 0.05, '#ffe3a0', 0, 0.45, 0.09);
    for (const x of [-0.18, -0.06, 0.06, 0.18]) b.box(0.07, 0.12, 0.05, '#d8b04a', x, 0.05, 0.08);
  },
  'v2c-any'(b) { // EV wallbox
    b.box(0.5, 0.72, 0.22, '#f4f7f8', 0, 0.05, 0);
    b.led(g => { g.box(0.3, 0.06, 0.03, '#5ee0a0', 0, 0.6, 0.12); });
    b.box(0.09, 0.2, 0.04, '#ffc93d', 0.03, 0.34, 0.12, { z: -0.35 });
    b.box(0.09, 0.2, 0.04, '#ffc93d', -0.03, 0.2, 0.12, { z: -0.35 });
    b.ring(0.2, 0.035, '#2a333a', 0.3, 0.3, 0.02, { y: 0.3 });
  },
};
export function pedestal(title) {
  const g = new T.Group(), base = new Build();
  base.cyl(0.46, 0.52, 0.14, '#cfc6b4', 0, 0, 0, 24);
  base.cyl(0.3, 0.38, 0.6, '#fbf4e4', 0, 0.12, 0, 24);
  base.ring(0.37, 0.04, '#e6c36a', 0, 0.2, 0, { x: Math.PI / 2 });
  base.cyl(0.47, 0.34, 0.15, '#4f7f94', 0, 0.7, 0, 24);
  g.add(base.group());
  const mini = new Build({ ao: false });
  (MINI[title.toLowerCase()] || (b => b.box(0.5, 0.5, 0.5, '#4b9fd0', 0, 0.1, 0)))(mini);
  const m = mini.group();
  m.position.y = 0.98;
  g.add(m);
  g.userData.spin = m;
  return g;
}

export function orb() {
  const b = new Build({ ao: false });
  b.add(new T.SphereGeometry(0.2, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2), '#4b6a78', 0, 0, 0);
  b.add(new T.SphereGeometry(0.2, 24, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), '#ffe3a0', 0, 0, 0);
  b.ring(0.2, 0.025, '#22303a', 0, 0, 0, { x: Math.PI / 2 });
  // { } on the front instead of a button
  b.box(0.04, 0.12, 0.03, '#22303a', -0.06, -0.06, 0.19);
  b.box(0.04, 0.12, 0.03, '#22303a', 0.06, -0.06, 0.19);
  return b.group();
}
