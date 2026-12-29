// Shared materials. Everything is a Lambert material with small shader patches:
// a soft rim light, drifting cloud shadows, and wind for foliage.
import * as T from '../../lib/three.min.js';

// Animated by the game loop. night: 0 = morning, 1 = dusk.
export const U = { time: { value: 0 }, night: { value: 0 }, clouds: { value: 1 }, wind: { value: 1 }, feet: { value: [new T.Vector2(-99, 0), new T.Vector2(-99, 0)] },
  sun: { value: new T.Vector3(0.5, 0.7, 0.5) }, sunColor: { value: new T.Color(1, 1, 1) }, skyColor: { value: new T.Color(1, 1, 1) },
  lamps: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) }, // xyz, brightness
  mirror: { value: null }, mirrored: { value: 0 }, screen: { value: new T.Vector2(1, 1) },
};

const c = new T.Color();
export const glsl = hex => { c.set(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };

export const NOISE = /* glsl */`
  float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * 0.55 + noise(p * 2.1 + 7.3) * 0.3 + noise(p * 4.3 + 3.1) * 0.15; }
`;

// vertex: code run after `transformed` is set. fragment: code that may edit
// diffuseColor. light: code that may edit outgoingLight.
export function patch(mat, { vertexHead = '', vertex = '', head = '', fragment = '', light = '', uniforms = {}, upNormals = false, rim = 0.35 }, key) {
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.time, uNight: U.night, uClouds: U.clouds, uWind: U.wind, uFeet: U.feet, uSun: U.sun, uSunColor: U.sunColor, uSkyColor: U.skyColor, uLamps: U.lamps }, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; uniform float uTime; uniform float uWind; uniform vec2 uFeet[2];\n${vertexHead}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp_ = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
        #endif
        vWorld = (modelMatrix * wp_).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWorld; uniform float uTime, uNight, uClouds; uniform vec3 uSun, uSunColor, uSkyColor; uniform vec4 uLamps[6];\n${NOISE}\n${head}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${fragment}`)
      .replace('#include <opaque_fragment>', `
        float cloud_ = smoothstep(0.48, 0.72, fbm(vWorld.xz * 0.07 + uTime * vec2(0.035, 0.012)));
        outgoingLight *= 1.0 - 0.26 * cloud_ * uClouds;
        float rim_ = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        outgoingLight += diffuseColor.rgb * rim_ * ${rim.toFixed(2)};
        vec3 facing_ = inverseTransformDirection(normal, viewMatrix), eye_ = normalize(cameraPosition - vWorld);
        if (uNight > 0.45) {
          float lamp_ = 0.0;
          for (int i = 0; i < 6; i++) {
            vec3 to_ = uLamps[i].xyz - vWorld; float d2_ = dot(to_, to_);
            lamp_ += uLamps[i].w * max(0.0, dot(to_, facing_) / sqrt(d2_) * 0.75 + 0.25) / (1.0 + d2_ * 0.5);
          }
          outgoingLight += diffuseColor.rgb * vec3(1.0, 0.6, 0.27) * lamp_;
        }
        ${light}
        #include <opaque_fragment>`);
    if (upNormals) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `
        float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`);
  };
  return mat;
}

