// Colours, light and scenery for each world.

import { Group, MeshBasicMaterial, MeshStandardMaterial } from './lib/three.min.js';
import * as tex from './textures.js';
import {
  air, bridge, butterfly, flock, paperPlane, rainbow, sailboat, shaft, traffic, tufts, waterfall, windmill,
} from './nature.js';
import {
  ball, box, campus, castle, cone, crystal, cyl, gable, halo, lamp, mat, mesh, plane, rbox, scatter, tree,
} from './models.js';

export const THEMES = {
  grass: {
    sky: ['#2b7fe0', '#8fd3f7', '#e8f8f2'], fog: '#c4e8f2', fogRange: [45, 150],
    sun: ['#fff0cf', 3.1], fill: ['#cfe9ff', '#8fae62', 1.5], glare: '#fff6d0',
    cap: '#69c748', drip: '#7fd95a', body: ['soil', '#cf8a52', '#bd7743'],
    brick: ['#dd7548', '#8f3f2a'], pipe: '#2f6fe4', trim: '#f0594a', accent: '#2f6fe4',
    bug: '#8a4be8', floor: ['#1f93cc', -4.2, '#4cc3e4', '#e8fbff'], pill: '#2f6fe4',
    turf: 'grass', blade: '#62c443', look: { glow: 0.3, floor: 1.35, edge: 0.14 },
  },
  cave: {
    sky: ['#241c58', '#241c58', '#241c58'], fog: '#241c58', fogRange: [28, 74],
    sun: ['#a9b4ff', 1.15], fill: ['#8a86ff', '#3b2a66', 1.5], lantern: 15,
    cap: '#7a68d8', drip: '#8f7cec', body: ['rock', '#4b4590', '#40397f'],
    brick: ['#5c7fd6', '#2a3470'], pipe: '#f0a63c', trim: '#5c4fd0', accent: '#58e6ff',
    bug: '#d9488f', floor: ['#1a3a9c', -4.2, '#2f6be0', '#7df0ff'], pill: '#5c4fd0',
    turf: 'rock', blade: '#48d8e8', bladeGlow: 0.35, look: { glow: 0.42, floor: 0.85, edge: 0.3 },
  },
  sky: {
    sky: ['#3a6fe6', '#a8ccff', '#ffd6dd'], fog: '#dfe6ff', fogRange: [45, 150],
    sun: ['#fff3dd', 2.7], fill: ['#dbe8ff', '#ffd9d0', 1.7], glare: '#ffffff',
    cap: '#ffffff', drip: '#ffffff', body: ['cloud', '#f3ebff', '#dfd5fb'],
    brick: ['#ff9478', '#c04f45'], pipe: '#ff7d6b', trim: '#2ec4b6', accent: '#2ec4b6',
    bug: '#8a4be8', floor: null, pill: '#d94f3f',
    turf: 'cloud', look: { glow: 0.2, floor: 1.5, edge: 0.1 },
  },
  road: {
    sky: ['#191b52', '#7a4a9e', '#ff9c78'], fog: '#a4608f', fogRange: [38, 130],
    sun: ['#ffc4a0', 2.1], fill: ['#9a9cff', '#7a4a6e', 1.55], glare: '#ffb890', stars: 1,
    cap: '#525873', drip: '#d9deee', body: ['concrete', '#868dab', '#9aa1bd', '#6d7391'],
    brick: ['#6f86d8', '#343c78'], pipe: '#2ec4b6', trim: '#3d56c9', accent: '#ffd25e',
    bug: '#e8508f', floor: null, pill: '#3d56c9',
    look: { glow: 0.42, floor: 1.1, edge: 0.26 },
  },
  garden: {
    sky: ['#5fa9ea', '#ffd0c4', '#fff1da'], fog: '#ffe0d2', fogRange: [45, 150],
    sun: ['#ffe2bd', 2.9], fill: ['#ffe9e4', '#a7b46a', 1.5], glare: '#fff0c8',
    cap: '#86cf5c', drip: '#9be070', body: ['azulejo', '#fbf8ef', '#2f62c9', '#f2b63c'],
    brick: ['#ee8a5a', '#a54b34'], pipe: '#2f62c9', trim: '#2f62c9', accent: '#2f62c9',
    bug: '#8a4be8', floor: ['#4bb2d8', -4.2, '#8fdcea', '#fff6e8'], pill: '#2f62c9',
    turf: 'grass', blade: '#7ccb50', look: { glow: 0.3, floor: 1.35, edge: 0.14 },
  },
};

