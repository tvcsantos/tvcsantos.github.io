// Post-processing: bloom, a gentle tilt-shift for the miniature feel, vignette
// and filmic colour. Also drops resolution if the device cannot keep up.
import * as T from '../../lib/three.min.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export function createPost(renderer) {
  const opts = { type: T.HalfFloatType, depthBuffer: false };
  const main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 });
  const half = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const small = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opts));
  const cam = new T.Object3D(), scene = new T.Scene();
  const view = new T.PerspectiveCamera();
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad, cam);

  const shader = (uniforms, fragmentShader) => new T.ShaderMaterial({ uniforms, fragmentShader, vertexShader: VERT, depthTest: false, depthWrite: false });
  const blur = shader({ tMap: { value: null }, uStep: { value: new T.Vector2() }, uMin: { value: 0 } }, `
    varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uStep; uniform float uMin;
    vec3 tap(vec2 o) {
      vec3 c = min(texture2D(tMap, vUv + o).rgb, vec3(6.0));
      float l = max(c.r, max(c.g, c.b));
      return uMin > 0.0 ? c * smoothstep(uMin, uMin + 0.6, l) : c;
    }
    void main() {
      vec3 c = tap(vec2(0.0)) * 0.227;
      c += (tap(uStep * 1.385) + tap(-uStep * 1.385)) * 0.316;
      c += (tap(uStep * 3.231) + tap(-uStep * 3.231)) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }`);
  const final = shader({
    tMain: { value: main.texture }, tSoft: { value: half[1].texture }, tGlow: { value: small[1].texture },
    uTilt: { value: 1 }, uGlow: { value: 0.5 }, uTint: { value: new T.Color(1, 1, 1) }, uFocus: { value: 0.46 },
  }, `
    varying vec2 vUv; uniform sampler2D tMain, tSoft, tGlow; uniform float uTilt, uGlow, uFocus; uniform vec3 uTint;
    void main() {
      float away = abs(vUv.y - uFocus);
      float t = smoothstep(0.24, 0.56, away) * uTilt;
      vec3 c = mix(texture2D(tMain, vUv).rgb, texture2D(tSoft, vUv).rgb, t);
      c += texture2D(tGlow, vUv).rgb * uGlow;
      vec2 q = vUv - 0.5;
      c *= uTint * (1.0 - dot(q, q) * 0.42);
      c *= 0.84;
      c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.1);
      c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
    }`);

  const pass = (material, target) => {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, view);
  };
  const soften = (from, pair, spread, min) => {
    blur.uniforms.uMin.value = min;
    blur.uniforms.tMap.value = from.texture;
    blur.uniforms.uStep.value.set(spread / pair[0].width, 0);
    pass(blur, pair[0]);
    blur.uniforms.uMin.value = 0;
    blur.uniforms.tMap.value = pair[0].texture;
    blur.uniforms.uStep.value.set(0, spread / pair[0].height);
    pass(blur, pair[1]);
  };

  const ladder = [2, 1.5, 1.15, 0.85];
  let level = 0, slow = 0, ratio = 1;
  function resize() {
    ratio = Math.min(window.devicePixelRatio || 1, ladder[level]);
    renderer.setPixelRatio(ratio);
    renderer.setSize(innerWidth, innerHeight, false);
    const w = Math.max(8, Math.round(innerWidth * ratio)), h = Math.max(8, Math.round(innerHeight * ratio));
    main.setSize(w, h);
    half.forEach(t => t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)));
    small.forEach(t => t.setSize(Math.ceil(w / 6), Math.ceil(h / 6)));
  }

  return {
    resize, final: final.uniforms,
    render(world, camera, tilt) {
      final.uniforms.uTilt.value = tilt;
      renderer.setRenderTarget(main);
      renderer.render(world, camera);
      soften(main, half, 1.3, 0);
      soften(half[1], small, 1, 0.95);
      soften(small[1], small, 2.1, 0);
      pass(final, null);
    },
    // Feed real frame times (ms); steps the resolution down after a slow spell.
    measure(ms) {
      if (ms > 120 || document.hidden) { slow = 0; return; } // background tab, not a slow GPU
      slow = ms > 24 ? slow + 1 : Math.max(0, slow - 2);
      if (slow > 50 && level < ladder.length - 1) { level++; slow = 0; resize(); }
    },
  };
}
