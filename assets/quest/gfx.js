// Shared look: toon materials, the uniforms they all read, and a small builder
// that merges coloured primitives into one geometry per model.
import * as THREE from './lib/three.min.js';

export const U = {
  uTime: { value: 0 },
  uRows: { value: 800 }, // height of the picture in pixels, so points keep their size on any screen
  uHero: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uNight: { value: 0 },
  uSun: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
  uSunCol: { value: new THREE.Color() }, uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() }, uCloudL: { value: new THREE.Color() }, uCloudS: { value: new THREE.Color() },
};

// Shadows of clouds drifting over the island. Every lit material uses this.
export const CLOUD_GLSL = `
  float qh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float qn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(qh(i), qh(i + vec2(1, 0)), f.x), mix(qh(i + vec2(0, 1)), qh(i + vec2(1, 1)), f.x), f.y); }
  float cloudShade(vec3 w, float t, float night) {
    vec2 p = w.xz * 0.021 + vec2(t * 0.016, t * 0.009);
    float c = qn(p) * 0.68 + qn(p * 2.3 + 7.0) * 0.32;
    return 1.0 - 0.27 * smoothstep(0.53, 0.63, c) * (1.0 - night);
  }`;

/* ---------- maths ---------- */
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const dampAngle = (a, b, k, dt) => a + angleDiff(a, b) * (1 - Math.exp(-k * dt));

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 9, y * 2.1 + 3) * 0.3 + noise(x * 4.3 + 1, y * 4.3 + 7) * 0.15;

/* ---------- materials ---------- */
const ramp = new THREE.DataTexture(new Uint8Array([
  92, 92, 92, 255, 176, 176, 176, 255, 255, 255, 255, 255, 255, 255, 255, 255,
]), 4, 1);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

// How far a tree rooted at a spot stays visible: 0 when it stands between the hero and the camera.
const STANDS = `float stands(vec2 root, vec2 hero, vec2 cam) {
  vec2 l = cam - hero, d = l / max(length(l), 0.01), v = root - hero; float along = dot(v, d);
  return max(smoothstep(1.08, 1.18, abs(v.x * d.y - v.y * d.x)), max(1.0 - smoothstep(0.2, 0.7, along), smoothstep(0.5, 1.5, along - length(l))));
}`;

