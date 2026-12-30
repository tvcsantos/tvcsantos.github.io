// The island: height field, painted ground, grass, sea and sky.
// North is -z, so the walk from the hero's house to the citadel runs up the map.
import * as THREE from './lib/three.min.js';
import { U, CLOUD_GLSL, clamp, lerp, smooth, noise, fbm, rng, glowTexture } from './gfx.js';

export const HALF = 110;

export const PLACES = {
  home: [0, 52], village: [0, 10], windmill: [-31, 31], grove: [-36, -3], temple: [-55, -20],
  milestones: [29, -27], signal: [30, 7], lighthouse: [62, -2], citadel: [0, -46], islet: [65, 63],
};

export const BRIDGE = { a: [48.5, 48.5], b: [60, 59], half: 1.5, y: 1.5 };

const PATHS = [
  [[0, 50], [2, 40], [-2, 30], [0, 20]],
  [[-8, 11], [-20, 9], [-30, 2], [-41, -8], [-52, -18]],
  [[9, 11], [20, 9], [32, 6], [44, 8], [54, 3], [61, -1]],
  [[0, 2], [0, -12], [0, -32], [0, -42]],
  [[-2, 29], [-14, 32], [-28, 32]],
  [[9, 4], [17, -9], [23, -19], [28, -26]],
  [[2, 39], [18, 39], [34, 41], [48.5, 48.5]],
];

function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
export function pathDist(x, z) {
  let d = 99;
  for (const p of PATHS) for (let i = 1; i < p.length; i++) d = Math.min(d, segDist(x, z, p[i - 1], p[i]));
  return d;
}

const PEAKS = [[-24, -67, 17, 24], [6, -72, 20, 34], [31, -61, 16, 20], [-43, -55, 14, 14], [20, -74, 14, 25], [-9, -73, 14, 27]];
// x, z, flat radius, blend radius, height
const PADS = [
  [0, 52, 8, 24, 6.2], [0, 10, 15, 24, 2.5], [-31, 31, 6, 15, 5], [-36, -3, 7, 14, 3.4], [-55, -20, 9, 16, 4],
  [29, -27, 5, 15, 7], [62, -2, 8, 19, 6], [0, -46, 16.5, 20, 10],
];

export function height(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  const shore = 73 + 4 * Math.sin(3 * a + 1) + 3 * Math.sin(5 * a + 2.3) - r;
  let h = lerp(-5, 2.4, smooth(-13, 10, shore));
  h += (fbm(x * 0.045 + 20, z * 0.045 + 20) - 0.45) * 4.5 * smooth(2, 22, shore);
  for (const [px, pz, pr, ph] of PEAKS) {
    const d = Math.hypot(x - px, z - pz) / pr;
    if (d < 1) h = Math.max(h, 1.5 + ph * Math.pow(1 - d, 1.25) * (0.72 + 0.56 * noise(x * 0.22, z * 0.22)));
    else { // Where a mountain meets the sea it runs on down to a shallow shelf, so waves have something to break on.
      const t = (d - 1) * pr; if (t < 7) h = Math.max(h, t < 0.92 ? 1.5 - 2.4 * t : t < 3.6 ? -0.71 - 0.36 * (t - 0.92) : -1.67 - (t - 3.6));
    }
  }
  for (const [px, pz, r0, r1, ph] of PADS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r1) h = lerp(ph, h, smooth(r0, r1, d));
  }
  // Ramp up to the citadel.
  if (z < -8 && z > -34) {
    const w = 1 - smooth(3.4, 6, Math.abs(x));
    h = lerp(h, lerp(2.5, 10, smooth(-10, -31, z)), w * smooth(-8, -12, z));
  }
  // The islet across the bridge.
  const di = Math.hypot(x - 65, z - 63);
  if (di < 16) h = Math.max(h, lerp(1.9, -5, smooth(6, 16, di)));
  return h;
}

function onBridge(x, z) {
  const { a, b, half } = BRIDGE;
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
  const t = ((x - a[0]) * dx + (z - a[1]) * dz) / l, s = Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / l;
  return t > -1 && t < l + 1 && s < half ? BRIDGE.y + Math.sin(clamp(t / l) * Math.PI) * 0.7 : -99;
}
export const deck = onBridge;
// Passing the current height lets a swimmer go under the bridge.
export function ground(x, z, y = 99) { const d = onBridge(x, z); return Math.max(height(x, z), y > d - 0.9 ? d : -99); }

