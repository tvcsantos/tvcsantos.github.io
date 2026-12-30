// Post-processing: contact shading, bloom, sun shafts and the final grade.
import * as THREE from './lib/three.min.js';
import { U } from './gfx.js';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const target = (w, h, opts = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...opts });

export class Post {
  constructor(renderer, quality) {
    this.r = renderer; this.low = quality.low;
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const pass = (uniforms, frag) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
    const t = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });

    this.bright = pass({ tMap: t(), px: v2() }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 px;
      vec3 b(vec2 o) { vec3 c = clamp(texture2D(tMap, vUv + o * px).rgb, 0.0, 6.0); if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(0.86, 1.5, l) / (1.0 + l * 0.25); }
      void main() { gl_FragColor = vec4((b(vec2(-1, -1)) + b(vec2(1, -1)) + b(vec2(-1, 1)) + b(vec2(1, 1))) * 0.25, 1.0); }`);
    this.down = pass({ tMap: t(), px: v2() }, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 px;
      void main() { vec3 c = texture2D(tMap, vUv).rgb * 4.0; c += texture2D(tMap, vUv + px).rgb + texture2D(tMap, vUv - px).rgb + texture2D(tMap, vUv + vec2(px.x, -px.y)).rgb + texture2D(tMap, vUv + vec2(-px.x, px.y)).rgb; gl_FragColor = vec4(c / 8.0, 1.0); }`);
    this.up = pass({ tMap: t(), tAdd: t(), px: v2() }, `varying vec2 vUv; uniform sampler2D tMap, tAdd; uniform vec2 px;
      void main() { vec3 c = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float w = (2.0 - abs(float(x))) * (2.0 - abs(float(y))); c += texture2D(tMap, vUv + vec2(float(x), float(y)) * px).rgb * w; } gl_FragColor = vec4(c / 16.0 * 0.85 + texture2D(tAdd, vUv).rgb, 1.0); }`);

    // Half-resolution contact shading from depth.
    this.ao = pass({ tDepth: t(), px: v2(), inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() } }, `varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec2 px; uniform mat4 inv, proj;
      // Read at pixel centres: depth taken between pixels rounds unevenly and stripes the ground.
      vec3 vp(vec2 u) { vec2 s = vec2(textureSize(tDepth, 0)); u = (floor(u * s + 0.01) + 0.5) / s; vec4 p = inv * vec4(vec3(u, texture2D(tDepth, u).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        vec3 p = vp(vUv); if (p.z < -90.0) { gl_FragColor = vec4(1.0); return; }
        vec3 r = vp(vUv + vec2(px.x, 0.0)) - p, l = p - vp(vUv - vec2(px.x, 0.0)), u = vp(vUv + vec2(0.0, px.y)) - p, d = p - vp(vUv - vec2(0.0, px.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        // Sixteen turns over a 4x4 tile, which the 4x4 blur afterwards averages out exactly.
        vec2 m4 = mod(floor(gl_FragCoord.xy), 4.0); float k4 = m4.x * 4.0 + m4.y, a = 0.0, rot = k4 / 16.0 * 6.28318, rad = 0.62 * proj[1][1] * 0.5 / -p.z;
        for (int i = 0; i < 10; i++) {
          float f = (float(i) + fract(k4 * 0.61803 + 0.5)) / 10.0, an = float(i) * 2.39996 + rot; vec2 o = vec2(cos(an), sin(an)) * sqrt(f) * clamp(rad, 0.004, 0.16); o.x *= proj[0][0] / proj[1][1];
          vec3 q = vp(vUv + o) - p; float len = length(q); a += max(0.0, dot(q, n) / (len + 0.001) - 0.16) * smoothstep(1.25, 0.25, len);
        }
        gl_FragColor = vec4(vec3(1.0 - clamp(a / 10.0 * 2.1, 0.0, 0.75) * smoothstep(90.0, 45.0, -p.z)), 1.0);
      }`);
    // Light streaming past whatever covers the sun.
    this.shaft = pass({ tDepth: t(), sun: { value: new THREE.Vector3() } }, `varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec3 sun;
      void main() { vec2 d = (sun.xy - vUv) / 26.0; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = 0.0, w = 1.0; vec2 u = vUv + d * n;
        for (int i = 0; i < 26; i++) { vec2 in01 = step(vec2(0.0), u) * step(u, vec2(1.0)); s += step(0.99985, texture2D(tDepth, clamp(u, 0.0, 1.0)).r) * w * mix(0.35, 1.0, in01.x * in01.y) * smoothstep(0.75, 0.0, distance(u, sun.xy)); w *= 0.955; u += d; }
        gl_FragColor = vec4(vec3(s / 16.0 * sun.z), 1.0); }`);

    this.final = pass({ tMap: t(), tBloom: t(), tAO: t(), tShaft: t(), px: v2(), uFocus: { value: 0 }, tDepth: t(), inv: { value: new THREE.Matrix4() }, uSunCol: U.uSunCol, uNight: U.uNight, uHurt: { value: 0 }, tSoft: t() }, `varying vec2 vUv; uniform sampler2D tMap, tBloom, tAO, tShaft, tSoft; uniform highp sampler2D tDepth; uniform vec2 px; uniform vec3 uSunCol; uniform float uNight, uHurt, uFocus; uniform mat4 inv;
      float ao() { float s = 0.0; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) s += texture2D(tAO, vUv + (vec2(float(x), float(y)) - 1.5) * px * 2.0).r; return s / 16.0; }
      void main() {
        vec3 c = texture2D(tMap, vUv).rgb; if (!(c.r + c.g + c.b >= 0.0)) c = vec3(0.0); c = max(c, 0.0);
        #ifdef FULL
          vec4 vp = inv * vec4(vec3(vUv, texture2D(tDepth, vUv).r) * 2.0 - 1.0, 1.0); float z = -vp.z / vp.w;
          float a = ao(); c *= mix(vec3(0.34, 0.36, 0.55), vec3(1.0), a);
          // A gentle lens blur behind close-ups. Not on the sky: it would print every star as a cluster of dots.
          if (uFocus > 0.0) { float b = smoothstep(uFocus * 1.5, uFocus * 5.5, z) * smoothstep(400.0, 330.0, z); vec3 s = vec3(0.0); for (int i = 0; i < 14; i++) { float an = float(i) * 2.39996, q = sqrt((float(i) + 0.5) / 14.0) * 7.0 * b; s += min(texture2D(tMap, vUv + vec2(cos(an), sin(an)) * q * px).rgb, vec3(2.5)); } c = mix(c, s / 14.0, step(0.01, b)); }
          c += texture2D(tShaft, vUv).r * uSunCol * mix(0.34, 0.10, uNight);
        #endif
        c += texture2D(tBloom, vUv).rgb * mix(0.34, 0.62, uNight);
        // Roll highlights off instead of clipping them, then grade.
        c *= mix(1.10, 1.22, uNight); c = mix(c, 1.0 - exp(-(c - 0.66) / 0.34) * 0.34, step(0.66, c));
        c = clamp(c, 0.0, 1.0); vec3 g = pow(c, vec3(1.0 / 2.2));
        float l = dot(g, vec3(0.299, 0.587, 0.114)); g = mix(vec3(l), g, 1.13); g = mix(g, g * g * (3.0 - 2.0 * g), 0.16);
        g = mix(g, g * vec3(0.93, 0.98, 1.05), (1.0 - l) * 0.3);
        vec2 q = vUv - 0.5; float vg = dot(q, q); g *= 1.0 - vg * 0.28; g = mix(g, vec3(0.75, 0.12, 0.12), uHurt * smoothstep(0.08, 0.5, vg) * 0.6);
        g += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(g, 1.0);
      }`);
    if (!this.low) this.final.defines = { FULL: 1 };
    this.sun = new THREE.Vector3();
  }

  detail(low) { this.low = low; this.final.defines = low ? {} : { FULL: 1 }; this.final.needsUpdate = true; }

  size(w, h) {
    [this.main, this.aoRT, this.shaftRT, ...(this.mips || []), ...(this.ups || [])].forEach((r) => { r?.depthTexture?.dispose(); r?.dispose(); });
    this.main = target(w, h, { depthBuffer: true, samples: this.low ? 2 : 4 });
    if (!this.low) { this.main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.aoRT = target(w >> 1, h >> 1, { type: THREE.UnsignedByteType }); this.shaftRT = target(w >> 2, h >> 2, { type: THREE.UnsignedByteType }); }
    this.mips = []; for (let i = 0, a = w >> 1, b = h >> 1; i < (this.low ? 4 : 5); i++, a >>= 1, b >>= 1) this.mips.push(target(Math.max(2, a), Math.max(2, b)));
    this.upRT = null; this.ups = this.mips.slice(0, -1).map((m) => target(m.width, m.height));
  }

  draw(mat, out) { this.quad.material = mat; this.r.setRenderTarget(out); this.r.render(this.scene, this.cam); }

  render(scene, camera, { focus = 0, hurt = 0 } = {}) {
    const r = this.r, set = (m, map) => { m.uniforms.tMap.value = map.texture; m.uniforms.px.value.set(1 / map.width, 1 / map.height); };
    r.setRenderTarget(this.main); r.render(scene, camera); const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    set(this.bright, this.main); this.draw(this.bright, this.mips[0]);
    for (let i = 1; i < this.mips.length; i++) { set(this.down, this.mips[i - 1]); this.draw(this.down, this.mips[i]); }
    let last = this.mips[this.mips.length - 1];
    for (let i = this.mips.length - 2; i >= 0; i--) { set(this.up, last); this.up.uniforms.tAdd.value = this.mips[i].texture; this.draw(this.up, this.ups[i]); last = this.ups[i]; }
    const f = this.final.uniforms;
    if (!this.low) {
      const d = this.main.depthTexture, a = this.ao.uniforms; a.tDepth.value = d; a.px.value.set(1 / this.aoRT.width, 1 / this.aoRT.height); a.inv.value.copy(camera.projectionMatrixInverse); a.proj.value.copy(camera.projectionMatrix); this.draw(this.ao, this.aoRT);
      const s = this.sun.copy(U.uSun.value).multiplyScalar(400).add(camera.position), dir = camera.getWorldDirection(new THREE.Vector3()).dot(U.uSun.value); s.project(camera);
      const p = this.shaft.uniforms; p.tDepth.value = d; p.sun.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, dir > 0.1 ? Math.min(1, (dir - 0.1) * 1.6) * Math.max(0, 1 - Math.max(0, Math.max(Math.abs(s.x), Math.abs(s.y)) - 1) * 0.9) : 0); this.draw(this.shaft, this.shaftRT);
      f.tAO.value = this.aoRT.texture; f.tShaft.value = this.shaftRT.texture; f.tDepth.value = d; f.inv.value.copy(camera.projectionMatrixInverse);
    }
    f.uFocus.value = focus; f.uHurt.value = hurt; f.tBloom.value = last.texture; set(this.final, this.main); this.draw(this.final, null); r.shadowMap.autoUpdate = auto;
  }
}
