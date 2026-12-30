// Things that move on their own: water, grass, boats, birds, falling petals.

import {
  AdditiveBlending, Color, ConeGeometry, DoubleSide, ExtrudeGeometry, Group, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, ShaderMaterial, Shape, TorusGeometry, TubeGeometry, CatmullRomCurve3, Vector3,
} from './lib/three.min.js';
import * as tex from './textures.js';
import { ball, box, cone, cyl, mat, mesh, place, rbox, scatter } from './models.js';

/* ---------- Water ---------- */

const NOISE = `
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
  }
  float cells(vec2 p, float t){
    vec2 i = floor(p), f = fract(p);
    float a = 9., b = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(x, y);
      vec2 o = vec2(hash(i + g), hash(i + g + 17.));
      o = .5 + .42 * sin(t + 6.283 * o);
      float d = length(g + o - f);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return b - a;
  }`;

export function water(width, theme, scene) {
  const m = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      deep: { value: new Color(theme.floor[0]) }, light: { value: new Color(theme.floor[2]) },
      line: { value: new Color(theme.floor[3]) },
      fogColor: { value: scene.fog.color }, fogNear: { value: scene.fog.near }, fogFar: { value: scene.fog.far },
    },
    vertexShader: `
      varying vec3 w; varying float z;
      void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; vec4 q = viewMatrix * p; z = -q.z; gl_Position = projectionMatrix * q; }`,
    fragmentShader: `
      varying vec3 w; varying float z;
      uniform float time, fogNear, fogFar;
      uniform vec3 deep, light, line, fogColor;
      ${NOISE}
      void main(){
        vec2 p = w.xz * vec2(.5, .8);
        float n = noise(p * .35 + time * .08) * .6 + noise(p * .9 - time * .12) * .4;
        vec3 c = mix(deep, light, smoothstep(.25, .8, n));
        vec2 q = p * .62 + vec2(n * .9, time * .06);
        float e = cells(q, time * .7);
        c = mix(c, line, (1. - smoothstep(.03, .11, e)) * .55 * smoothstep(75., 35., z));
        float g = noise(p * 5. + vec2(time * 1.1, -time * .7));
        c += line * smoothstep(.86, .95, g * (.75 + .35 * n)) * 1.6 * smoothstep(95., 45., z);
        c = mix(c, fogColor, smoothstep(fogNear, fogFar, z));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  });
  const s = mesh(new PlaneGeometry(width + 240, 110), m, width / 2, theme.floor[1], -53.7, null, false);
  s.rotation.x = -Math.PI / 2;
  return { surface: s, update: (t) => { m.uniforms.time.value = t; } };
}

export function waterfall(color, w, h) {
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    uniforms: { time: { value: 0 }, color: { value: new Color(color) } },
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 v; uniform float time; uniform vec3 color;
      ${NOISE}
      void main(){
        float n = noise(vec2(v.x * 9., v.y * 5. + time * 2.6)) * .6 + noise(vec2(v.x * 24., v.y * 9. + time * 4.2)) * .4;
        float edge = smoothstep(0., .14, v.x) * smoothstep(1., .86, v.x);
        vec3 c = color * (.45 + n * 1.25);
        c += color * smoothstep(.16, 0., v.y) * 1.5;
        gl_FragColor = vec4(c, edge * (.5 + n * .45));
        #include <colorspace_fragment>
      }`,
  });
  const g = mesh(new PlaneGeometry(w, h), m, 0, 0, 0, null, false);
  return { root: g, update: (t) => { m.uniforms.time.value = t; } };
}

/* ---------- Ground ---------- */

// Lay a texture out in world units, whatever the size of the box.
export function worldUV(geometry, x0, y0, scale = 4) {
  const g = geometry.clone();
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i) + x0, p.getY(i) + y0, p.getZ(i)];
    if (Math.abs(n.getY(i)) > 0.6) uv.setXY(i, x / scale, z / scale);
    else if (Math.abs(n.getX(i)) > 0.75) uv.setXY(i, z / scale, y / scale);
    else uv.setXY(i, x / scale, y / scale);
  }
  return g;
}