// Patches a built-in material with: wind sway (scaled by height), a dithered
// cut-out so nothing hides the hero from the camera, and a soft sky rim light.
function patch(mat, { sway = 0, cutout = false, rim = 0, leaf = 0, brick = false, graze = false, grain = false, tiles = false, petals = false, stone = false }) {
  const tree = cutout === 'tree' || cutout === 'whole', core = tree || cutout === 'core';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vWp; ${tree ? 'varying vec2 vAxis;' : ''} ${leaf ? 'attribute vec3 corner; uniform vec3 uHero, uCam;' + STANDS : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp0 = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp0 = instanceMatrix * wp0;
        #endif
        wp0 = modelMatrix * wp0;
        ${sway ? `float sw = ${sway.toFixed(3)} * max(0.0, position.y - 0.6);
        transformed.x += sin(uTime * 1.3 + wp0.x * 0.35 + wp0.z * 0.2) * sw;
        transformed.z += cos(uTime * 1.1 + wp0.z * 0.4) * sw * 0.7;` : ''}
        vWp = wp0.xyz; ${tree ? 'vAxis = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;' : ''}`);
    // Leaves are cards that turn to face whichever camera is looking, the
    // shadow camera included. Those between the hero and the camera shrink away.
    if (leaf) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        vec3 la0 = uHero + vec3(0.0, 1.0, 0.0), lab = uCam - la0; float lt = clamp(dot(wp0.xyz - la0, lab) / dot(lab, lab), 0.0, 1.0);
        float ls = length(instanceMatrix[0].xyz) * clamp(smoothstep(0.9, 1.7, length(wp0.xyz - la0 - lab * lt)) + 1.0 - smoothstep(0.01, 0.05, lt), 0.0, 1.0)${leaf === 'whole' ? ' * stands((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, uHero.xz, uCam.xz)' : ''}, la = corner.z + sin(uTime * 1.7 + wp0.x * 2.0 + corner.z * 9.0) * 0.12;
        mvPosition.xy += mat2(cos(la), sin(la), -sin(la), cos(la)) * corner.xy * ls; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uHero, uCam, uSunCol; uniform float uNight, uTime; varying vec3 vWp;' + (tree ? 'varying vec2 vAxis;' + STANDS : '') + CLOUD_GLSL)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${cutout ? `{
          vec3 a = uHero + vec3(0.0, 1.0, 0.0), ab = uCam - a;
          float t = clamp(dot(vWp - a, ab) / dot(ab, ab), 0.0, 1.0);
          float gap = length(vWp - (a + ab * t));
          float keep = smoothstep(${core ? '1.9, 2.2' : '0.9, 1.5'}, gap) + ${core ? '1.0 - smoothstep(0.01, 0.05, t)' : 'step(t, 0.12)'};
          ${tree ? `// A trunk in the way fades from top to bottom: cut only near the line of sight, it would leave a jagged stump.
          float up = stands(vAxis, uHero.xz, uCam.xz); bool wood = vColor.r > vColor.g * 1.2 && vColor.g > vColor.b * 1.2;
          keep = wood ? up : ${cutout === 'whole' ? 'min(keep, up)' : 'keep'};` : ''}
          float d = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / 1.5), vec2(0.06711056, 0.00583715))));
          if (keep < d) discard;
        }` : ''}`)
      .replace('#include <opaque_fragment>', `
        ${rim ? `outgoingLight += diffuseColor.rgb * uSunCol
          * smoothstep(0.62, 0.72, 1.0 - max(0.0, dot(normalize(vViewPosition), normal))) * ${rim.toFixed(2)};` : ''}
        outgoingLight *= cloudShade(vWp, uTime, uNight);
        #include <opaque_fragment>`);
    // Light that only skims a surface fades out, as its shadow edges would come out jagged.
    if (graze) s.fragmentShader = s.fragmentShader.replace('#include <lights_toon_pars_fragment>', `#include <lights_toon_pars_fragment>
        #undef RE_Direct
        void RE_Direct_Graze(const in IncidentLight l, const in vec3 p, const in vec3 n, const in vec3 v, const in vec3 cn, const in ToonMaterial m, inout ReflectedLight r) {
          IncidentLight k = l; k.color *= smoothstep(0.02, 0.22, dot(n, l.direction)); RE_Direct_Toon(k, p, n, v, cn, m, r);
        }
        #define RE_Direct RE_Direct_Graze`);
    // Painted masonry: a few courses of stone picked out on pale walls.
    const [bw, bh] = brick === 'worn' ? ['0.62', '0.27'] : ['0.95', '0.46'];
    if (brick) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 fn = normalize(cross(dFdx(vWp), dFdy(vWp))); vec3 dc = diffuseColor.rgb; float hi = max(dc.r, max(dc.g, dc.b)), lo = min(dc.r, min(dc.g, dc.b));
          float pale = smoothstep(0.52, 0.32, (hi - lo) / max(hi, 0.001)) * smoothstep(0.25, 0.4, hi) * smoothstep(0.6, 0.3, abs(fn.y));
          vec2 q = vec2(abs(fn.x) > abs(fn.z) ? vWp.z : vWp.x, vWp.y) + (vec2(qn(vWp.xy * 3.0 + vWp.z), qn(vWp.zy * 3.0 + 9.0)) - 0.5) * 0.07;
          float row = floor(q.y / ${bh}); vec2 u = vec2(q.x / ${bw} + qh(vec2(row, 3.0)) * 5.0, q.y / ${bh}), id = vec2(floor(u.x), row), f = fract(u);
          float r = qh(id + 0.5), e = min(min(f.x, 1.0 - f.x) * ${bw}, min(f.y, 1.0 - f.y) * ${bh}), aw = fwidth(q.y) + 0.004;
          ${brick === 'worn' ? 'float bare = step(0.05, pale) * smoothstep(0.675, 0.685, qn(q * 0.75 + 4.0) * 0.8 + qn(q * 3.1) * 0.2);' : ''}
          float near = smoothstep(75.0, 25.0, distance(vWp, uCam)), line = (1.0 - smoothstep(0.018, 0.018 + aw, e)) * ${brick === 'worn' ? '1.3' : 'step(0.45, r)'};
          ${brick === 'worn' ? '// Bricks show where the plaster has come off.\n          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.56, 0.30, 0.19) * (0.8 + r * 0.4) * (1.0 - line * 0.3 * near), bare);' : 'diffuseColor.rgb *= 1.0 + pale * ((r - 0.5) * 0.12 * step(0.45, r) - line * 0.24 * near);'} }`);
    // Old carved stone: weathered in patches, cracked here and there, and mossy from the foot up.
    if (stone) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLo = position + vec3(modelMatrix[3].x * 1.7 + modelMatrix[3].z, 0.0, 0.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLo;').replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vec2(vLo.x + vLo.z * 0.8, vLo.y); float big = qn(q * 1.7 + 3.0) * 0.6 + qn(q * 4.6) * 0.4, fine = qn(q * 11.0);
          diffuseColor.rgb *= 1.0 + (smoothstep(0.50, 0.56, big) - 0.5) * 0.13 + (smoothstep(0.62, 0.7, fine) - 0.3) * 0.07;
          float cv = qn(q * vec2(1.5, 1.1) + 21.0) + (fine - 0.5) * 0.10, aw = fwidth(cv) + 0.004;
          diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.004, 0.012 + aw, abs(cv - 0.5))) * smoothstep(0.52, 0.62, qn(q * 0.9 + 40.0)) * 0.42;
          float grow = smoothstep(0.0, 0.16, qn(q * 3.4 + 9.0) * 0.7 + qn(q * 8.0 + 5.0) * 0.24 - max(vLo.y - 0.1, 0.0) * 0.62 - 0.14);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.13, 0.27, 0.07), vec3(0.24, 0.42, 0.10), smoothstep(0.45, 0.6, fine)), grow * 0.9); }`);
    }
    // Bark and timber: long brush strokes on anything brown.
    if (grain) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 dc = diffuseColor.rgb; float brown = step(dc.g * 1.35, dc.r) * step(dc.b * 1.2, dc.g) * smoothstep(0.66, 0.55, dc.r), y = vWp.y * 0.8 + qn(vWp.xz * 0.7) * 3.0;
          float run = (qn(vec2(vWp.x * 7.0 + vWp.y * 0.5, y)) + qn(vec2(vWp.z * 7.0 + 30.0, y + 5.0))) * 0.5;
          diffuseColor.rgb *= 1.0 + brown * smoothstep(55.0, 18.0, distance(vWp, uCam)) * (smoothstep(0.58, 0.62, run) * 0.30 - smoothstep(0.42, 0.38, run) * 0.26);
          ${grain === 'planks' ? `vec3 pn = normalize(cross(dFdx(vWp), dFdy(vWp))); float pk = fract(dot(vWp, normalize(vec3(pn.z, 0.0001, -pn.x))) / 0.42);
          diffuseColor.rgb *= 1.0 - brown * step(abs(pn.y), 0.5) * smoothstep(0.045, 0.02, min(pk, 1.0 - pk)) * 0.35;` : ''} }`);
    // Each clump's own tint belongs on the white petals, not on stems and leaves.
    if (petals) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = mix(color.rgb, vColor.rgb, step(0.9, min(color.r, min(color.g, color.b))));
        #endif`);
    // Roofs: rows of rounded tiles on any bright slope.
    if (tiles) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 dc = diffuseColor.rgb, rn = normalize(cross(dFdx(vWp), dFdy(vWp))); float hi = max(dc.r, max(dc.g, dc.b)), lo = min(dc.r, min(dc.g, dc.b));
          float roof = smoothstep(0.12, 0.2, rn.y) * smoothstep(0.985, 0.95, rn.y) * smoothstep(0.55, 0.65, (hi - lo) / max(hi, 0.001)) * step(dc.g, max(dc.r, dc.b));
          float up = vWp.y / sqrt(max(1.0 - rn.y * rn.y, 0.01)) / 0.4, row = floor(up), over = dot(vWp, normalize(vec3(rn.z, 0.0001, -rn.x))) / 0.46 + 0.5 * mod(row, 2.0), lip = fract(over) * 2.0 - 1.0;
          float shade = smoothstep(0.10, 0.0, fract(up) - 0.34 * lip * lip);
          diffuseColor.rgb *= 1.0 + roof * smoothstep(70.0, 25.0, distance(vWp, uCam)) * ((qh(vec2(floor(over), row)) - 0.5) * 0.2 - shade * 0.3); }`);
  };
  mat.customProgramCacheKey = () => `q${sway}|${cutout}|${rim}|${leaf}|${brick}|${graze}|${grain}|${tiles}|${petals}|${stone}`;
  return mat;
}

const cache = new Map();
export function toon(opts = {}) {
  const { color = 0xffffff, sway = 0, cutout = false, rim = 0.35, emissive = 0, glow = 1, vertexColors = false, side = THREE.FrontSide, fresh = false, brick = false, graze = false, grain = false, tiles = false, petals = false, stone = false } = opts;
  const key = JSON.stringify([color, sway, cutout, rim, emissive, glow, vertexColors, side, brick, graze, grain, tiles, petals, stone]);
  if (!fresh && cache.has(key)) return cache.get(key);
  const m = patch(new THREE.MeshToonMaterial({ color, gradientMap: ramp, vertexColors, side, emissive, emissiveIntensity: glow }), { sway, cutout, rim, brick, graze, grain, tiles, petals, stone });
  if (!fresh) cache.set(key, m);
  return m;
}
export const paint = (opts = {}) => toon({ vertexColors: true, ...opts });

// Lets a flat-coloured part dissolve together with the solid one it sits on.
export const seeThrough = (mat) => patch(mat, { cutout: true });
// Flat glowing colour that ignores the lights (windows, crystals, magic).
export const glowMat = (color, opacity = 1, additive = false) => new THREE.MeshBasicMaterial({
  color, transparent: opacity < 1 || additive, opacity, depthWrite: !(opacity < 1 || additive),
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: additive ? THREE.DoubleSide : THREE.FrontSide,
});

// Foliage cards: the lit material plus a matching one for the shadow pass.
export function leafMats(map, sway, whole) {
  const m = patch(new THREE.MeshToonMaterial({ gradientMap: ramp, vertexColors: true, map, alphaTest: 0.5 }), { sway, rim: 0, leaf: whole ? 'whole' : 'part' });
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
  d.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 corner; uniform float uTime;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        float ls = length(instanceMatrix[0].xyz), la = corner.z;
        mvPosition.xy += mat2(cos(la), sin(la), -sin(la), cos(la)) * corner.xy * ls; gl_Position = projectionMatrix * mvPosition;`);
  };
  return [m, d];
}