/* ---------- painted ground ---------- */
const TEX = 1024;
const pal = {
  grass: [0x86c04f, 0x6fae48, 0x9ccc58], sand: 0xf4e2b0, wet: 0xd6bd86,
  rock: [0x9a8f86, 0x7d746f], snow: 0xf7fbff, forest: 0x4f9148,
};
const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const C = Object.fromEntries(Object.entries(pal).map(([k, v]) => [k, Array.isArray(v) ? v.map(rgb) : rgb(v)]));

function surface(x, z, h, slope) {
  const n = fbm(x * 0.16, z * 0.16), f = noise(x * 1.1 + 5, z * 1.1);
  let c = n > 0.56 ? C.grass[2] : n > 0.42 ? C.grass[0] : C.grass[1];
  const grove = Math.hypot(x + 45, z + 12);
  c = mix(c, C.forest, (1 - smooth(15, 28, grove)) * 0.65);
  if (h < 1.15 + (f - 0.5) * 0.5) c = h < 0.25 ? C.wet : C.sand;
  if ((slope > 0.95 + (f - 0.5) * 0.25 && h > 1.2) || (h < 1.3 && slope > 0.55 && PEAKS.some(([px, pz, pr]) => Math.abs(Math.hypot(x - px, z - pz) - pr) < 1.6))) c = noise(x * 0.4, h * 1.6 + z * 0.3) > 0.5 ? C.rock[0] : C.rock[1];
  if (h > 20 + (f - 0.5) * 5) c = C.snow;
  const s = 0.95 + f * 0.08;
  return [c[0] * s, c[1] * s, c[2] * s];
}