const clocks = [];
export const tick = (t) => { for (const c of clocks) c.value = t; };

const blades = {};
export function tufts(group, spots, color, glow = 0) {
  if (!spots.length) return;
  const id = color + glow;
  if (!blades[id]) {
    const time = { value: 0 };
    clocks.push(time);
    const m = new MeshStandardMaterial({ color, roughness: 0.8, emissive: color, emissiveIntensity: glow });
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = time;
      s.vertexShader = `uniform float uTime;\n${s.vertexShader}`.replace('#include <begin_vertex>', `
        vec3 transformed = position;
        float sway = sin(uTime * 2.1 + instanceMatrix[3].x * .55) * .5 + sin(uTime * 3.7 + instanceMatrix[3].x * 1.7) * .22;
        transformed.x += sway * position.y * position.y * 1.7;`);
    };
    blades[id] = m;
  }
  const g = blades.shape ||= (() => {
    const c = new ConeGeometry(0.045, 0.42, 4);
    c.translate(0, 0.2, 0);
    return c;
  })();
  const items = [];
  for (const [x, y, z, s] of spots) {
    for (let i = 0; i < 4; i++) {
      items.push({ p: [x + (i - 1.5) * 0.07 * s, y - 0.02, z + (i % 2) * 0.06], s: [s, s * (0.75 + ((i * 37 + x * 13) % 10) * 0.05), s], rz: (1.5 - i) * 0.22 });
    }
  }
  const inst = scatter(g, blades[id], items, group);
  inst.castShadow = false;
}

/* ---------- Things on the horizon ---------- */

// A red suspension bridge, like the one across the Tejo from the campus.
export function bridge(length) {
  const g = new Group();
  const red = mat('#d8503f', { roughness: 0.7 });
  const span = length / 2;
  mesh(rbox(length, 0.7, 2.6, 0.1), red, 0, 0, 0, g, false);
  const ribs = [];
  for (let x = -span; x < span; x += 1.6) ribs.push({ p: [x, -0.85, 1.1], rz: (Math.round(x / 1.6) % 2 ? 1 : -1) * 0.75 });
  scatter(box(0.16, 2, 0.16), red, ribs, g, false);
  mesh(rbox(length, 0.24, 0.3, 0.05), red, 0, -1.7, 1.1, g, false);
  const towers = [-length * 0.24, length * 0.24];
  for (const x of towers) {
    for (const z of [-1.2, 1.2]) mesh(rbox(0.9, 20, 0.7, 0.1), red, x, 3, z, g, false);
    for (const y of [3.5, 7.5, 11.5]) mesh(rbox(0.7, 0.6, 2.6, 0.1), red, x, y, 0, g, false);
    mesh(rbox(3, 5, 4.4, 0.2), '#d9d2c4', x, -8.6, 0, g, false);
  }
  const high = 12.6;
  const cable = (x) => {
    const [a, b] = towers;
    if (x < a) { const t = (x + span) / (a + span); return 0.4 + (high - 0.4) * t * t; }
    if (x > b) { const t = (span - x) / (span - b); return 0.4 + (high - 0.4) * t * t; }
    return 1.4 + (high - 1.4) * (x / b) ** 2;
  };
  const pts = [];
  for (let i = 0; i <= 60; i++) { const x = -span + (i / 60) * length; pts.push(new Vector3(x, cable(x), 1.2)); }
  mesh(new TubeGeometry(new CatmullRomCurve3(pts), 90, 0.13, 6), red, 0, 0, 0, g, false);
  const ropes = [];
  for (let x = -span + 1.6; x < span; x += 1.6) ropes.push({ p: [x, cable(x) / 2, 1.2], s: [1, Math.max(0.05, cable(x)), 1] });
  scatter(box(0.06, 1, 0.06), red, ropes, g, false);
  return g;
}