const coloured = side => new T.MeshLambertMaterial({ vertexColors: true, ...(side && { side }) });
export const solidMat = patch(coloured(), {
  light: 'outgoingLight += uSunColor * pow(max(0.0, dot(reflect(-eye_, facing_), uSun)), 18.0) * 0.045;',
}, 'solid');
// Hair: strands falling from the crown, a soft band of shine across them, and a
// little sky around the edge so dark hair keeps its shape at dusk
export const hairMat = patch(coloured(), {
  vertexHead: 'varying vec3 vLocal;', vertex: 'vLocal = position;',
  head: 'varying vec3 vLocal;',
  fragment: `
    vec2 round_ = normalize(vLocal.xz + vec2(0.0001, 0.05)); // which way from the crown
    float strand_ = noise(round_ * 7.0 + vLocal.y * 0.9) * 0.5 + noise(round_ * 19.0 + vLocal.y * 1.6 + 9.0) * 0.5;
    diffuseColor.rgb *= 0.72 + 0.62 * strand_;`,
  light: `
    float shine_ = smoothstep(0.3, 0.0, abs(facing_.y - 0.62 + (strand_ - 0.5) * 0.34));
    vec3 air_ = mix(uSkyColor, uSunColor, 0.45);
    outgoingLight += (diffuseColor.rgb * 1.5 + air_ * 0.05) * air_ * shine_ * (0.35 + 0.65 * strand_) * mix(1.0, 2.4, uNight);
    outgoingLight += uSkyColor * mix(1.0, 1.8, uNight) * (0.012 + 0.13 * pow(1.0 - saturate(dot(eye_, facing_)), 2.5));`,
}, 'hair');
// Plaster, stone and wood that stays put: grain, blotches and rain streaks
export const wallMat = patch(coloured(), {
  fragment: `
    vec2 w_ = vec2(vWorld.x + vWorld.z * 0.9, vWorld.y + vWorld.z * 0.3);
    float grain_ = noise(w_ * 42.0) * 0.5 + noise(w_ * 11.0) * 0.5;
    float stain_ = noise(vec2(w_.x * 6.0, w_.y * 0.8)) * 0.6 + noise(w_ * 1.7) * 0.4;
    diffuseColor.rgb *= 0.9 + 0.1 * grain_ + 0.09 * stain_;`,
}, 'wall');
// Paint and enamel: reflects a simple sky
export const glossMat = patch(coloured(), {
  light: `
    vec3 bounce_ = reflect(-eye_, facing_);
    vec3 sky_ = mix(${glsl('#5f7a4c')}, mix(vec3(1.0), uSkyColor, saturate(bounce_.y * 1.3)), smoothstep(-0.08, 0.1, bounce_.y));
    float edge_ = pow(1.0 - saturate(dot(eye_, facing_)), 3.0);
    outgoingLight = mix(outgoingLight, sky_ * mix(1.0, 0.45, uNight), 0.1 + 0.5 * edge_);
    outgoingLight += uSunColor * pow(max(0.0, dot(bounce_, uSun)), 90.0) * 0.9;`,
}, 'gloss');

const SWAY = amount => /* glsl */`
  vec3 origin_ = vec3(0.0);
  #ifdef USE_INSTANCING
    origin_ = instanceMatrix[3].xyz;
  #endif
  float gust_ = sin(uTime * 1.7 + origin_.x * 0.55 + origin_.z * 0.4) + 0.5 * sin(uTime * 3.9 + origin_.x * 1.7);
  float bend_ = position.y * position.y * ${amount} * uWind;
  transformed.x += gust_ * bend_;
  transformed.z += gust_ * bend_ * 0.45;`;
export const leafMat = patch(coloured(T.DoubleSide), {
  vertex: SWAY('0.012'), upNormals: true, rim: 0.3,
  // Anything brown is bark
  fragment: `
    float bark_ = step(vColor.g * 1.12, vColor.r) * step(vColor.r, 0.42);
    float ridge_ = noise(vec2((vWorld.x - vWorld.z) * 16.0, vWorld.y * 3.0)) * 0.7 + noise(vWorld.xy * 24.0) * 0.3;
    diffuseColor.rgb *= mix(1.0, 0.55 + 0.75 * ridge_, bark_);`,
  // Sun shining through the leaves on the far side
  light: 'outgoingLight += diffuseColor.rgb * uSunColor * (1.0 - bark_) * pow(saturate(dot(-eye_, uSun) * 0.5 + 0.5), 3.0) * 0.22;',
}, 'leaf');
// Blades lean away from whoever walks through (uFeet, in world space)
const PART = `
    mat3 turn_ = mat3(modelMatrix);
    vec3 at_ = (modelMatrix * vec4(position, 1.0)).xyz;
    #ifdef USE_INSTANCING
      turn_ = turn_ * mat3(instanceMatrix);
      at_ = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
    #endif
    for (int i = 0; i < 2; i++) {
      vec2 away_ = at_.xz - uFeet[i];
      float near_ = smoothstep(0.85, 0.1, length(away_));
      vec3 push_ = vec3(normalize(away_ + 0.001) * near_ * position.y * 1.15, 0.0).xzy;
      push_.y = -near_ * position.y * 0.45;
      transformed += (push_ * turn_) / max(0.01, dot(turn_[0], turn_[0]));
    }`;
