// Post-processing: ambient occlusion, depth of field for the miniature feel,
// bloom, vignette and filmic colour. Drops quality if the device cannot keep up.
import * as T from '../../lib/three.min.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function createPost(renderer) {
  const opts = { type: T.HalfFloatType, depthBuffer: false };
  const main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(4, 4) });
  const field = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const wide = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const shade = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const quarter = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const small = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const cam = new T.Object3D(), scene = new T.Scene();
  const view = new T.PerspectiveCamera(), tan = new T.Vector2();
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad, cam);

  const shader = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, fragmentShader, vertexShader: VERT, depthTest: false, depthWrite: false });
  // near, far, and the half-size of the view at distance 1
  const lens = { value: new T.Vector4() }, depth = { value: main.depthTexture };
  const DEPTH = `
    uniform sampler2D tDepth; uniform vec4 uLens;
    float dist(vec2 uv) { return uLens.x * uLens.y / (uLens.y - (uLens.y - uLens.x) * texture2D(tDepth, uv).r); }`;
  const focal = { uFocus: { value: 20 }, uTilt: { value: 1 } };
  const DEFOCUS = `
    ${DEPTH} uniform float uFocus, uTilt;
    float defocus(vec2 uv) {
      float d = dist(uv), off = (d - uFocus) / d;
      return smoothstep(0.12, 0.62, off > 0.0 ? off : -off * 0.4) * uTilt; // gentler in front of the subject
    }`;
  // uMin keeps only bright pixels, for bloom. uMask weighs pixels by how far out
  // of focus they are, so sharp things do not smear into a blurred background.
  const blur = shader({ tMap: { value: null }, uStep: { value: new T.Vector2() }, uMin: { value: 0 }, uMask: { value: 0 }, tDepth: depth, uLens: lens, ...focal }, `
    varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep; uniform float uMin, uMask; ${DEFOCUS}
    vec4 tap(vec2 o) {
      vec4 c = min(texture2D(tMap, vUv + o), vec4(6.0));
      float l = max(c.r, max(c.g, c.b));
      if (uMin > 0.0) c *= smoothstep(uMin, uMin + 0.6, l);
      if (uMask > 0.0) c = vec4(c.rgb, 1.0) * (defocus(vUv + o) + 0.004);
      return c;
    }
    void main() {
      vec4 c = tap(vec2(0.0)) * 0.227;
      c += (tap(uStep * 1.385) + tap(-uStep * 1.385)) * 0.316;
      c += (tap(uStep * 3.231) + tap(-uStep * 3.231)) * 0.0703;
      gl_FragColor = c;
    }`);
  // Ambient occlusion from the depth buffer, at half resolution
  const occlude = shader({ tDepth: depth, uLens: lens, uTexel: { value: new T.Vector2() } }, `
    varying vec2 vUv; uniform vec2 uTexel; ${DEPTH}
    // Snap to pixel centres: at half resolution, uvs fall right between them
    vec3 at(vec2 uv) { uv = (floor(uv / uTexel + 0.25) + 0.5) * uTexel; float d = dist(uv); return vec3((uv * 2.0 - 1.0) * uLens.zw * d, -d); }
    vec3 slope(vec3 p, vec2 o) {
      vec3 a = at(vUv + o) - p, b = p - at(vUv - o);
      return abs(a.z) < abs(b.z) ? a : b;
    }
    void main() {
      vec3 p = at(vUv);
      float d = -p.z;
      if (d > 48.0) { gl_FragColor = vec4(1.0, d, 0.0, 1.0); return; }
      vec3 n = normalize(cross(slope(p, vec2(uTexel.x, 0.0)), slope(p, vec2(0.0, uTexel.y))));
      float spin = 6.283 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec2 reach = 0.62 / (uLens.zw * d) * 0.5;
      float sum = 0.0;
      for (int i = 0; i < 10; i++) {
        float r = (float(i) + 0.6) / 10.0, a = float(i) * 2.4 + spin;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * reach;
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) continue;
        vec3 v = at(uv) - p;
        float l = dot(v, v);
        sum += max(0.0, dot(v, n) - 0.006 * d) / (l + 0.03) * smoothstep(1.3, 0.3, l);
      }
      float ao = max(0.0, 1.0 - sum * 0.147);
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(30.0, 48.0, d)), d, 0.0, 1.0);
    }`);
  const settle = shader({ tMap: { value: null }, uStep: { value: new T.Vector2() } }, `
    varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep;
    void main() {
      vec2 c = texture2D(tMap, vUv).rg; float sum = c.r, all = 1.0;
      for (int i = -3; i <= 3; i++) {
        if (i == 0) continue;
        vec2 s = texture2D(tMap, vUv + uStep * float(i)).rg;
        float w = exp(-abs(s.g - c.g) * 5.0);
        sum += s.r * w; all += w;
      }
      gl_FragColor = vec4(sum / all, c.g, 0.0, 1.0);
    }`);
  const final = shader({
    tMain: { value: main.texture }, tSoft: { value: field[1].texture }, tWide: { value: wide[1].texture }, tGlow: { value: small[1].texture }, tShade: { value: shade[1].texture },
    tDepth: depth, uLens: lens, ...focal, uShade: { value: 1 }, uGlow: { value: 0.5 }, uTint: { value: new T.Color(1, 1, 1) },
  }, `
    varying vec2 vUv; uniform sampler2D tMain, tSoft, tWide, tGlow, tShade; uniform float uGlow, uShade; uniform vec3 uTint;
    ${DEFOCUS}
    void main() {
      float blur = defocus(vUv);
      vec4 soft = texture2D(tSoft, vUv), wide = texture2D(tWide, vUv);
      vec3 c = mix(texture2D(tMain, vUv).rgb, soft.rgb / max(soft.a, 0.001), smoothstep(0.0, 0.45, blur));
      c = mix(c, wide.rgb / max(wide.a, 0.001), smoothstep(0.4, 1.0, blur));
      // Occlusion tints towards a cool shadow rather than black, and spares lights
      float ao = mix(1.0, texture2D(tShade, vUv).r, uShade * smoothstep(2.4, 1.1, max(c.r, max(c.g, c.b))));
      c *= mix(vec3(0.24, 0.27, 0.42), vec3(1.0), ao);
      c += texture2D(tGlow, vUv).rgb * uGlow;
      vec2 q = vUv - 0.5;
      c *= uTint * (1.0 - dot(q, q) * 0.42);
      c *= 0.86;
      c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, 1.06);
      c += mix(vec3(-0.006, 0.002, 0.014), vec3(0.012, 0.004, -0.012), smoothstep(0.05, 0.6, l)); // cool shadows, warm lights
      c = max(c, vec3(0.0));
      c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
    }`);

  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, view);
  };
  const soften = (from, pair, spread, min, mask = 0) => {
    blur.uniforms.uMask.value = mask;
    blur.uniforms.uMin.value = min;
    blur.uniforms.tMap.value = from.texture;
    blur.uniforms.uStep.value.set(spread / pair[0].width, 0);
    pass(blur, pair[0]);
    blur.uniforms.uMin.value = blur.uniforms.uMask.value = 0;
    blur.uniforms.tMap.value = pair[0].texture;
    blur.uniforms.uStep.value.set(0, spread / pair[0].height);
    pass(blur, pair[1]);
  };

  const MOST = 4.8e6; // pixels: with the smoothing on, more gains nothing you can see
  // [pixel ratio cap, ambient occlusion and river reflections]
  const ladder = [[2, true], [1.5, true], [1.15, false], [0.85, false]];
  let level = 0, slow = 0, ratio = 1, settling = 60;
  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, ladder[level][0], Math.sqrt(MOST / (innerWidth * innerHeight)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    const w = Math.max(8, Math.round(innerWidth * ratio)), h = Math.max(8, Math.round(innerHeight * ratio));
    main.setSize(w, h);
    field.forEach(t => t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
    quarter.forEach(t => t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)));
    wide.forEach(t => t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)));
    shade.forEach(t => t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
    small.forEach(t => t.setSize(Math.ceil(w / 6), Math.ceil(h / 6)));
  }

  return {
    resize, final: final.uniforms,
    get rich() { return ladder[level][1]; },
    size: main,
    // `focus` is the distance that stays sharp
    render(world, camera, { blur: tilt = 1, focus }) {
      const { x, y } = tan.set(Math.tan(camera.fov * Math.PI / 360) * camera.aspect, Math.tan(camera.fov * Math.PI / 360));
      lens.value.set(camera.near, camera.far, x, y);
      focal.uTilt.value = tilt;
      focal.uFocus.value = focus;
      final.uniforms.uShade.value = ladder[level][1] ? 1 : 0;
      renderer.setRenderTarget(main);
      renderer.render(world, camera);
      if (ladder[level][1]) {
        occlude.uniforms.uTexel.value.set(1 / main.width, 1 / main.height);
        pass(occlude, shade[1]);
        settle.uniforms.tMap.value = shade[1].texture;
        settle.uniforms.uStep.value.set(1 / shade[0].width, 0);
        pass(settle, shade[0]);
        settle.uniforms.tMap.value = shade[0].texture;
        settle.uniforms.uStep.value.set(0, 1 / shade[0].height);
        pass(settle, shade[1]);
      }
      soften(main, field, 1.1, 0, 1);
      soften(field[1], wide, 1.6, 0);
      soften(main, quarter, 1, 0.95);
      soften(quarter[1], small, 1, 0);
      soften(small[1], small, 2.1, 0);
      pass(final, null);
    },
    // Feed real frame times (ms); steps the resolution down after a slow spell.
    measure(ms) {
      if (settling > 0) { settling--; return; } // shaders are still compiling
      if (ms > 120 || document.hidden) { slow = 0; return; } // background tab, not a slow GPU
      slow = ms > 24 ? slow + (ms > 36 ? 3 : 1) : Math.max(0, slow - 2); // a struggling phone steps down within a second
      if (slow > 50 && level < ladder.length - 1) { level++; slow = 0; resize(); }
    },
  };
}
