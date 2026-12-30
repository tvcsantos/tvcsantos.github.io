// The stack, as creatures. Entries are keyed by the lower-cased `item` names in
// _data/data.yml; anything without an entry here gets the generic one.
import { Build } from './build.js';

const INK = '#1d2230';

function eyes(b, dx, y, z, r = 0.075) {
  for (const s of [-1, 1]) {
    b.ball(r, INK, s * dx, y, z, { sy: 1.35, sz: 0.6 });
    b.ball(r * 0.38, '#ffffff', s * dx + r * 0.3, y + r * 0.6, z + r * 0.5);
  }
}
function feet(b, color, dx, z = 0.08, r = 0.14) {
  for (const s of [-1, 1]) b.ball(r, color, s * dx, r * 0.6, z, { sy: 0.7, sz: 1.3 });
}

const DEX = {
  kotlin: {
    kind: 'Null-safe fox', color: '#a45cff', move: 'Smart Cast',
    entry: 'Checks every shadow before it pounces, so it has never once tripped over a null.',
    model(b) {
      feet(b, '#5b34c9', 0.18);
      b.ball(0.34, '#8b4df0', 0, 0.38, 0, { sy: 0.95 });
      b.ball(0.24, '#ffd9b0', 0, 0.36, 0.15);
      b.ball(0.36, '#a45cff', 0, 0.86, 0.04, { sx: 1.1, sy: 0.9 });
      b.ball(0.16, '#ffd9b0', 0, 0.76, 0.32, { sx: 1.3, sy: 0.8 });
      b.ball(0.05, INK, 0, 0.81, 0.47);
      for (const s of [-1, 1]) {
        b.cone(0.16, 0.42, '#7a3ff0', s * 0.25, 1.05, 0, 12, { z: -s * 0.25 });
        b.cone(0.08, 0.24, '#ff8a4c', s * 0.245, 1.08, 0.08, 12, { z: -s * 0.25 });
      }
      b.ball(0.2, '#d65cc0', 0.3, 0.48, -0.34, { sy: 1.2 });
      b.ball(0.22, '#ff7a59', 0.42, 0.74, -0.42, { sy: 1.2 });
      b.cone(0.17, 0.36, '#ffb13d', 0.46, 0.86, -0.44, 14, { z: -0.2 });
      eyes(b, 0.17, 0.9, 0.36);
    },
  },
  java: {
    kind: 'Brewed golem', color: '#e8762c', move: 'Garbage Collect',
    entry: 'Dependable and very, very verbose. Announces its full class name before every move.',
    model(b) {
      feet(b, '#8a4a22', 0.2, 0.1, 0.16);
      b.cyl(0.46, 0.36, 0.72, '#f4efe6', 0, 0.12, 0, 32);
      b.cyl(0.47, 0.465, 0.12, '#e8762c', 0, 0.62, 0, 32);
      b.cyl(0.4, 0.4, 0.03, '#5a2f18', 0, 0.83, 0, 32);
      b.ring(0.2, 0.06, '#f4efe6', 0.52, 0.5, 0);
      for (const [x, z, h] of [[-0.14, 0, 0.3], [0.05, 0.05, 0.46], [0.2, -0.05, 0.26]]) {
        b.ball(0.08, '#ffffff', x, 0.92, z);
        b.ball(0.1, '#ffffff', x + 0.05, 0.92 + h * 0.5, z);
        b.ball(0.065, '#ffffff', x - 0.02, 0.95 + h, z);
      }
      eyes(b, 0.15, 0.46, 0.41, 0.07);
      b.ball(0.05, '#c9602a', 0, 0.33, 0.4, { sx: 1.6, sy: 0.6 });
    },
  },
  spring: {
    kind: 'Injected sprout', color: '#6db33f', move: 'Autowire',
    entry: 'Never goes looking for anything. Whatever it depends on simply turns up.',
    model(b) {
      for (let i = 0; i < 4; i++) b.ring(0.24 - i * 0.012, 0.045, '#9aa7a0', 0, 0.07 + i * 0.1, 0, { x: Math.PI / 2 + 0.12 });
      b.ball(0.38, '#6db33f', 0, 0.76, 0, { sy: 0.92 });
      b.ball(0.24, '#c8e8a8', 0, 0.68, 0.18);
      b.cyl(0.035, 0.045, 0.3, '#3f7d25', 0, 1.06, 0, 6);
      b.ball(0.22, '#8fd35a', 0.2, 1.38, 0, { sy: 0.35, z: 0.5 });
      b.ball(0.22, '#7cc548', -0.2, 1.38, 0, { sy: 0.35, z: -0.5 });
      eyes(b, 0.16, 0.84, 0.32);
    },
  },
  sql: {
    kind: 'Relational stack', color: '#3b82c4', move: 'Inner Join',
    entry: 'Gets along with any table it meets. Startle it, and it drops a few.',
    model(b) {
      feet(b, '#27527d', 0.22, 0.12, 0.15);
      ['#2f6ea8', '#3b82c4', '#5aa2de'].forEach((c, i) => {
        b.cyl(0.46, 0.46, 0.27, c, 0, 0.12 + i * 0.33, 0, 32);
        b.cyl(0.42, 0.42, 0.06, '#dfeefa', 0, 0.39 + i * 0.33, 0, 32);
      });
      for (const s of [-1, 1]) b.ball(0.12, '#2f6ea8', s * 0.54, 0.5, 0.05, { sy: 1.5 });
      eyes(b, 0.17, 0.95, 0.44);
      b.ball(0.05, '#ffcf5a', 0.32, 0.6, 0.38);
      b.ball(0.05, '#7fe08a', 0.2, 0.58, 0.43);
    },
  },
  nosql: {
    kind: 'Schemaless heap', color: '#3fae8d', move: 'Eventual Hit',
    entry: 'No two are shaped alike, and it cannot see why that would be a problem.',
    model(b) {
      b.box(0.5, 0.42, 0.44, '#3fae8d', -0.12, 0, 0, { y: 0.2, r: 0.09, seg: 3 });
      b.box(0.3, 0.3, 0.3, '#f2b84b', 0.32, 0, 0.12, { y: -0.3, r: 0.07, seg: 3 });
      b.box(0.42, 0.38, 0.4, '#58c9a6', 0.06, 0.42, 0, { y: -0.15, r: 0.07, seg: 3 });
      b.box(0.22, 0.22, 0.22, '#e2647b', -0.27, 0.42, 0.04, { y: 0.5, r: 0.07, seg: 3 });
      b.box(0.28, 0.24, 0.28, '#7a8cf0', 0.12, 0.8, -0.02, { y: 0.4, r: 0.07, seg: 3 });
      b.ball(0.12, '#ffffff', -0.04, 0.63, 0.2);
      b.ball(0.06, INK, -0.03, 0.63, 0.31);
      b.ball(0.08, '#ffffff', 0.19, 0.7, 0.18);
      b.ball(0.045, INK, 0.2, 0.7, 0.25);
    },
  },
  pcf: {
    kind: 'Foundry cloud', color: '#1fb0a0', move: 'Push',
    entry: 'Give it one gentle push and it lands in production all by itself.',
    model(b) {
      b.cyl(0.42, 0.3, 0.16, '#46555c', 0, 0.12, 0, 8);
      b.cyl(0.2, 0.05, 0.12, '#ffb648', 0, 0, 0, 8);
      b.ball(0.36, '#1fb0a0', 0, 0.58, 0);
      b.ball(0.26, '#36c9b8', -0.34, 0.5, 0.02);
      b.ball(0.28, '#36c9b8', 0.34, 0.52, 0);
      b.ball(0.22, '#6fe3d5', 0.1, 0.88, -0.04);
      eyes(b, 0.13, 0.64, 0.33);
      b.ball(0.07, '#ffb0a0', -0.3, 0.52, 0.25, { sz: 0.4 });
      b.ball(0.07, '#ffb0a0', 0.32, 0.53, 0.25, { sz: 0.4 });
    },
  },
  aws: {
    kind: 'Region cloud', color: '#ff9b2f', move: 'Auto Scale',
    entry: 'Grows whenever it gets busy. Knows hundreds of services and most of their names.',
    model(b) {
      b.ball(0.44, '#f7f8fb', 0, 0.62, 0);
      b.ball(0.32, '#e6eaf2', -0.42, 0.52, 0);
      b.ball(0.34, '#e6eaf2', 0.42, 0.52, 0);
      b.ball(0.26, '#ffffff', -0.2, 0.96, -0.02);
      b.ball(0.3, '#ffffff', 0.18, 1, -0.05);
      b.ring(0.24, 0.045, '#ff9b2f', 0, 0.56, 0.38, { z: Math.PI + 0.3, x: 0.1 }, Math.PI - 0.6);
      b.cone(0.09, 0.16, '#ff9b2f', 0.25, 0.44, 0.4, 4, { z: -0.7 });
      eyes(b, 0.15, 0.74, 0.4);
      for (const x of [-0.25, 0, 0.25]) b.cone(0.07, 0.2, '#ff9b2f', x, 0.02, 0, 5, { x: Math.PI });
    },
  },
  'c#': {
    kind: 'Sharp hedgehog', color: '#8a3fc0', move: 'LINQ Lash',
    entry: 'Sharp on every side, strongly typed, and surprisingly fond of brackets.',
    model(b) {
      feet(b, '#e8c9a8', 0.18, 0.16, 0.12);
      b.ball(0.42, '#6c2ba0', 0, 0.46, -0.08);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
        const a = (i - 2) * 0.55, e = 0.5 + j * 0.65;
        const x = Math.sin(a) * Math.cos(e - 0.5) * 0.36, y = 0.5 + Math.cos(a) * 0.34, z = -0.05 - j * 0.17;
        b.cone(0.1, 0.36, j % 2 ? '#b56ae6' : '#8a3fc0', x, y - 0.1, z, 10, { x: -e * 0.8, z: -a });
      }
      b.ball(0.28, '#f1d8bc', 0, 0.45, 0.2);
      b.cone(0.09, 0.2, '#f1d8bc', 0, 0.32, 0.52, 6, { x: Math.PI / 2 });
      b.ball(0.05, INK, 0, 0.42, 0.63);
      eyes(b, 0.13, 0.54, 0.42, 0.06);
    },
  },
  scala: {
    kind: 'Recursive serpent', color: '#d8343f', move: 'Tail Call',
    entry: 'Half functional, half object-oriented, and made entirely of smaller versions of itself.',
    model(b) {
      // Tail on the ground, two and a bit coils, then the neck rises from the middle
      const mix = (p, q, k) => p + (q - p) * k, ease = k => k * k * (3 - 2 * k);
      const path = t => {
        const a = t * 15.4 + 3.45, k = ease(Math.min(1, Math.max(0, (t - 0.7) / 0.3)));
        const r = mix(0.5, 0.3, t), y = 0.05 + 0.42 * t;
        return [mix(Math.sin(a) * r, 0, k), y + 0.5 * k * k, mix(Math.cos(a) * r, 0.14, k)];
      };
      const wide = t => 0.02 + 0.125 * Math.min(1, t * 3.2) ** 0.7 - 0.02 * Math.max(0, t - 0.8) * 5;
      for (let i = 0; i < 18; i++) b.tube(path, wide, i % 2 ? '#d8343f' : '#a81e2d', i / 18, (i + 1) / 18);
      b.ball(0.26, '#e94b55', 0, 1.06, 0.18, { sz: 1.15 });
      b.ball(0.15, '#ffd2c2', 0, 0.98, 0.36, { sx: 1.2, sy: 0.6 });
      b.box(0.03, 0.02, 0.2, '#ffb13d', 0, 0.96, 0.52);
      eyes(b, 0.14, 1.12, 0.4, 0.06);
    },
  },
};

const GENERIC = {
  kind: 'Undocumented slime', color: '#6c8a99', move: 'Workaround',
  entry: 'Nobody remembers adding it, but nothing builds without it.',
  model(b) {
    b.ball(0.45, '#6c8a99', 0, 0.36, 0, { sy: 0.85 });
    b.ball(0.24, '#8fb0c0', -0.1, 0.7, 0);
    eyes(b, 0.15, 0.45, 0.4);
  },
};

export function creature(name) {
  const def = DEX[name.toLowerCase()] || GENERIC;
  return { name, ...def, build() { const b = new Build(); def.model(b); return b.group(); } };
}