export const grassMat = patch(coloured(T.DoubleSide), { vertex: SWAY('0.22') + PART, upNormals: true, rim: 0 }, 'grass');

// Window glass: reflects the sky by day, warm and bright at dusk.
export const glassMat = patch(new T.MeshLambertMaterial({ vertexColors: true }), {
  light: `
    float streak_ = smoothstep(0.42, 0.5, fract((vWorld.x + vWorld.y) * 0.45)) * smoothstep(0.78, 0.7, fract((vWorld.x + vWorld.y) * 0.45));
    vec3 day_ = mix(${glsl('#5f93ad')}, ${glsl('#c6e6f2')}, saturate(vWorld.y * 0.16 + 0.25)) + streak_ * 0.16;
    float lit_ = smoothstep(0.45, 0.95, uNight);
    outgoingLight = mix(day_, diffuseColor.rgb * (1.5 + 0.3 * noise(vWorld.xy * 3.0)), lit_);`,
}, 'glass');
// LEDs, headlights and screens: always lit.
export const ledMat = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.7, 1.7, 1.7) });

/* ---------- Tiling detail textures ---------- */
export function canvasTexture(w, h, draw, { repeat = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = T.RepeatWrapping;
  return tex;
}
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shade = (hex, k) => { c.set(hex).multiplyScalar(k); return `#${c.getHexString()}`; };

// Four tiles across. Draws wrap so the texture repeats without seams.
const S = 512, TILE = S / 4;
const wrapped = (ctx, x, y, r, draw) => {
  for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) {
    if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
    ctx.save(); ctx.translate(x + ox, y + oy); draw(); ctx.restore();
  }
};
const TEX = {
  grass(ctx) {
    const rand = rng(3);
    ctx.fillStyle = '#b4b4b4'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) {
      const a = (rand() - 0.5) * 1.3, l = 7 + rand() * 11, v = 145 + rand() * 90 | 0;
      wrapped(ctx, rand() * S, rand() * S, 20, () => {
        ctx.rotate(a); ctx.fillStyle = `rgba(${v},${v},${v},0.55)`;
        ctx.beginPath(); ctx.moveTo(-1.8, 0); ctx.quadraticCurveTo(0, -l * 0.6, 0.6, -l); ctx.quadraticCurveTo(1.6, -l * 0.5, 1.8, 0); ctx.fill();
      });
    }
  },
  sand(ctx) {
    const rand = rng(5);
    ctx.fillStyle = '#e3c795'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 240; i++) wrapped(ctx, rand() * S, rand() * S, 60, () => {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(205,170,115,0.10)' : 'rgba(250,232,195,0.12)';
      ctx.beginPath(); ctx.ellipse(0, 0, 20 + rand() * 38, 10 + rand() * 18, rand() * 3, 0, 7); ctx.fill();
    });
    for (let i = 0; i < 420; i++) wrapped(ctx, rand() * S, rand() * S, 10, () => {
      const r = 1.2 + rand() ** 3 * 6;
      ctx.fillStyle = 'rgba(120,85,45,0.28)'; ctx.beginPath(); ctx.ellipse(1, r * 0.45, r, r * 0.75, 0, 0, 7); ctx.fill();
      ctx.fillStyle = ['#d8bd8d', '#efdcb8', '#c9ab7a', '#dcccb0'][rand() * 4 | 0]; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.75, 0, 0, 7); ctx.fill();
    });
  },
  plaza(ctx) {
    const rand = rng(9);
    ctx.fillStyle = '#a3957f'; ctx.fillRect(0, 0, S, S);
    const u = TILE / 2; // half-tile module, slabs of 1x1, 2x1 and 1x2
    const used = new Set();
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      if (used.has(y * 8 + x)) continue;
      let w = 1, h = 1;
      if (rand() < 0.55 && x < 7 && !used.has(y * 8 + x + 1)) w = 2; else if (rand() < 0.5 && y < 7) h = 2;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used.add((y + j) * 8 + x + i);
      const X = x * u + 2.5, Y = y * u + 2.5, WW = w * u - 5, HH = h * u - 5, k = 0.93 + rand() * 0.14;
      ctx.fillStyle = shade('#d9ccb4', k); ctx.beginPath(); ctx.roundRect(X, Y, WW, HH, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,250,235,0.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X + 5, Y + 2); ctx.lineTo(X + WW - 5, Y + 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(110,90,65,0.3)'; ctx.beginPath(); ctx.moveTo(X + 5, Y + HH - 1); ctx.lineTo(X + WW - 5, Y + HH - 1); ctx.stroke();
      for (let i = 0; i < 9 * w * h; i++) { ctx.fillStyle = `rgba(120,100,75,${rand() * 0.18})`; ctx.fillRect(X + rand() * (WW - 3), Y + rand() * (HH - 3), 2.5, 2); }
    }
  },
  // Calcada portuguesa: little limestone and basalt cubes laid in waves
  wave(ctx) {
    const rand = rng(11), n = 48, q = S / n;
    ctx.fillStyle = '#9a9284'; ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const w = y + Math.sin(x / n * Math.PI * 4) * 3.4, dark = ((w % 12) + 12) % 12 < 5;
      ctx.fillStyle = shade(dark ? '#5d666f' : '#f1ebdd', 0.88 + rand() * 0.22);
      ctx.save(); ctx.translate((x + 0.5) * q, (y + 0.5) * q); ctx.rotate((rand() - 0.5) * 0.25);
      ctx.beginPath(); ctx.roundRect(-q * 0.44, -q * 0.44, q * 0.88, q * 0.88, 2); ctx.fill(); ctx.restore();
    }
  },
};
const textures = {};
const tiling = name => (textures[name] = textures[name] || canvasTexture(S, S, TEX[name], { repeat: true }));