export function sailboat(color) {
  const g = new Group();
  const s = new Shape();
  s.moveTo(-1.1, 0.5); s.lineTo(1.25, 0.5); s.quadraticCurveTo(0.95, -0.15, 0.5, -0.2); s.lineTo(-0.8, -0.2); s.closePath();
  const hull = new ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 3 });
  hull.translate(0, 0, -0.3);
  mesh(hull, color, 0, 0, 0, g, false);
  mesh(cyl(0.05, 0.05, 3.4, 8), '#8a5a3a', 0, 2.1, 0, g, false);
  const sail = (pts, c) => {
    const f = new Shape();
    pts.forEach(([x, y], i) => f[i ? 'lineTo' : 'moveTo'](x, y));
    f.closePath();
    mesh(new ExtrudeGeometry(f, { depth: 0.05, bevelEnabled: false }), c, 0, 0, 0, g, false);
  };
  sail([[-0.12, 0.9], [-0.12, 3.6], [-1.35, 0.9]], '#ffffff');
  sail([[0.12, 0.9], [0.12, 3.2], [1.15, 0.9]], '#ffe9c9');
  return g;
}

export function windmill() {
  const g = new Group();
  mesh(cyl(1.15, 1.45, 3.6, 28), mat('#ffffff', { roughness: 0.8 }), 0, 1.8, 0, g, false);
  mesh(cyl(1.42, 1.49, 0.6, 28), '#2f62c9', 0, 0.3, 0, g, false);
  mesh(cone(1.4, 1.5, 28), '#e2603f', 0, 4.35, 0, g, false);
  mesh(rbox(0.7, 1.2, 0.2, 0.08), '#2f62c9', 0, 0.75, 1.36, g, false);
  mesh(rbox(0.5, 0.5, 0.2, 0.08), '#5fa8cf', 0, 2.5, 1.2, g, false);
  const rotor = new Group();
  rotor.position.set(0, 3.5, 1.5);
  g.add(rotor);
  mesh(ball(0.2), '#8a5a3a', 0, 0, 0, rotor, false);
  for (let i = 0; i < 4; i++) {
    const arm = new Group();
    arm.rotation.z = (i * Math.PI) / 2;
    rotor.add(arm);
    mesh(cyl(0.05, 0.05, 2.9, 6), '#8a5a3a', 0, 1.45, 0, arm, false);
    const f = new Shape();
    f.moveTo(0.06, 0.7); f.lineTo(0.06, 2.8); f.lineTo(1, 2.5); f.closePath();
    mesh(new ExtrudeGeometry(f, { depth: 0.04, bevelEnabled: false }), '#fff7e6', 0, 0, 0, arm, false);
  }
  return { root: g, rotor };
}

export function rainbow() {
  const g = new Group();
  ['#ff6b6b', '#ffa94d', '#ffe066', '#69db7c', '#4dabf7', '#9775fa'].forEach((c, i) => {
    const m = new MeshBasicMaterial({ color: c, transparent: true, opacity: 0.38, depthWrite: false });
    mesh(new TorusGeometry(25 - i * 0.95, 0.48, 6, 90, Math.PI), m, 0, 0, 0, g, false);
  });
  return g;
}