export function buildTerrain(quality) {
  const seg = quality.low ? 160 : 220;
  const g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, seg, seg).rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();

  // A coarse height grid feeds the paint job and the sea's foam lines.
  const M = 256, hs = new Float32Array(M * M);
  const at = (i) => (i / (M - 1) * 2 - 1) * HALF;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) hs[j * M + i] = height(at(i), at(j));
  const sample = (x, z) => {
    const u = clamp((x / HALF + 1) / 2 * (M - 1), 0, M - 1.001), v = clamp((z / HALF + 1) / 2 * (M - 1), 0, M - 1.001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * M + i;
    return lerp(lerp(hs[k], hs[k + 1], a), lerp(hs[k + M], hs[k + M + 1], a), b);
  };
  const T = quality.low ? 640 : TEX;
  const px = new Uint8Array(T * T * 4);
  for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
    const x = ((i + 0.5) / T * 2 - 1) * HALF, z = ((j + 0.5) / T * 2 - 1) * HALF, k = (j * T + i) * 4;
    const h = sample(x, z);
    if (h < -2) { px[k] = 200; px[k + 1] = 180; px[k + 2] = 130; px[k + 3] = 0; continue; }
    const slope = Math.hypot(sample(x + 0.8, z) - h, sample(x, z + 0.8) - h) / 0.8;
    const c = surface(x, z, h, slope);
    // Alpha holds a distance field for the paths, so the shader can draw their
    // edges crisply at any zoom.
    const edge = Math.max(1.4 - pathDist(x, z), 9.2 - Math.hypot(x, z - 10));
    px[k] = clamp(c[0], 0, 255); px[k + 1] = clamp(c[1], 0, 255); px[k + 2] = clamp(c[2], 0, 255); px[k + 3] = clamp(0.5 + edge * 0.2) * 255;
  }
  const map = new THREE.DataTexture(px, T, T);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter; map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) / HALF + 1) / 2, (p.getZ(i) / HALF + 1) / 2);

  const mat = new THREE.MeshLambertMaterial({ map });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG, vGn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position; vGn = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vG, vGn; uniform float uTime, uNight; ${CLOUD_GLSL}
      float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }
      // Cliffs: uneven layers, each split into columns seen from above, so blocks wrap round any slope without stretching.
      vec3 crag(vec3 p, float fine) {
        float y = p.y / 2.3 + gn(p.xz * 0.16) * 1.7 + (gn(p.xz * 1.1) - 0.5) * 0.3, layer = floor(y), fy = fract(y);
        vec2 q = p.xz * 0.43 + layer * 7.3 + (gn(p.xz * 1.6 + p.y) - 0.5) * 0.25, c = floor(q); float a = 9.0, b = 9.0; vec2 id = c;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 o = c + vec2(i, j), w = o + 0.15 + 0.7 * vec2(gh(o), gh(o + 17.0)) - q; float e = dot(w, w); if (e < a) { b = a; a = e; id = o; } else b = min(b, e); }
        float tone = gh(id + layer * 3.7), gap = min((sqrt(b) - sqrt(a)) * 1.4, min(fy, 1.0 - fy) * 2.2), chip = gn(vec2(p.x + p.z, p.y * 1.4) * 2.6 + tone * 9.0);
        vec3 col = mix(vec3(0.200, 0.172, 0.160), vec3(0.345, 0.300, 0.258), 0.16 + tone * 0.74 + (gh(vec2(layer, 4.0)) - 0.5) * 0.4);
        col *= 1.0 + (step(0.62, chip) * 0.12 - step(chip, 0.34) * 0.10) * fine;
        col *= 1.0 + smoothstep(0.86, 0.90, fy) * 0.26; // light catches the top of each ledge
        return mix(col, vec3(0.105, 0.092, 0.098), (1.0 - smoothstep(0.02, 0.10, gap + (gn(p.xz * 0.9 + p.y * 0.8) - 0.38) * 0.22)) * (0.25 + 0.4 * fine));
      }`)
      .replace('#include <map_fragment>', `
      vec2 g = vG.xz; float near = 1.0 - smoothstep(18.0, 60.0, length(vViewPosition));
      vec2 warp = (vec2(gn(g * 2.2), gn(g * 2.2 + 31.0)) - 0.5) * ${(0.9 / (HALF * 2)).toFixed(5)};
      vec4 tx = texture2D(map, vMapUv + warp); vec3 base = tx.rgb;
      // Loose brush strokes keep close-up ground from looking blurred.
      float stroke = gn(g * vec2(7.0, 2.6) + gn(g * 0.7) * 5.0);
      base *= 1.0 + (step(0.68, stroke) * 0.07 - step(stroke, 0.26) * 0.06) * near;
      float ragged = (gn(g * 1.9 + vG.y) - 0.5) * 0.30 + (gn(g * 6.5 + vG.y * 2.0) - 0.5) * 0.12;
      float bare = max(smoothstep(0.40, 0.44, tx.b / max(tx.g, 0.01) + ragged) * step(1.5, vG.y), smoothstep(0.60, 0.57, vGn.y + ragged * 0.3) * step(0.1, vG.y));
      if (bare > 0.0) {
        float cap = smoothstep(20.4, 20.9, vG.y + ragged * 9.0 + (vGn.y - 0.5) * 5.0); vec3 snow = mix(vec3(0.70, 0.80, 0.95), vec3(0.93, 0.97, 1.0), smoothstep(0.35, 0.55, stroke));
        base = mix(base, mix(crag(vG, 1.0 - smoothstep(35.0, 100.0, length(vViewPosition))), snow, cap), bare);
      }
      float d = (tx.a - 0.5) * 5.0 + (gn(g * 1.7) - 0.5) * 0.55 + (gn(g * 6.0) - 0.5) * 0.16;
      vec3 dirt = mix(vec3(0.78, 0.56, 0.30), vec3(0.70, 0.48, 0.24), step(0.62, gn(g * 1.3 + 4.0)) * 0.6);
      float peb = step(0.80, gn(g * 5.5)) * near; dirt = mix(dirt, vec3(0.86, 0.68, 0.42), peb * 0.55);
      base = mix(base, base * vec3(0.72, 0.74, 0.6), smoothstep(-0.32, -0.26, d));
      base = mix(base, dirt, smoothstep(-0.03, 0.03, d));
      // Flagstones in the citadel court.
      vec2 cp = g - vec2(0.0, -46.0); float cr = length(cp) + (gn(g * 1.5) - 0.5) * 0.5;
      if (cr < 15.6 && vG.y > 9.0) {
        float ringI = floor(length(cp) / 1.7), n = max(4.0, floor(ringI * 5.0 + 3.0)), an = (atan(cp.y, cp.x) / 6.28318 + 0.5) * n + ringI * 0.37;
        vec2 q = vec2(fract(an), fract(length(cp) / 1.7)); float w = 1.7 * (ringI + 0.5) * 6.28318 / n;
        float gap = min(min(q.x, 1.0 - q.x) * w, min(q.y, 1.0 - q.y) * 1.7) + (gn(g * 5.0) - 0.5) * 0.05;
        vec3 st = mix(vec3(0.50, 0.46, 0.38), vec3(0.62, 0.57, 0.47), gh(vec2(ringI, floor(an)))) * (1.0 + (stroke - 0.5) * 0.12);
        base = mix(vec3(0.27, 0.27, 0.20), st, smoothstep(0.04, 0.07, gap));
        base = mix(base, vec3(0.72, 0.50, 0.20), smoothstep(0.16, 0.12, abs(length(cp) - 10.2)));
      }
      diffuseColor.rgb *= base;`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= cloudShade(vG, uTime, uNight);\n#include <opaque_fragment>');
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true;

  const hb = new Uint8Array(M * M * 4);
  for (let i = 0; i < hs.length; i++) { hb[i * 4] = clamp((hs[i] + 5) / 8) * 255; hb[i * 4 + 3] = 255; }
  const depth = new THREE.DataTexture(hb, M, M);
  depth.minFilter = depth.magFilter = THREE.LinearFilter; depth.needsUpdate = true;

  const colorAt = (x, z) => {
    const i = clamp((x / HALF + 1) / 2 * T, 0, T - 1) | 0, j = clamp((z / HALF + 1) / 2 * T, 0, T - 1) | 0, k = (j * T + i) * 4;
    return [px[k], px[k + 1], px[k + 2]];
  };
  return { mesh, depth, colorAt, pixels: px, size: T };
}

/* ---------- grass ---------- */
export function buildGrass(terrain, quality, blocked) {
  const group = new THREE.Group(), R = rng(7);
  // One tuft is five bent blades.
  const pos = [], tip = [];
  for (let b = 0; b < 5; b++) {
    const a = b / 5 * 6.28 + 0.4, x = Math.cos(a) * 0.16, z = Math.sin(a) * 0.16, h = 0.34 + (b % 3) * 0.12;
    const wx = -Math.sin(a) * 0.05, wz = Math.cos(a) * 0.05, lx = Math.cos(a) * 0.14, lz = Math.sin(a) * 0.14;
    const v = [[x - wx, 0, z - wz, 0], [x + wx, 0, z + wz, 0], [x + lx * 0.4 + wx * 0.7, h * 0.6, z + lz * 0.4 + wz * 0.7, 0.6],
      [x + lx * 0.4 - wx * 0.7, h * 0.6, z + lz * 0.4 - wz * 0.7, 0.6], [x + lx, h, z + lz, 1]];
    for (const i of [0, 1, 2, 0, 2, 3, 3, 2, 4]) { pos.push(v[i][0], v[i][1], v[i][2]); tip.push(v[i][3]); }
  }
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  base.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  base.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));

  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tip; uniform float uTime; uniform vec3 uHero, uCam; varying float vTip; varying vec3 vO;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        vec3 transformed = position; vTip = tip;
        vec3 o = vec3(instanceMatrix[3]); vO = o;
        float far = 1.0 - smoothstep(38.0, 58.0, distance(o.xz, uHero.xz));
        // Tufts between the camera and the hero sink away.
        vec3 ha = uHero + vec3(0.0, 1.0, 0.0), hb = uCam - ha, tuft = o + vec3(0.0, 0.5, 0.0);
        float ht = clamp(dot(tuft - ha, hb) / max(dot(hb, hb), 0.01), 0.0, 1.0);
        far *= max(smoothstep(0.6, 1.8, length(tuft - ha - hb * ht)), step(ht, 0.15));
        transformed *= far;
        float gust = sin(uTime * 1.6 + o.x * 0.25 + o.z * 0.18) * 0.5 + sin(uTime * 3.1 + o.x * 0.9) * 0.18 + 0.25;
        transformed.xz += vec2(0.8, 0.45) * gust * 0.22 * tip * far;
        vec2 away = o.xz - uHero.xz; float dl = length(away);
        transformed.xz += normalize(away + 0.001) * smoothstep(1.1, 0.2, dl) * 0.45 * tip * step(abs(o.y - uHero.y), 1.5);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTip; varying vec3 vO; uniform float uTime, uNight;' + CLOUD_GLSL)
      .replace('#include <opaque_fragment>', 'outgoingLight *= cloudShade(vO, uTime, uNight);\n#include <opaque_fragment>')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(0.92), vec3(1.22, 1.24, 0.98), vTip);')
      // Light both faces of a blade like the ground beneath it.
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };

  const S = 22, N = Math.ceil(HALF * 2 / S), per = quality.low ? 260 : 900;
  const chunks = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  for (let cz = 0; cz < N; cz++) for (let cx = 0; cx < N; cx++) {
    const list = [];
    for (let i = 0; i < per; i++) {
      const x = -HALF + (cx + R()) * S, z = -HALF + (cz + R()) * S, h = height(x, z);
      if (h < 1.3 || h > 17 || pathDist(x, z) < 1.7 || Math.hypot(x, z - 10) < 9.8 || Math.hypot(x, z + 46) < 16.4) continue;
      if (Math.abs(height(x + 0.5, z) - h) > 0.4 || Math.abs(height(x, z + 0.5) - h) > 0.4 || blocked(x, z)) continue;
      if (noise(x * 0.12 + 50, z * 0.12) < 0.24) continue;
      list.push([x, h - 0.03, z, 0.75 + R() * 0.65, R() * 6.28]);
    }
    if (!list.length) continue;
    const mesh = new THREE.InstancedMesh(base, mat, list.length);
    list.forEach(([x, y, z, s, r], i) => {
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, r), new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, m);
      const k = terrain.colorAt(x, z);
      mesh.setColorAt(i, c.setRGB(k[0] / 255, k[1] / 255, k[2] / 255, THREE.SRGBColorSpace));
    });
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    chunks.push({ mesh, list, x: -HALF + (cx + 0.5) * S, z: -HALF + (cz + 0.5) * S });
  }
  return {
    group,
    update(x, z) { for (const k of chunks) k.mesh.visible = Math.hypot(k.x - x, k.z - z) < 74; },
    // Mows the tufts inside a swing and returns where they stood.
    cut(x, z, reach, inside) {
      const hit = [];
      for (const k of chunks) {
        if (Math.abs(k.x - x) > S / 2 + reach || Math.abs(k.z - z) > S / 2 + reach) continue;
        k.list.forEach((t, i) => {
          if (t[5] || Math.hypot(t[0] - x, t[2] - z) > reach || !inside(t[0], t[2])) return;
          t[5] = true; hit.push(t);
          m.compose(new THREE.Vector3(t[0], t[1], t[2]), q.setFromAxisAngle(up, t[4]), new THREE.Vector3(t[3], t[3] * 0.22, t[3]));
          k.mesh.setMatrixAt(i, m);
          k.mesh.instanceMatrix.needsUpdate = true;
        });
      }
      return hit;
    },
  };
}

/* ---------- sea ---------- */
export function buildSea(depth) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, uDepth: { value: depth } },
    vertexShader: `varying vec3 vW; uniform float uTime;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0);
        w.y += sin(w.x * 0.12 + uTime * 0.8) * 0.07 + sin(w.z * 0.16 + uTime * 0.6) * 0.07;
        vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vW; uniform float uTime, uNight; uniform sampler2D uDepth; uniform vec3 uSun, uSunCol, uZen, uHor;
      float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 uv = (vW.xz / ${HALF.toFixed(1)} + 1.0) * 0.5;
        float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float d = mix(5.0, 5.0 - texture2D(uDepth, clamp(uv, 0.0, 1.0)).r * 8.0, inside);
        float wob = n(vW.xz * 0.5 + uTime * 0.2) * 0.5;
        vec3 deep = mix(vec3(0.02, 0.27, 0.50), vec3(0.015, 0.05, 0.15), uNight);
        vec3 mid = mix(vec3(0.03, 0.47, 0.60), vec3(0.02, 0.11, 0.24), uNight);
        vec3 shal = mix(vec3(0.24, 0.76, 0.72), vec3(0.05, 0.24, 0.34), uNight);
        vec3 c = mix(shal, mid, smoothstep(0.3, 2.0, d + wob * 0.6));
        c = mix(c, deep, smoothstep(2.4, 4.9, d + wob));
        c *= mix(mix(vec3(1.0), uSunCol, 0.55), vec3(1.0), uNight);
        float dist = distance(vW, cameraPosition); vec3 v = normalize(cameraPosition - vW);
        // The sky, picked up at shallow angles.
        c = mix(c, mix(uHor, uZen, 0.45), pow(1.0 - max(v.y, 0.0), 4.0) * 0.6);
        // Broad brush strokes, so open water is never one flat blue.
        float brush = n(vW.xz * vec2(0.075, 0.15) + uTime * 0.035) * 0.7 + n(vW.xz * vec2(0.3, 0.62) - uTime * 0.05) * 0.3, open = 1.0 - smoothstep(60.0, 160.0, dist);
        c = mix(c, c * 1.16 + vec3(0.0, 0.012, 0.016), smoothstep(0.54, 0.57, brush) * open * 0.75);
        c = mix(c, c * 0.84, smoothstep(0.42, 0.39, brush) * open * 0.75);
        // Short ripples close by.
        float rip = smoothstep(0.035, 0.0, abs(n(vW.xz * vec2(0.55, 1.5) + vec2(uTime * 0.25, uTime * 0.1)) - 0.62)) * smoothstep(0.5, 0.62, n(vW.xz * 0.23 - uTime * 0.06));
        c = mix(c, c * 1.35 + 0.03, rip * (1.0 - smoothstep(14.0, 45.0, dist)) * 0.7);
        // Hand-drawn wave crests.
        // Divided by the slope of the noise, a line keeps its width instead of smearing where the noise runs flat.
        vec2 p = vW.xz * vec2(0.16, 0.34) + vec2(uTime * 0.12, sin(uTime * 0.2 + vW.x * 0.05)); float pv = n(p), aa = length(fwidth(vW.xz)) * 0.6 + 0.02;
        float slope = length(vec2(n(p + vec2(0.08, 0.0)) - pv, n(p + vec2(0.0, 0.17)) - pv)) * 2.0;
        float mask = smoothstep(0.5, 0.75, n(vW.xz * 0.06 + 9.0 + uTime * 0.03)) * smoothstep(0.03, 0.11, slope) * smoothstep(0.36, 0.62, n(vW.xz * vec2(0.13, 0.2) - uTime * 0.04)), wide = 0.075 * mask * (0.7 + 0.6 * n(vW.xz * 0.35));
        float crest = smoothstep(wide + aa, wide - aa, abs(pv - 0.5) / max(slope, 0.02)) * smoothstep(0.0, 0.25, mask) * min(1.0, wide / aa * 1.6);
        crest *= 1.0 - smoothstep(50.0, 130.0, dist);
        vec3 foam = mix(vec3(0.95, 1.0, 0.98), vec3(0.45, 0.6, 0.78), uNight);
        c = mix(c, foam, crest * 0.7);
        // Rings lapping at the shore.
        float reach = d * 0.85 + uTime * 0.16 + wob * 0.35, ring = fract(reach), rw = min(fwidth(reach), 0.4), edge = d + wob * 0.25, ew = fwidth(edge);
        float lap = smoothstep(0.86 - rw, 0.86 + rw, ring) * smoothstep(1.0, 1.0 - rw, ring) * (1.0 - smoothstep(0.5, 1.6, d)) + smoothstep(0.24 + ew * 1.5, 0.24 - ew * 0.5, edge);
        c = mix(c, foam, clamp(lap, 0.0, 1.0) * 0.85);
        // Sun or moon glitter.
        vec3 nn = normalize(vec3(n(vW.xz * 1.3 + uTime * 0.5) - 0.5, 2.2, n(vW.zx * 1.3 - uTime * 0.4) - 0.5));
        float gl = pow(max(dot(reflect(-uSun, nn), v), 0.0), 90.0);
        // Fine glints up close, broader patches far away where fine ones would shimmer.
        float fine = n(vW.xz * 4.2 + vec2(uTime * 0.9, -uTime * 0.7)) * n(vW.zx * 2.3 - uTime * 0.5);
        float spark = step(mix(0.42, 0.0, smoothstep(14.0, 45.0, dist)), fine);
        c += step(0.35, gl) * spark * uSunCol * mix(1.1, 0.55, uNight);
        c = mix(c, uHor, smoothstep(90.0, 360.0, dist));
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const g = new THREE.PlaneGeometry(900, 900, 90, 90).rotateX(-Math.PI / 2);
  return new THREE.Mesh(g, mat);
}