const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

function clouds(group, rnd, width, tint = '#ffffff', y = [7, 17]) {
  const puffs = [];
  for (let x = -20; x < width + 40; x += 9 + rnd() * 9) {
    const cy = y[0] + rnd() * (y[1] - y[0]);
    const cz = -26 - rnd() * 34;
    const s = 1.3 + rnd() * 1.5;
    for (const [dx, dy, r] of [[-1.5, -0.1, 0.8], [-0.6, 0.35, 1.1], [0.6, 0.2, 1.2], [1.6, -0.15, 0.75], [0, -0.35, 0.95]]) {
      puffs.push({ p: [x + dx * s, cy + dy * s, cz], s: [r * s, r * s * 0.78, r * s * 0.7] });
    }
  }
  return scatter(ball(1, 18), mat(tint, { roughness: 1, emissive: tint, emissiveIntensity: 0.22 }), puffs, group, false);
}

// `clear` lists the x of anything that stands where the front hills would swallow it.
function hills(group, rnd, width, tones, leaves, village, clear = []) {
  const crowns = [];
  const trunks = [];
  const homes = [];
  const roofs = [];
  const panes = [];
  tones.forEach(([a, b], row) => {
    const list = [];
    const z = -13 - row * 15;
    for (let x = -30; x < width + 50; x += 9 + rnd() * 8 + row * 3) {
      const r = 5 + rnd() * 5 + row * 3;
      const p = [x, -6 - row, z - rnd() * 6];
      const s = [r * (0.75 + rnd() * 0.3), r * (0.95 + rnd() * 0.75), r * 0.8];
      if (row === 0 && clear.some((c) => Math.abs(c - x) < s[0] + 1.8)) continue;
      list.push({ p, s });
      // Little trees standing on the side that faces us
      for (let i = 0; row < 2 && i < 5; i++) {
        const [u, v] = [(rnd() - 0.5) * 1.5, 0.95 + rnd() * 0.5];
        const at = [p[0] + Math.sin(u) * Math.cos(v) * s[0], p[1] + Math.sin(v) * s[1], p[2] + Math.cos(u) * Math.cos(v) * s[2]];
        const k = 0.42 + rnd() * 0.4;
        trunks.push({ p: [at[0], at[1] + k * 0.4, at[2]], s: k });
        crowns.push({ p: [at[0], at[1] + k * 1.5, at[2]], s: [k * 0.85, k, k * 0.85], c: pick(rnd, leaves[row]) });
      }
      // A hamlet near the top of some, where the slope is gentle
      const count = row < 2 && rnd() < village.often ? 2 + Math.floor(rnd() * 3) : 0;
      const first = (rnd() - 0.5) * 0.7;
      for (let i = 0; i < count; i++) {
        const [u, v] = [first + (i - (count - 1) / 2) * 0.62, 1.06 + (i % 2) * 0.13 + rnd() * 0.04];
        const at = [p[0] + Math.sin(u) * Math.cos(v) * s[0], p[1] + Math.sin(v) * s[1], p[2] + Math.cos(u) * Math.cos(v) * s[2]];
        const [w, h] = [0.95 + rnd() * 0.35, 0.8 + rnd() * 0.35];
        homes.push({ p: [at[0], at[1] + h / 2 - 0.35, at[2]], s: [w, h + 0.7, 0.9], c: pick(rnd, village.walls) });
        roofs.push({ p: [at[0], at[1] + h + 0.27, at[2]], s: [w * 0.82, 1, 0.8], c: pick(rnd, village.roofs) });
        for (const dx of [-0.42, 0, 0.42]) {
          const lean = Math.sin(u) * dx * w; // follow the slope down, away from the top
          crowns.push({ p: [at[0] + dx * w, at[1] - 0.12 - lean * 1.1, at[2] + 0.52], s: 0.26 + rnd() * 0.1, c: pick(rnd, leaves[row]) });
        }
        for (const dx of [-0.24, 0.24]) panes.push({ p: [at[0] + dx * w, at[1] + h * 0.55, at[2] + 0.46], s: [0.2, 0.28, 0.04], c: village.pane });
      }
    }
    const m = new MeshStandardMaterial({ map: tex.stripes(a, b), roughness: 0.95 });
    m.map.repeat.set(3, 1);
    scatter(ball(1, 32), m, list, group, false);
  });
  scatter(cyl(0.16, 0.22, 1.4, 6), '#7d5a44', trunks, group, false);
  scatter(ball(1, 12), mat('#ffffff', { roughness: 0.9 }), crowns, group, false);
  scatter(box(1, 1, 1), mat('#ffffff', { roughness: 0.9 }), homes, group, false);
  scatter(gable(), mat('#ffffff', { roughness: 0.8 }), roofs, group, false);
  scatter(box(1, 1, 1), mat('#ffffff', { roughness: 0.4 }), panes, group, false);
}