function flap(color, span, chord) {
  const f = new Shape();
  f.moveTo(0, -chord / 2); f.quadraticCurveTo(span * 0.6, -chord * 0.7, span, 0.1); f.quadraticCurveTo(span * 0.5, chord * 0.4, 0, chord / 2); f.closePath();
  const geo = new ExtrudeGeometry(f, { depth: 0.03, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  const m = mat(color, { side: DoubleSide, roughness: 0.8 });
  const g = new Group();
  const wings = [1, -1].map((s) => {
    const w = new Group();
    w.scale.x = s;
    mesh(geo, m, 0, 0, 0, w, false);
    const turn = new Group();
    turn.rotation.y = Math.PI / 2;
    turn.add(w);
    g.add(turn);
    return w;
  });
  return { g, wings };
}

// A loose flock crossing the sky.
export function flock(group, x, y, z, n, color, rnd) {
  const birds = Array.from({ length: n }, (_, i) => {
    const b = flap(color, 1.35, 0.3);
    mesh(ball(0.13, 10), color, 0, 0, 0, b.g, false).scale.set(2.6, 0.8, 0.8);
    const side = i % 2 ? 1 : -1;
    const row = Math.ceil(i / 2);
    // Turned towards us, so that the wings read as wings.
    b.g.rotation.set(0.35, 0.95, 0.1);
    b.off = [-row * 1.5, row * 0.5 * side + rnd() * 0.3, row * side * 1.2, rnd() * 6];
    group.add(b.g);
    return b;
  });
  return (t) => {
    const px = x + ((t * 1.6) % 70) - 35;
    for (const b of birds) {
      b.g.position.set(px + b.off[0], y + b.off[1] + Math.sin(t + b.off[3]) * 0.3, z + b.off[2]);
      const a = Math.sin(t * 7 + b.off[3]) * 0.6;
      for (const w of b.wings) w.rotation.z = a * w.scale.x;
    }
  };
}

export function butterfly(group, x, y, z, color, seed) {
  const b = flap(color, 0.2, 0.2);
  mesh(ball(0.03, 8), '#2a2130', 0, 0, 0, b.g, false).scale.x = 2.6;
  group.add(b.g);
  return (t) => {
    const k = t * 0.7 + seed;
    b.g.position.set(x + Math.sin(k) * 1.6, y + 1.1 + Math.sin(k * 2.3) * 0.5, z + Math.cos(k * 1.3) * 0.4);
    b.g.rotation.y = Math.cos(k) > 0 ? 0.4 : Math.PI - 0.4;
    const a = Math.sin(t * 17 + seed) * 1.05;
    for (const w of b.wings) w.rotation.z = (0.35 + a) * w.scale.x;
  };
}

export function paperPlane(group, x, y, z, seed) {
  const f = new Shape();
  f.moveTo(0, 0.85); f.lineTo(0.52, -0.6); f.lineTo(0, -0.42); f.closePath();
  const geo = new ExtrudeGeometry(f, { depth: 0.015, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(-Math.PI / 2);
  const g = new Group();
  const m = mat('#ffffff', { side: DoubleSide, roughness: 0.6 });
  for (const s of [1, -1]) {
    const w = mesh(geo, m, 0, 0, 0, g, false);
    w.scale.z = s;
    w.rotation.x = s * 0.24;
  }
  const keel = mesh(geo, m, 0, 0, 0, g, false);
  keel.rotation.x = Math.PI / 2;
  keel.scale.set(1, 1, 0.55);
  group.add(g);
  return (t) => {
    const k = t * 0.42 + seed;
    g.position.set(x + Math.sin(k) * 9, y + Math.sin(k * 2) * 1.5, z + Math.cos(k) * 2.5);
    g.rotation.set(Math.sin(k) * 0.5, Math.atan2(Math.sin(k) * 2.5, Math.cos(k) * 9), Math.cos(k * 2) * 0.3, 'YXZ');
  };
}

// Cars on the ring road behind the city level.
export function traffic(group, width, rnd) {
  const deck = [-11, 1.5];
  mesh(rbox(width + 120, 0.5, 5, 0.1), mat('#43396f', { roughness: 0.8 }), width / 2, deck[1], deck[0], group, false);
  for (const z of [-2.4, 2.4]) mesh(rbox(width + 120, 0.5, 0.16, 0.05), '#5a4d8c', width / 2, deck[1] + 0.45, deck[0] + z, group, false);
  const pillars = [];
  for (let x = -40; x < width + 50; x += 14) pillars.push({ p: [x, deck[1] - 6, deck[0]] });
  scatter(cyl(0.7, 0.9, 12, 14), '#3d4066', pillars, group, false);
  const n = Math.ceil(width / 7);
  const paint = ['#f0594a', '#ffc83d', '#2ec4b6', '#7a8cff', '#e9edf5', '#ff8fd0'];
  const cars = Array.from({ length: n }, (_, i) => ({ x: rnd() * (width + 80), dir: i % 2 ? 1 : -1, v: 4 + rnd() * 3 }));
  const bodies = scatter(rbox(1.7, 0.5, 0.8, 0.14), '#ffffff', cars.map((c, i) => ({ p: [0, 0, 0], c: paint[i % paint.length] })), group, false);
  const tops = scatter(rbox(0.95, 0.4, 0.7, 0.14), '#2a3050', cars.map(() => ({ p: [0, 0, 0] })), group, false);
  const front = scatter(box(0.08, 0.16, 0.6), new MeshBasicMaterial({ color: new Color('#fff0c0').multiplyScalar(2.6) }), cars.map(() => ({ p: [0, 0, 0] })), group, false);
  const back = scatter(box(0.08, 0.14, 0.6), new MeshBasicMaterial({ color: new Color('#ff3030').multiplyScalar(2.2) }), cars.map(() => ({ p: [0, 0, 0] })), group, false);
  return (t) => {
    cars.forEach((c, i) => {
      const span = width + 80;
      const x = ((((c.x + t * c.v * c.dir) % span) + span) % span) - 40;
      const z = deck[0] + c.dir * 1.1;
      const y = deck[1] + 0.6;
      place(bodies, i, x, y, z);
      place(tops, i, x - c.dir * 0.08, y + 0.38, z);
      place(front, i, x + c.dir * 0.86, y, z);
      place(back, i, x - c.dir * 0.86, y + 0.03, z);
    });
    for (const m of [bodies, tops, front, back]) m.instanceMatrix.needsUpdate = true;
  };
}

/* ---------- Air: petals, seeds, fireflies ---------- */

const AIR = {
  grass: { n: 34, colors: ['#ffffff', '#fffbe0'], size: 0.055, fall: 0.12, drift: 0.5, glow: 1 },
  cave: { n: 46, colors: ['#8dfcff', '#ff9ae6', '#b9ffb0'], size: 0.05, fall: -0.1, drift: 0.25, glow: 2.6 },
  sky: { n: 30, colors: ['#ffffff'], size: 0.07, fall: 0.05, drift: 1.1, glow: 1 },
  road: { n: 30, colors: ['#ffd9a0', '#ff9fc4'], size: 0.035, fall: -0.18, drift: 0.7, glow: 1.8 },
  garden: { n: 54, colors: ['#ffb3c6', '#ffd0dc', '#ff94b0'], size: 0.12, fall: 0.75, drift: 0.8, glow: 0, petal: true },
};

export function air(group, name, rnd) {
  const a = AIR[name];
  const geo = a.petal ? ball(1, 8) : ball(1, 6);
  const m = a.glow ? new MeshBasicMaterial({ color: new Color('#fff').multiplyScalar(a.glow), transparent: true, opacity: 0.85 }) : mat('#ffffff', { roughness: 0.7 });
  const inst = scatter(geo, m, Array.from({ length: a.n }, (_, i) => ({ p: [0, 0, 0], c: a.colors[i % a.colors.length] })), group, false);
  const seeds = Array.from({ length: a.n }, () => [rnd(), rnd(), rnd(), rnd() * 6.28]);
  return (t, cam) => {
    // The box of air travels with the camera and wraps around.
    const [w, h] = [cam.half * 2 + 6, cam.tall + 4];
    seeds.forEach(([sx, sy, sz, p], i) => {
      const wrap = (v, size, mid) => mid - size / 2 + ((((v - mid + size / 2) % size) + size) % size);
      const x = wrap(sx * w + t * a.drift * (0.6 + sz) + Math.sin(t * 0.9 + p) * 0.5, w, cam.x);
      const y = wrap(sy * h - t * a.fall * (0.6 + sz) + Math.sin(t * 1.3 + p) * 0.25, h, cam.y);
      const s = a.size * (0.6 + sz * 0.8) * (a.glow > 1.5 ? 0.6 + 0.4 * Math.sin(t * 2.2 + p) : 1);
      place(inst, i, x, y, -4 + sz * 6.5, a.petal ? [s, s * 0.28, s * 0.7] : s, t * 1.3 + p, a.petal ? Math.sin(t * 2 + p) * 1.2 : 0);
    });
    inst.instanceMatrix.needsUpdate = true;
  };
}

export function shaft(color, w, h, opacity) {
  const m = new MeshBasicMaterial({ map: tex.beam(), color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false });
  return mesh(new PlaneGeometry(w, h), m, 0, 0, 0, null, false);
}
