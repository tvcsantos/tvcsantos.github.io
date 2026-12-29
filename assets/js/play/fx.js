// Pooled particles: dust, leaves, sparks, smoke and confetti. One draw call.
import * as T from '../../lib/three.min.js';
import { isCalm } from './ui.js';

const SHAPES = { soft: 0, star: 1, chip: 2 };

export function createFx(max = 320) {
  const live = [], data = {
    position: new Float32Array(max * 3), tint: new Float32Array(max * 4), look: new Float32Array(max * 3), // size, shape, spin
  };
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(data.position, 3));
  geo.setAttribute('tint', new T.BufferAttribute(data.tint, 4));
  geo.setAttribute('look', new T.BufferAttribute(data.look, 3));
  const uniforms = { uScale: { value: 1 } };
  const points = new T.Points(geo, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 tint; attribute vec3 look; uniform float uScale; varying vec4 vTint; varying vec2 vLook;
      void main() {
        vTint = tint; vLook = look.yz;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = look.x * uScale * projectionMatrix[1][1] / -mv.z;
      }`,
    fragmentShader: `
      varying vec4 vTint; varying vec2 vLook;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vLook.y), s = sin(vLook.y);
        p = mat2(c, -s, s, c) * p;
        float a;
        if (vLook.x < 0.5) a = smoothstep(0.5, 0.1, length(p));
        else if (vLook.x < 1.5) { float r = length(p), k = 0.24 + 0.2 * pow(abs(cos(atan(p.y, p.x) * 2.5)), 3.0); a = smoothstep(k, k - 0.05, r); }
        else a = step(abs(p.x), 0.42) * step(abs(p.y), 0.22);
        if (a < 0.01) discard;
        gl_FragColor = vec4(vTint.rgb, vTint.a * a);
      }`,
  }));
  points.frustumCulled = false;
  const pick = (v, fallback) => (v === undefined ? fallback : Array.isArray(v) ? v[0] + Math.random() * (v[1] - v[0]) : v);
  const color = new T.Color();

  return {
    points,
    // `size` and `life` take a number or a [min, max] range. With `to`, each one
    // flies there over its life instead of scattering. `round` scatters in every direction.
    burst({ at, count = 10, colors, speed = 1.5, up = 1.5, gravity = 4, drag = 1, life = [0.4, 0.8], size = [0.1, 0.2], spread = 0.1, shape = 'soft', glow = 1, alpha = 1, grow = 0, to, round }) {
      if (isCalm()) return;
      for (let i = 0; i < count && live.length < max; i++) {
        const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.6);
        color.set(colors[Math.floor(Math.random() * colors.length)]).multiplyScalar(glow);
        const p = {
          x: at.x + (Math.random() - 0.5) * spread, y: at.y + (Math.random() - 0.5) * spread, z: at.z + (Math.random() - 0.5) * spread,
          vx: Math.cos(a) * v, vy: up * (0.5 + Math.random() * 0.7), vz: Math.sin(a) * v,
          r: color.r, g: color.g, b: color.b, a: alpha, gravity, drag, grow, age: 0, life: pick(life), size: pick(size),
          shape: SHAPES[shape], turn: Math.random() * 6, spin: (Math.random() - 0.5) * 9,
        };
        if (round) { const h = Math.random() * 2 - 1, k = speed * (0.75 + Math.random() * 0.25), w = Math.sqrt(1 - h * h); Object.assign(p, { vx: Math.cos(a) * w * k, vy: h * k, vz: Math.sin(a) * w * k }); }
        if (to) Object.assign(p, { vx: (to.x - p.x) / p.life, vy: (to.y - p.y) / p.life, vz: (to.z - p.z) / p.life, gravity: 0, drag: 0 });
        live.push(p);
      }
    },
    update(dt, height) {
      uniforms.uScale.value = height * 0.5;
      let n = 0;
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i];
        p.age += dt;
        if (p.age >= p.life) { live.splice(i, 1); continue; }
        const slow = Math.exp(-p.drag * dt);
        p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow - p.gravity * dt;
        p.x += p.vx * dt; p.y = Math.max(0.03, p.y + p.vy * dt); p.z += p.vz * dt; p.turn += p.spin * dt;
      }
      for (const p of live) {
        const t = p.age / p.life;
        data.position.set([p.x, p.y, p.z], n * 3);
        data.tint.set([p.r, p.g, p.b, p.a * Math.min(1, (1 - t) * 2.2)], n * 4);
        data.look.set([p.size * (1 + p.grow * t), p.shape, p.turn], n * 3);
        n++;
      }
      geo.setDrawRange(0, n);
      for (const k of ['position', 'tint', 'look']) geo.attributes[k].needsUpdate = true;
    },
  };
}