// Spots on solid ground, away from anything the player needs to see.
function spots(level, rnd, step, z) {
  const busy = [...level.signs.map((s) => s.x), ...level.decor.map((d) => d.x)];
  const out = [];
  for (let x = 1; x < level.width - 1; x += step * (0.6 + rnd() * 0.8)) {
    const ix = Math.floor(x);
    const h = level.heights[ix];
    if (h == null || level.heights[ix - 1] !== h || level.heights[ix + 1] !== h) continue;
    if (busy.some((b) => Math.abs(b - x) < 3.4)) continue;
    out.push([x, h, z[0] + rnd() * (z[1] - z[0])]);
  }
  return out;
}

function greenery(group, level, rnd, live, kinds, petals) {
  for (const [x, y, z] of spots(level, rnd, 6, [-2.2, -1.9])) {
    const t = tree(pick(rnd, kinds), 0.75 + rnd() * 0.45);
    t.position.set(x, y, z);
    t.rotation.y = rnd() * 6;
    group.add(t);
    const p = rnd() * 6;
    live.push((time) => { t.rotation.z = Math.sin(time * 1.2 + p) * 0.025; });
  }
  const bush = [];
  for (const [x, y, z] of spots(level, rnd, 5, [-1.7, -1.4])) {
    for (const [dx, r] of [[-0.45, 0.36], [0, 0.52], [0.48, 0.38]]) bush.push({ p: [x + dx, y + r * 0.45, z], s: r, c: pick(rnd, ['#4fae47', '#5dc052', '#6cce5e']) });
  }
  scatter(ball(1, 16), '#ffffff', bush, group);
  const heads = [];
  const hearts = [];
  const stems = [];
  for (const [x, y, z] of spots(level, rnd, 1.7, [0.85, 1.2])) {
    const c = pick(rnd, petals);
    stems.push({ p: [x, y + 0.12, z] });
    hearts.push({ p: [x, y + 0.29, z + 0.05], s: 0.055 });
    for (let i = 0; i < 5; i++) heads.push({ p: [x + Math.cos(i * 1.257) * 0.085, y + 0.29 + Math.sin(i * 1.257) * 0.085, z], s: 0.06, c });
  }
  scatter(cyl(0.02, 0.02, 0.26, 5), '#3f9a45', stems, group, false);
  scatter(ball(1, 8), '#ffffff', heads, group, false);
  scatter(ball(1, 8), '#ffc83d', hearts, group, false);
}

function boats(group, live, level, rnd) {
  for (let x = 4; x < level.width; x += 17 + rnd() * 12) {
    const b = sailboat(pick(rnd, ['#f0594a', '#2f62c9', '#ffc83d', '#2ec4b6']));
    const [z, p, s] = [-9 - rnd() * 9, rnd() * 6, 0.9 + rnd() * 0.5];
    b.scale.setScalar(s);
    group.add(b);
    live.push((t) => {
      b.position.set(x + Math.sin(t * 0.09 + p) * 7, -4 + Math.sin(t * 1.4 + p) * 0.12, z);
      b.rotation.z = Math.sin(t * 1.1 + p) * 0.06;
    });
  }
}