/* ---------- geometry ---------- */
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, n = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, n, 1, open);
export const cone = (r, h, n = 10) => new THREE.ConeGeometry(r, h, n);
export const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const ico = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
export const octa = (r) => new THREE.OctahedronGeometry(r);
export const torus = (r, t, a = 8, b = 20, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, b, arc);

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function matrix(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
  return new THREE.Matrix4().compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)).clone(), sc);
}

export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.stack = new THREE.Matrix4(); }

  // Draw the following parts relative to this placement.
  at(p, r, s) { this.stack = matrix(p, r, s); return this; }

  // color: a hex, or [bottom, top] for a vertical gradient.
  add(geo, color, p, r, s) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    _m.copy(this.stack).multiply(matrix(p, r, s));
    g.computeBoundingBox();
    const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y;
    const local = g.attributes.position.array.slice();
    g.applyMatrix4(_m);
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const a = new THREE.Color(Array.isArray(color) ? color[0] : color);
    const b = new THREE.Color(Array.isArray(color) ? color[1] : color);
    const c = new THREE.Color();
    for (let i = 0; i < P.length; i += 3) {
      this.pos.push(P[i], P[i + 1], P[i + 2]);
      this.nor.push(N[i], N[i + 1], N[i + 2]);
      c.lerpColors(a, b, y1 > y0 ? (local[i + 1] - y0) / (y1 - y0) : 0);
      this.col.push(c.r, c.g, c.b);
    }
    return this;
  }

  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }

  mesh(opts = {}) { return shadowed(new THREE.Mesh(this.geometry(), paint(opts))); }
}