/* ---------- Ground ---------- */
const GRASS = /* glsl */`
  vec3 lawn(vec2 p) {
    float big = fbm(p * 0.16), mid = noise(p * 0.9);
    vec3 g = mix(${glsl('#43914a')}, ${glsl('#86c25a')}, smoothstep(0.25, 0.75, big));
    g = mix(g, ${glsl('#5fae56')}, mid * 0.45);
    g = mix(g, ${glsl('#b9c565')}, smoothstep(0.58, 0.85, fbm(p * 0.31 + 40.0)) * 0.45); // sun-dried patches
    float d = texture2D(tGrass, p * 0.25).r;
    return g * (0.62 + d * 0.78);
  }`;
// Short grass over the lawn. Each blade takes the colour of the ground below it.
let carpet = null;
export const carpetMat = () => (carpet = carpet || patch(coloured(T.DoubleSide), {
  uniforms: { tGrass: { value: tiling('grass') } }, rim: 0, upNormals: true,
  // Worked out per vertex: there are far fewer of those than pixels
  vertexHead: `varying vec3 vLawn; uniform sampler2D tGrass;\n${NOISE}\n${GRASS}`,
  vertex: `${SWAY('1.1')}${PART}
    vLawn = lawn((modelMatrix * vec4(origin_, 1.0)).xz + position.xz);`,
  head: 'varying vec3 vLawn;',
  fragment: 'diffuseColor.rgb = vLawn * mix(0.78, 1.5, vColor.r) * mix(vec3(1.0), vec3(1.1, 1.04, 0.72), vColor.r);',
}, 'carpet'));
export function lawnMaterial() {
  return patch(new T.MeshLambertMaterial(), {
    uniforms: { tGrass: { value: tiling('grass') } }, rim: 0,
    head: `uniform sampler2D tGrass;\n${GRASS}`, fragment: 'diffuseColor.rgb = lawn(vWorld.xz);',
  }, 'lawn');
}
// `splat` holds path/plaza/wave/deck per tile, `mask` meadow/water, `ao` baked
// contact shade. Bilinear filtering of the tile maps gives rounded, clean edges.
export function groundMaterial(W, H, { splat, mask, ao }) {
  return patch(new T.MeshLambertMaterial(), {
    rim: 0,
    uniforms: {
      tGrass: { value: tiling('grass') }, tSand: { value: tiling('sand') }, tPlaza: { value: tiling('plaza') }, tWave: { value: tiling('wave') },
      tSplat: { value: splat }, tMask: { value: mask }, tAo: { value: ao },
    },
    head: `uniform sampler2D tGrass, tSand, tPlaza, tWave, tSplat, tMask, tAo;\n${GRASS}`,
    fragment: /* glsl */`
      vec2 p = vWorld.xz;
      vec2 uvT = vec2((p.x + 0.5) / ${W}.0, (-p.y + 0.5) / ${H}.0);
      vec4 s = texture2D(tSplat, uvT);
      vec2 m = texture2D(tMask, uvT).rg;
      float ragged = fbm(p * 2.6) - 0.5;
      float river = m.g + ragged * 0.22 * (1.0 - s.a);
      if (river > 0.5 && s.a < 0.5) discard;

      vec3 col = lawn(p);
      float meadow = smoothstep(0.35, 0.6, m.r + ragged * 0.5);
      col = mix(col, ${glsl('#2f7a34')} * (0.7 + 0.5 * texture2D(tGrass, p * 0.25).r), meadow);

      float bank = smoothstep(0.14, 0.24, river);
      col = mix(col, texture2D(tSand, p * 0.25).rgb * mix(1.0, 0.72, smoothstep(0.38, 0.5, river)), bank);

      float hard = max(s.g, max(s.b, s.a));
      float paved = s.r + s.g + s.b + s.a + ragged * 0.42 * step(hard, s.r);
      vec3 stone = texture2D(tSand, p * 0.25).rgb;
      stone *= 1.0 - 0.18 * smoothstep(0.75, 0.5, paved);
      float total = max(0.001, s.r + s.g + s.b + s.a);
      stone = mix(stone, texture2D(tPlaza, p * 0.25).rgb, smoothstep(0.46, 0.54, s.g / total));
      stone = mix(stone, texture2D(tWave, p * 0.25).rgb, smoothstep(0.46, 0.54, s.b / total));
      float rim_w = 0.66 + 0.2 * smoothstep(0.4, 0.6, s.b / total);
      float kerb = smoothstep(rim_w + 0.02, rim_w - 0.02, paved) * step(s.r + s.a, hard * 0.98) * step(s.a, 0.2);
      stone = mix(stone, ${glsl('#efe6d3')} * (0.92 + 0.1 * noise(p * 6.0)), kerb);
      vec3 road = ${glsl('#6d747d')} * (0.88 + 0.24 * noise(p * 14.0));
      float dash = smoothstep(0.06, 0.045, abs(p.x - 17.5)) * smoothstep(0.02, 0.05, abs(fract(p.y * 0.6) - 0.5) - 0.18);
      road = mix(road, ${glsl('#f6efdc')}, dash);
      stone = mix(stone, road, smoothstep(0.46, 0.54, s.a / total));
      col *= 1.0 - 0.32 * smoothstep(0.2, 0.5, paved); // turf edge
      col = mix(col, stone, smoothstep(0.47, 0.53, paved));

      vec2 inMap = step(vec2(0.0), uvT) * step(uvT, vec2(1.0));
      col *= mix(1.0, texture2D(tAo, uvT).r, inMap.x * inMap.y);
      diffuseColor.rgb = col;`,
  }, `ground${W}x${H}`);
}