// Tufts along the front and back edges, where they do not hide anything.
function lawn(group, level, rnd, theme) {
  if (!theme.blade) return;
  const list = [];
  level.heights.forEach((h, x) => {
    if (h == null) return;
    const ends = level.heights[x - 1] !== h || level.heights[x + 1] !== h;
    const n = level.theme === 'cave' ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const at = x + (ends ? 0.25 + rnd() * 0.5 : rnd());
      if (rnd() > 0.35) list.push([at, h, 1.02 + rnd() * 0.25, 0.32 + rnd() * 0.34]);
      if (rnd() > 0.4) list.push([at, h, -1.2 - rnd() * 1.1, 0.7 + rnd() * 0.7]);
    }
  });
  tufts(group, list, theme.blade, theme.bladeGlow);
}

const scenery = {
  grass(group, level, rnd, live) {
    hills(group, rnd, level.width, [['#2f9d7c', '#39aa88'], ['#5cb9a4', '#69c4af'], ['#93d3cb', '#a0dbd3']], [['#1f8566', '#27946f', '#48ad6a'], ['#4aa78f', '#58b59b']],
      { often: 0.4, walls: ['#fff8ea', '#ffeccb', '#f6f4ff'], roofs: ['#e2603f', '#d9704a'], pane: '#3f7fae' });
    clouds(group, rnd, level.width);
    greenery(group, level, rnd, live, ['round', 'round', 'pine'], ['#ff6f61', '#ffffff', '#ffd23f', '#b48cff']);
    const b = bridge(96);
    b.position.set(level.width * 0.42, 1.5, -44);
    b.rotation.y = 0.1;
    group.add(b);
    boats(group, live, level, rnd);
    for (let i = 0; i < 3; i++) live.push(flock(group, 25 + i * 45, 9 + rnd() * 3, -14 - rnd() * 8, 5, '#ffffff', rnd));
    for (const [x, y, z] of spots(level, rnd, 11, [-1.5, -1.1])) live.push(butterfly(group, x, y, z, pick(rnd, ['#ff8a3d', '#ffffff', '#7ab8ff', '#ffd23f']), rnd() * 9));
  },

  cave(group, level, rnd, live) {
    const rocks = [];
    const spikes = [];
    for (let x = -12; x < level.width + 20; x += 2.6 + rnd() * 2) {
      const s = 1 + rnd() * 1.6;
      spikes.push({ p: [x, 13.5 - rnd() * 1.5, -5 - rnd() * 8], s: [s, 1.6 + rnd() * 2, s], rz: Math.PI, c: pick(rnd, ['#3b3480', '#463e92', '#322c70']) });
      rocks.push({ p: [x * 1.1, -5 + rnd() * 2, -10 - rnd() * 16], s: [1.6 + rnd() * 2.5, 3 + rnd() * 7, 2], c: pick(rnd, ['#352f78', '#2c2768', '#403888']) });
    }
    scatter(cone(1, 2.4, 9), mat('#ffffff', { roughness: 0.9 }), spikes, group, false);
    scatter(ball(1, 9), mat('#ffffff', { roughness: 0.9, flatShading: true }), rocks, group, false);
    const roof = mesh(box(level.width + 160, 6, 90), mat('#2c2668', { roughness: 1 }), level.width / 2, 17.4, -46, group, false);
    roof.receiveShadow = false;
    const colors = ['#58e6ff', '#ff6ad5', '#8dff9a', '#ffb347'];
    for (const [x, y, z] of spots(level, rnd, 6.5, [-2.2, -1.8])) {
      const c = crystal(pick(rnd, colors), 4, 1 + Math.floor(rnd() * 9));
      c.position.set(x, y, z);
      c.scale.setScalar(0.8 + rnd() * 0.7);
      group.add(c);
    }
    for (let x = 0; x < level.width; x += 13 + rnd() * 8) {
      const c = crystal(pick(rnd, colors), 5, 1 + Math.floor(rnd() * 9));
      c.position.set(x, -5.6, -9 - rnd() * 8);
      c.scale.setScalar(3 + rnd() * 2.6);
      group.add(c);
    }
    const caps = [];
    const stalks = [];
    for (const [x, y, z] of spots(level, rnd, 4.5, [0.8, 1.15])) {
      const s = 0.16 + rnd() * 0.14;
      stalks.push({ p: [x, y + s, z], s });
      caps.push({ p: [x, y + s * 1.9, z], s: [s * 1.25, s * 0.8, s * 1.25], c: pick(rnd, colors) });
    }
    for (let x = 10; x < level.width; x += 21 + rnd() * 12) {
      const w = 2.2 + rnd() * 2;
      const f = waterfall(pick(rnd, ['#58d8ff', '#7a9cff']), w, 18);
      f.root.position.set(x, 5, -9.2 - rnd() * 3);
      group.add(f.root);
      halo('#6fdcff', 9, x, -3.4, f.root.position.z + 0.6, group, 0.4);
      live.push(f.update);
    }
    for (let x = 4; x < level.width; x += 15 + rnd() * 9) {
      const s = shaft('#8f9cff', 4 + rnd() * 3, 20, 0.2);
      s.position.set(x, 6.5, -4.5);
      s.rotation.z = -0.28;
      group.add(s);
    }
    scatter(cyl(0.3, 0.4, 2, 8), '#efe6ff', stalks, group, false);
    scatter(ball(1, 14), mat('#ffffff', { roughness: 0.4, emissive: '#8a7cff', emissiveIntensity: 0.35 }), caps, group, false);
  },

  sky(group, level, rnd, live) {
    clouds(group, rnd, level.width, '#ffffff', [-6, 15]);
    const sea = [];
    for (let x = -30; x < level.width + 50; x += 3.2) for (let r = 0; r < 4; r++) {
      const s = 3 + rnd() * 2.4;
      sea.push({ p: [x + rnd() * 3, -9 - rnd() * 1.4, -9 - r * 9 - rnd() * 4], s: [s * 1.3, s * 0.75, s] });
    }
    scatter(ball(1, 16), mat('#f4efff', { roughness: 1, emissive: '#cfd8ff', emissiveIntensity: 0.25 }), sea, group, false);
    const r = rainbow();
    r.position.set(level.width * 0.5, -17, -62);
    r.scale.setScalar(1.25);
    group.add(r);
    for (let x = 8; x < level.width; x += 21) live.push(paperPlane(group, x, 7 + rnd() * 3.5, -6 - rnd() * 5, rnd() * 9));
    // Balloons
    for (let x = 14; x < level.width; x += 24 + rnd() * 14) {
      const b = new Group();
      const c = pick(rnd, ['#ff7d6b', '#ffc83d', '#2ec4b6', '#7a8cff']);
      const top = mesh(ball(1.5, 28), new MeshStandardMaterial({ map: tex.stripes(c, '#ffffff'), roughness: 0.5 }), 0, 0, 0, b, false);
      top.scale.y = 1.15;
      mesh(cone(0.95, 1.1, 24), c, 0, -1.65, 0, b, false).rotation.x = Math.PI;
      mesh(rbox(0.6, 0.45, 0.6, 0.08), '#a8693c', 0, -2.7, 0, b, false);
      b.position.set(x, 5 + rnd() * 5, -15 - rnd() * 10);
      b.userData.bob = rnd() * 6;
      group.add(b);
      (group.userData.bobbing ||= []).push(b);
    }
  },

  road(group, level, rnd, live) {
    // Dim and cool, so windows never read as coins.
    const lit = ['#8f7fd0', '#7f8fdc', '#b58ac4', '#c99aa8'];
    for (let row = 0; row < 3; row++) {
      const wall = ['#2b2a5e', '#443a78', '#6b4c8c'][row];
      for (let v = 0; v < 3; v++) {
        const list = [];
        for (let x = -30 + v * 4; x < level.width + 60; x += 9 + rnd() * 8 + row * 2) {
          const h = 6 + rnd() * 9 + row * 4;
          list.push({ p: [x + rnd() * 3, -9 + h / 2, -17 - row * 13 - rnd() * 5], s: [3 + rnd() * 2.5, h, 3] });
        }
        const map = tex.windows(row * 3 + v + 1, wall, lit);
        scatter(box(1, 1, 1), new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.75 - row * 0.15, roughness: 0.8 }), list, group, false);
      }
    }
    live.push(traffic(group, level.width, rnd));
    // Hills on the horizon and lamps along the road
    const far = [];
    for (let x = -60; x < level.width + 90; x += 16) far.push({ p: [x, -16, -72], s: [15, 17 + rnd() * 9, 6] });
    scatter(ball(1, 18), mat('#8d5596', { roughness: 1 }), far, group, false);
    for (let x = 6; x < level.width - 12; x += 11) {
      if (level.heights[x] == null || level.heights[x + 1] == null || level.signs.some((s) => Math.abs(s.x - x) < 3)) continue;
      const l = lamp();
      l.position.set(x, 0, -2.3);
      group.add(l);
    }
    const posts = [];
    const rails = [];
    level.heights.forEach((h, x) => {
      if (h == null) return;
      if (x % 2 === 0) posts.push({ p: [x + 0.5, h + 0.3, -2.45] });
      rails.push({ p: [x + 0.5, h + 0.5, -2.4] });
    });
    scatter(box(0.12, 0.6, 0.12), '#59607c', posts, group);
    scatter(box(1.01, 0.22, 0.07), mat('#dfe4ee', { metalness: 0.5, roughness: 0.3 }), rails, group);
  },

  garden(group, level, rnd, live) {
    const mills = [];
    for (let x = 16; x < level.width - 12; x += 27 + rnd() * 10) mills.push(x);
    hills(group, rnd, level.width, [['#e58f6a', '#ec9d79'], ['#f0b48f', '#f5c09e'], ['#f5cdbb', '#f9d8c9']], [['#c9704f', '#d98a52', '#8fae5a'], ['#e0987a', '#d9a878']],
      { often: 0.75, walls: ['#fffaf0', '#fffaf0', '#ffe9c4', '#dcecff'], roofs: ['#c9482f', '#d95f3c'], pane: '#2f62c9' }, mills);
    clouds(group, rnd, level.width, '#fff4ee');
    greenery(group, level, rnd, live, ['blossom', 'blossom', 'round'], ['#ff8fab', '#ffffff', '#ffd23f', '#6f8cff']);
    boats(group, live, level, rnd);
    for (const x of mills) {
      const m = windmill();
      const k = 1 + rnd() * 0.35;
      m.root.position.set(x, -1.6, -11.5 - rnd() * 3);
      m.root.scale.setScalar(k);
      mesh(ball(1, 28), mat('#d9825e', { roughness: 0.95 }), x, -4.6, m.root.position.z, group, false).scale.set(5, 3.3 + k * 0.1, 3.4);
      group.add(m.root);
      const v = 0.5 + rnd() * 0.4;
      live.push((t) => { m.rotor.rotation.z = -t * v; });
    }
    live.push(flock(group, 60, 11, -18, 7, '#ffffff', rnd));
  },
};