// Water breaking around the rocks out at sea: one flat disc each, riding the same swell.
export function buildLaps(list) {
  const mat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vP; varying vec3 vW; varying float vS; uniform float uTime;
      void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vS = length(instanceMatrix[0].xyz); vP = position.xz * 1.7;
        w.y = 0.05 + sin(w.x * 0.12 + uTime * 0.8) * 0.07 + sin(w.z * 0.16 + uTime * 0.6) * 0.07;
        vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec2 vP; varying vec3 vW; varying float vS; uniform float uTime, uNight; uniform vec3 uHor;
      ${CLOUD_GLSL}
      void main() {
        float l = length(vP), wob = (qn(vW.xz * 0.9 + uTime * 0.25) - 0.5) * 0.7 / vS + (qn(vP * 2.2 + vW.xz * 0.01) - 0.5) * 0.22, e = l + wob, aw = fwidth(e) + 0.004;
        // A collar at the rock, and a ring that leaves it and thins out.
        float go = fract(uTime * 0.17 + vS * 3.7), at = 1.0 + go * 0.5, thick = 0.055 * (1.0 - go);
        float a = smoothstep(0.97 + aw, 0.97 - aw, e) + smoothstep(thick + aw, thick - aw, abs(e - at)) * (1.0 - go) * 0.8;
        vec3 foam = mix(vec3(0.95, 1.0, 0.98), vec3(0.45, 0.6, 0.78), uNight); float dist = distance(vW, cameraPosition);
        gl_FragColor = vec4(mix(foam, uHor, smoothstep(90.0, 360.0, dist)), clamp(a, 0.0, 1.0) * 0.8);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), mat, list.length), at = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach(([x, , z, , s], i) => m.setMatrixAt(i, at.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s * 1.7, 1, s * 1.7))));
  m.computeBoundingSphere(); return m;
}