export function shadowed(m, cast = true, receive = true) { m.castShadow = cast; m.receiveShadow = receive; return m; }

// Lumpy blob for foliage and boulders: same vertices stay welded.
export function blob(r, detail, amount, seed, squash = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + (noise(x / r * 1.7 + seed, y / r * 1.7 + z / r * 1.7 + seed * 2) - 0.5) * amount;
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  g.computeVertexNormals();
  if (detail > 0) {
    // computeVertexNormals on an unindexed mesh is faceted, so blend towards round.
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) || 1;
      n.setXYZ(i, lerp(n.getX(i), p.getX(i) / l, 0.8), lerp(n.getY(i), p.getY(i) / l, 0.8), lerp(n.getZ(i), p.getZ(i) / l, 0.8));
    }
  }
  return g;
}

/* ---------- textures drawn on canvas ---------- */
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let _glow;
export function glowTexture() {
  return _glow ||= canvasTexture(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    for (const [p, a] of [[0.12, 0.6], [0.28, 0.24], [0.5, 0.07], [0.75, 0.015]]) r.addColorStop(p, `rgba(255,255,255,${a})`);
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
}
export function halo(color, size, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(size);
  return s;
}

// A sign face: text or a glyph on a transparent or solid ground.
export function label(text, { w = 256, h = 128, font = '700 72px Almendra, serif', color = '#fff', bg = null, edge = null } = {}) {
  return canvasTexture(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = text.split('\n');
    const size = parseInt(font.match(/(\d+)px/)[1], 10);
    lines.forEach((l, i) => {
      const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.05;
      if (edge) { g.strokeStyle = edge; g.lineWidth = size * 0.09; g.lineJoin = 'round'; g.strokeText(l, w / 2, y, w * 0.92); }
      g.fillText(l, w / 2, y, w * 0.92);
    });
  });
}