// River between z = near (south bank) and z = far (north bank).
export function waterMaterial(near, far) {
  return patch(new T.MeshLambertMaterial(), {
    rim: 0,
    uniforms: { uBank: { value: new T.Vector2(near, far) }, tMirror: U.mirror, uMirrored: U.mirrored, uScreen: U.screen },
    head: `uniform vec2 uBank, uScreen; uniform sampler2D tMirror; uniform float uMirrored;
      float cells(vec2 p) {
        vec2 i = floor(p), f = fract(p); float d = 1.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(x, y), o = vec2(hash(i + g), hash(i + g + 17.0));
          o = 0.5 + 0.42 * sin(uTime * 0.9 + 6.283 * o);
          d = min(d, length(g + o - f));
        }
        return d;
      }
      float swell(vec2 p) {
        return noise(p * vec2(1.1, 2.0) + uTime * vec2(0.3, 0.22)) * 0.6 + noise(p * vec2(2.9, 4.6) - uTime * vec2(0.32, 0.45)) * 0.28 + noise(p * 9.0 + uTime * 0.7) * 0.08;
      }`,
    fragment: /* glsl */`
      vec2 p = vWorld.xz;
      float shore = min(uBank.x - p.y, p.y - uBank.y);
      float lap = noise(p * 0.8 + uTime * 0.18) * 0.55 + sin(uTime * 0.9 + p.x * 0.5) * 0.09;
      float deep = smoothstep(0.1, 3.6, shore + (noise(p * 0.6) - 0.5) * 0.9);
      vec3 col = mix(${glsl('#8adccb')}, ${glsl('#36a3bf')}, smoothstep(0.0, 0.45, deep));
      col = mix(col, ${glsl('#1f6f9f')}, smoothstep(0.35, 1.0, deep));
      // Light playing on the bed where it is shallow
      float web = pow(cells(p * 1.5 + vec2(uTime * 0.12, 0.0)), 3.0);
      col += web * 0.75 * (1.0 - smoothstep(0.0, 0.55, deep));
      // Foam: a soft lip on the sand, then broken lace drifting off it
      float lace = smoothstep(0.52, 0.72, cells(p * 2.6 + vec2(uTime * 0.1, lap)));
      float foam = smoothstep(0.24, 0.08, shore - lap * 0.35) * 0.85;
      foam += lace * smoothstep(1.0, 0.25, shore - lap * 0.6) * 0.6;
      foam += smoothstep(0.045, 0.0, abs(shore - 1.05 - lap)) * 0.35 * noise(p * 3.0);
      foam = saturate(foam);
      col = mix(col, vec3(0.95, 0.98, 1.0), foam);
      diffuseColor.rgb = col;`,
    light: /* glsl */`
      vec2 grad = vec2(swell(p + vec2(0.05, 0.0)), swell(p + vec2(0.0, 0.05))) - swell(p);
      vec3 wave = normalize(vec3(-grad.x * 4.0, 1.0, -grad.y * 4.0));
      float glance = pow(1.0 - saturate(dot(wave, eye_)), 2.2);
      vec2 look = gl_FragCoord.xy / uScreen;
      look = vec2(1.0 - look.x, look.y) + vec2(-wave.x, wave.z) * 0.07;
      // Reflections in moving water smear downwards, which also hides the small mirror's pixels
      vec3 seen = vec3(0.0);
      for (int i = -2; i <= 2; i++) for (int j = 0; j < 2; j++) {
        vec2 o = vec2((float(j) - 0.5) * 0.0028 + float(i) * 0.0007, float(i) * 0.0045);
        seen += min(texture2D(tMirror, clamp(look + o, 0.002, 0.998)).rgb, vec3(3.0)) * 0.1;
      }
      vec3 above = mix(uSkyColor * vec3(0.5, 0.72, 0.95), seen, uMirrored);
      outgoingLight = mix(outgoingLight, above, saturate(0.05 + glance * 0.95) * (1.0 - foam * 0.9));
      // Glitter
      float glint_ = pow(max(0.0, dot(reflect(-eye_, wave), normalize(vec3(-0.3, 0.74, -0.6)))), 620.0) * step(0.45, noise(p * 0.7 + uTime * 0.1));
      outgoingLight += glint_ * uSunColor * 0.8 * (1.0 - foam);`,
  }, 'water');
}