/* ---------- sky ---------- */
export function buildSky() {
  const group = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main() { vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform float uNight, uTime; uniform vec3 uSun, uSunCol, uZen, uHor, uGlow;
      float h(vec3 p) { return fract(sin(dot(p, vec3(12.9, 78.2, 37.7))) * 43758.5); }
      float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 o = vec2(0.0, 1.0);
        return mix(mix(mix(h(i), h(i + o.yxx), f.x), mix(h(i + o.xyx), h(i + o.yyx), f.x), f.y), mix(mix(h(i + o.xxy), h(i + o.yxy), f.x), mix(h(i + o.xyy), h(i + o.yyy), f.x), f.y), f.z); }
      // Round stars, one at most in each cell the dome passes through the middle of.
      vec3 stars(vec3 d, float n, float rare, float size) {
        vec3 g = floor(d * n), q = vec3(h(g + 0.3), h(g + 7.1), h(g + 3.7)), at = (g + 0.5 + (q - 0.5) * 0.3) / n; float s = h(g);
        if (s < rare || abs(length(at) - 1.0) * n > 0.3) return vec3(0.0);
        float px = length(fwidth(d)), r = size * (0.6 + 0.8 * q.x), w = max(r, px * 0.75), l = length(d - normalize(at));
        float lit = smoothstep(w * 1.5, w * 0.4, l) * min(1.0, r * r / (w * w) * 1.6), blink = 0.72 + 0.28 * sin(uTime * (0.8 + q.y * 2.4) + q.z * 40.0);
        return lit * blink * mix(mix(vec3(0.72, 0.84, 1.0), vec3(1.0), smoothstep(0.0, 0.5, q.y)), vec3(1.0, 0.84, 0.62), smoothstep(0.75, 1.0, q.y));
      }
      void main() {
        vec3 d = normalize(vD); float y = max(d.y, 0.0);
        vec3 c = mix(uHor, uZen, smoothstep(-0.04, 0.46, y));
        float sd = max(dot(d, uSun), 0.0);
        c = mix(c, uGlow, (pow(sd, 6.0) * 0.5 + pow(sd, 40.0) * 0.35) * mix(1.0, 0.45, uNight));
        if (uNight > 0.01) {
          // The milky way: a faint, broken band leaning across the sky.
          float up = smoothstep(0.02, 0.28, y), across = dot(d, normalize(vec3(0.52, 0.42, 0.74))), cloud = soft(d * 5.0) * 0.6 + soft(d * 13.0) * 0.4;
          float milk = exp(-across * across * 26.0) * smoothstep(0.28, 0.72, cloud);
          c += uNight * up * milk * vec3(0.050, 0.060, 0.115);
          c += uNight * up * (stars(d, 95.0, 0.90 - milk * 0.3, 0.0011) * 0.6 + stars(d, 42.0, 0.80, 0.0018) * 1.15 + stars(d, 15.0, 0.66, 0.0028) * 2.0);
        }
        // A moon with a couple of seas, or a sun bright enough to bloom.
        float disc = smoothstep(0.9975, 0.9980, dot(d, uSun)); vec3 e = (d - uSun) * 22.0;
        vec3 moon = vec3(0.90, 0.93, 1.0) * (1.0 - 0.14 * smoothstep(0.55, 0.4, length(e - vec3(0.3, 0.2, 0.1))) - 0.1 * smoothstep(0.35, 0.25, length(e - vec3(-0.4, -0.3, 0.0))));
        c = mix(c, mix(uSunCol * 2.6 + 0.4, moon * 1.25, step(0.6, uNight)), disc);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  group.add(dome);

  // Cumulus: many small lumps piled on a flat base and shaded as one body.
  const R = rng(21), puffs = [];
  for (let i = 0; i < 17; i++) {
    const a = i / 17 * 6.28 + R() * 0.3, d = 200 + R() * 100, y = 40 + R() * 62, s = 9 + R() * 12, n = 16 + (R() * 9 | 0), ca = Math.cos(a), sa = Math.sin(a);
    for (let k = 0; k < n; k++) {
      const u = (R() + R() - 1) * 2.3, top = Math.exp(-u * u * 0.55), v = Math.pow(R(), 1.3) * top * 1.15, w = (R() - 0.5) * 1.1, r = (0.34 + 0.4 * top * (1 - v * 0.45)) * (0.8 + R() * 0.45);
      puffs.push({ at: [ca * d - sa * u * s + ca * w * s, y + v * s, sa * d + ca * u * s + sa * w * s], r: r * s, cloud: i, off: [-sa * u * 0.5 + ca * w, v * 1.5 - 0.35, ca * u * 0.5 + sa * w] });
    }
  }
  const cm = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: `attribute vec3 aOff; varying vec3 vN; varying float vB; void main() {
      vec3 q = position * 3.1 + aOff * 9.0; float b = sin(q.x + sin(q.y * 1.3)) * sin(q.y * 1.1 + 1.0) * sin(q.z + q.x * 0.6);
      vec3 p = position * (1.0 + b * 0.13); p.y *= p.y < 0.0 ? 0.35 : 0.9; vN = normalize(normalize(normal) + aOff * 0.75); vB = position.y * 0.35 + aOff.y;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
    fragmentShader: `varying vec3 vN; varying float vB; uniform vec3 uSun, uCloudL, uCloudS, uHor;
      void main() { float d = dot(normalize(vN), uSun), l = smoothstep(-0.3, 0.12, d) * 0.55 + smoothstep(0.2, 0.55, d) * 0.45; l *= mix(0.55, 1.0, smoothstep(-0.55, 0.25, vB));
        gl_FragColor = vec4(mix(mix(uCloudS, uCloudL, l), uHor, 0.14), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  // One mesh for each cloud, so those outside the view cost nothing.
  const ball = new THREE.SphereGeometry(1, 20, 14), clouds = new THREE.Group(), m = new THREE.Matrix4();
  for (let i = 0; i < 17; i++) {
    const own = puffs.filter((q) => q.cloud === i), puff = ball.clone(); puff.setAttribute('aOff', new THREE.InstancedBufferAttribute(new Float32Array(own.flatMap((q) => q.off)), 3));
    const cloud = new THREE.InstancedMesh(puff, cm, own.length); own.forEach((q, k) => cloud.setMatrixAt(k, m.makeScale(q.r, q.r, q.r).setPosition(...q.at)));
    cloud.computeBoundingSphere(); cloud.boundingSphere.radius *= 1.15; clouds.add(cloud);
  }
  group.add(clouds);
  return { group, update(dt) { clouds.rotation.y += dt * 0.004; } };
}

export function buildFireflies() {
  const R = rng(5), pos = [], n = 260;
  while (pos.length < n * 3) {
    const x = (R() - 0.5) * 140, z = (R() - 0.5) * 140, h = height(x, z);
    if (h > 1.4 && h < 9) pos.push(x, h + 0.5 + R() * 1.8, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uMap: { value: glowTexture() } },
    vertexShader: `uniform float uTime, uNight, uRows; varying float vA; void main() { vec3 p = position;
      p += vec3(sin(uTime * 0.6 + p.z), sin(uTime * 0.9 + p.x) * 0.5, cos(uTime * 0.5 + p.x)) * 0.8;
      vA = uNight * (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.7 + position.x * 9.0), 2.0));
      vec4 v = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uRows * projectionMatrix[1][1] * 0.0758 / -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform sampler2D uMap; varying float vA; void main() { gl_FragColor = vec4(vec3(0.95, 1.0, 0.5), 1.0) * texture2D(uMap, gl_PointCoord).a * vA; }',
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false;
  return p;
}