// Soft shadows need the GPU to compare depths while it reads them. Where that
// always answers "in shade" (the iOS Simulator), the whole island would go dark.
function comparesDepth() {
  const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return true;
  const p = gl.createProgram(), shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, `#version 300 es\n${src}`); gl.compileShader(s); gl.attachShader(p, s); };
  shader(gl.VERTEX_SHADER, 'void main() { gl_Position = vec4(0.0, 0.0, 0.0, 1.0); gl_PointSize = 4.0; }');
  shader(gl.FRAGMENT_SHADER, 'precision highp float; precision highp sampler2DShadow; uniform sampler2DShadow t; out vec4 o; void main() { o = vec4(texture(t, vec3(0.5))); }');
  gl.linkProgram(p); gl.useProgram(p);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 1, 1);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0); gl.drawBuffers([gl.NONE]);
  gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, 1, 1); gl.drawArrays(gl.POINTS, 0, 1); const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.getExtension('WEBGL_lose_context')?.loseContext(); return px[0] > 127;
}

// The shadow kind to use. Without depth comparison, the plain kind gives hard,
// blocky edges, so blend the neighbouring texels here instead.
export function shadowType() {
  if (comparesDepth()) return THREE.PCFShadowMap;
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadow = step( shadowCoord.z, depth );', `shadow = 0.0;
    vec2 at = shadowCoord.xy * shadowMapSize - 1.0, k = fract(at); vec3 kx = vec3(1.0 - k.x, 1.0, k.x) * 0.5, ky = vec3(1.0 - k.y, 1.0, k.y) * 0.5;
    for (int i = 0; i < 9; i++) shadow += step(shadowCoord.z, textureLod(shadowMap, (floor(at) + 0.5 + vec2(i % 3, i / 3)) / shadowMapSize, 0.0).r) * kx[i % 3] * ky[i / 3];`);
  return THREE.BasicShadowMap;
}