export function dress(group, level, rnd) {
  const live = [];
  scenery[level.theme](group, level, rnd, live);
  live.push(air(group, level.theme, rnd));
  lawn(group, level, rnd, THEMES[level.theme]);

  for (const d of level.decor) {
    if (d.kind === 'campus') {
      const c = campus();
      c.position.set(d.x, -0.6, -8.5);
      group.add(c);
      mesh(rbox(13, 6, 7, 0.4), '#69c748', d.x, -3.6, -8.5, group, false);
    }
    if (d.kind === 'blackboard') {
      mesh(rbox(6.6, 3.5, 0.2, 0.08), '#a8693c', d.x, 2.7, -2.2, group);
      const m = new MeshBasicMaterial({ map: tex.blackboard() });
      mesh(plane(6.2, 3.1), m, d.x, 2.7, -2.08, group, false);
      mesh(rbox(2, 0.12, 0.3, 0.04), '#8a5530', d.x, 0.98, -2, group);
      for (const s of [-2.8, 2.8]) mesh(cyl(0.08, 0.1, 1.2, 8), '#8a5530', d.x + s, 0.5, -2.2, group);
    }
    if (d.kind === 'castle') {
      const c = castle();
      c.root.position.set(d.x, 0, -2.6);
      group.add(c.root);
      mesh(rbox(14, 8, 8, 0.4), '#86cf5c', d.x, -4.05, -5, group, false);
      live.push((t) => c.pennants.forEach((p, i) => { p.rotation.y = Math.sin(t * 5 + i) * 0.35; }));
    }
  }
  for (const b of group.userData.bobbing || []) {
    const y = b.position.y;
    live.push((t) => { b.position.y = y + Math.sin(t * 0.5 + b.userData.bob) * 0.7; });
  }
  if (level.theme === 'cave') halo('#7a68ff', 60, level.width / 2, 2, -30, group, 0.35);
  return live;
}
