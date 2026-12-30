// Particles, sword arcs and shockwaves.
import * as THREE from './lib/three.min.js';
import { U, clamp, lerp, toon } from './gfx.js';
import { ground } from './terrain.js';

export class Particles {
  constructor(scene, n = 700) {
    this.n = n; this.i = 0; this.p = [];
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uRows: U.uRows },
      vertexShader: 'attribute vec4 aCol; attribute float aSize; uniform float uRows; varying vec4 vC; void main() { vC = aCol; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uRows * projectionMatrix[1][1] * 0.3614 / -v.z; gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying vec4 vC; void main() { if (vC.a <= 0.0 || length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vC;
        #include <colorspace_fragment>
      }`,
    });
    this.mesh = new THREE.Points(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    for (let i = 0; i < n; i++) this.p.push({ life: 0 });
    this.c = new THREE.Color();
  }

  emit(at, { n = 10, color = 0xffffff, speed = 3, up = 2, size = 0.12, life = 0.6, gravity = 9, spread = 0.2, ball = false, glow = 1 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.n, q = this.p[i], a = Math.random() * 6.28, s = speed * (0.4 + Math.random() * 0.8);
      const c = Array.isArray(color) ? color[Math.random() * color.length | 0] : color;
      q.life = q.max = life * (0.7 + Math.random() * 0.6); q.size = size * (0.6 + Math.random() * 0.8); q.g = gravity;
      q.vx = Math.cos(a) * s; q.vz = Math.sin(a) * s; q.vy = up * (0.5 + Math.random());
      if (ball) { const h = Math.random() * 2 - 1, w = Math.sqrt(1 - h * h), v = speed * (0.85 + Math.random() * 0.25); q.vx = Math.cos(a) * w * v; q.vz = Math.sin(a) * w * v; q.vy = h * v + up; }
      this.pos.set([at.x + (Math.random() - 0.5) * spread * 2, at.y + (Math.random() - 0.5) * spread, at.z + (Math.random() - 0.5) * spread * 2], i * 3);
      this.c.set(c).multiplyScalar(glow); this.col.set([this.c.r, this.c.g, this.c.b, 1], i * 4); this.size[i] = q.size;
    }
  }

  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const q = this.p[i];
      if (q.life <= 0) { this.col[i * 4 + 3] = 0; continue; }
      q.life -= dt; q.vy -= q.g * dt; const f = Math.exp(-2 * dt); q.vx *= f; q.vz *= f;
      this.pos[i * 3] += q.vx * dt; this.pos[i * 3 + 1] += q.vy * dt; this.pos[i * 3 + 2] += q.vz * dt;
      const k = clamp(q.life / q.max); this.size[i] = q.size * Math.min(1, k * 2); this.col[i * 4 + 3] = q.life > 0 ? Math.min(1, k * 3) : 0;
    }
    for (const a of Object.values(this.mesh.geometry.attributes)) a.needsUpdate = true;
  }
}

// Broken stone: chunks that fly, bounce and shrink away, and the cracks a slam leaves in the floor.
export class Rubble {
  constructor(scene, n = 48) {
    // A block with its corners knocked off square, so no chunk reads as a dice.
    const box = new THREE.BoxGeometry(1, 0.8, 1.2).toNonIndexed(), a = box.attributes.position;
    for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = (x > 0 ? 1 : 0) + (y > 0 ? 2 : 0) + (z > 0 ? 4 : 0); a.setXYZ(i, x * [0.7, 1.15, 1, 0.45, 1.1, 0.6, 0.55, 1][k], y * [1, 0.7, 0.5, 1.2, 1.1, 1, 0.9, 0.55][k], z * [1.1, 0.6, 0.9, 0.7, 0.6, 1, 1.1, 0.75][k]); }
    box.computeVertexNormals(); this.mesh = new THREE.InstancedMesh(box, toon({ fresh: true }), n); this.c = new THREE.Color(0x85848c); for (let i = 0; i < n; i++) this.mesh.setColorAt(i, this.c); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.visible = false; scene.add(this.mesh);
    this.p = Array.from({ length: n }, () => ({ life: 0, at: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler() })); this.i = 0;
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.s = new THREE.Vector3(); this.f = new THREE.Vector3();
    const pts = [], quad = (a, b, w0, w1) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z), u = -z / l, v = x / l; const c = [[a, w0], [a, -w0], [b, w1], [b, -w1]].map(([p, w]) => [p[0] + u * w, 0, p[1] + v * w]); pts.push(...c[0], ...c[2], ...c[1], ...c[1], ...c[2], ...c[3]); };
    for (let k = 0; k < 11; k++) {
      let a = k / 11 * 6.28 + (Math.random() - 0.5) * 0.35, p = [Math.cos(a) * 1.1, Math.sin(a) * 1.1]; const far = 2.6 + Math.random() * 1.7, steps = 5;
      for (let i = 0; i < steps; i++) {
        a += (Math.random() - 0.5) * 0.5; const r = 1.1 + (far - 1.1) * (i + 1) / steps, b = [Math.cos(a) * r, Math.sin(a) * r], w = (j) => 0.07 * (1 - j / steps); quad(p, b, w(i), w(i + 1));
        if (i === 2) { const c = a + (k % 2 ? 0.35 : -0.35); quad(b, [Math.cos(c) * (r + 0.7), Math.sin(c) * (r + 0.7)], 0.035, 0); } p = b;
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.crack = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x37342f, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.crack.visible = false; this.crack.renderOrder = 1; scene.add(this.crack); this.age = 9;
  }

  burst(at, { n = 10, speed = 5, up = 5, size = 0.26, out = 1, color = [0x85848c], flat = 1 } = {}) {
    for (let k = 0; k < n; k++) {
      const q = this.p[this.i = (this.i + 1) % this.p.length], a = Math.random() * 6.28, s = speed * (0.5 + Math.random() * 0.7); q.life = q.max = 1.3 + Math.random() * 0.7; q.size = size * (0.45 + Math.random() * 0.9);
      q.at.set(at.x + Math.cos(a) * out, at.y + 0.3 + Math.random() * 0.5, at.z + Math.sin(a) * out); q.v.set(Math.cos(a) * s, up * (0.5 + Math.random() * 0.7), Math.sin(a) * s); q.r.set(a, a * 2, a * 3); q.spin = 4 + Math.random() * 8; q.flat = flat; this.mesh.setColorAt(this.i, this.c.setHex(color[k % color.length]));
    }
    this.mesh.instanceColor.needsUpdate = true;
  }

  split(at) { this.crack.position.set(at.x, at.y + 0.06, at.z); this.crack.rotation.y = Math.random() * 6.28; this.age = 0; this.crack.visible = true; }

  update(dt) {
    if (this.crack.visible) { this.age += dt; this.crack.scale.setScalar(0.45 + 0.55 * clamp(this.age / 0.12)); this.crack.material.opacity = 0.75 * clamp((4.5 - this.age) / 1.8); this.crack.visible = this.age < 4.5; }
    if (!this.mesh.visible && !this.p.some((q) => q.life > 0)) return; let any = false;
    this.p.forEach((q, i) => {
      if (q.life > 0) {
        q.life -= dt; any = true; q.v.y -= 20 * dt; q.at.addScaledVector(q.v, dt); q.r.x += q.spin * dt; q.r.z += q.spin * 0.7 * dt;
        const low = ground(q.at.x, q.at.z) + q.size * 0.3 * (q.flat ?? 1); if (q.at.y < low) { q.at.y = low; q.v.y = Math.abs(q.v.y) * 0.35; q.v.x *= 0.6; q.v.z *= 0.6; q.spin *= 0.5; }
      }
      this.mesh.setMatrixAt(i, this.m.compose(q.at, this.q.setFromEuler(q.r), this.s.setScalar(q.life > 0 ? q.size * clamp(q.life / 0.35) : 0).multiply(this.f.set(1, q.flat ?? 1, 1))));
    });
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = any;
  }
}

export class Slash {
  constructor(scene) {
    const g = new THREE.RingGeometry(0.75, 1.95, 48, 1).rotateX(-Math.PI / 2);
    this.m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uP: { value: 1 }, uDir: { value: 1 }, uSpan: { value: 1.3 } },
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP; uniform float uP, uDir, uSpan; void main() {
        float a = atan(vP.x, vP.z) * uDir; float k = (a / uSpan + 1.0) * 0.5; if (k < 0.0 || k > 1.0) discard;
        float head = uP * 1.7; float r = (length(vP.xz) - 0.75) / 1.2;
        // A crescent: thin at the tail, widest just behind the blade, and
        // tapered at both ends of the swing so it never stops at a straight line.
        float u = (k - head) / 0.75 + 1.0; if (u < 0.0 || u > 1.0) discard;
        float w = smoothstep(0.0, 0.85, u) * (1.0 - smoothstep(0.88, 1.0, u)) * smoothstep(0.0, 0.14, k) * smoothstep(1.0, 0.86, k);
        float inner = 1.0 - w * 0.62, aw = fwidth(r) * 1.5 + 0.02;
        float body = smoothstep(inner - aw, inner + aw, r) * (1.0 - smoothstep(0.97 - aw, 0.97, r)) * step(0.02, w);
        float core = smoothstep(inner + (0.97 - inner) * 0.35, 0.97, r);
        gl_FragColor = vec4(mix(vec3(0.55, 0.92, 0.96), vec3(1.0), core), body * mix(0.45, 0.95, core) * (1.0 - smoothstep(0.7, 1.0, uP))); }`,
    });
    this.mesh = new THREE.Mesh(g, this.m); this.mesh.visible = false; this.mesh.renderOrder = 4; scene.add(this.mesh); this.t = 9;
  }

  play(pos, yaw, dir, spin, size = 1) { this.mesh.scale.setScalar(size); this.m.uniforms.uDir.value = dir; this.mesh.position.set(pos.x, pos.y + 0.72, pos.z); this.mesh.rotation.set(0, yaw, 0); this.mesh.rotateZ(spin ? 0 : dir * 0.14); this.m.uniforms.uDir.value = dir; this.m.uniforms.uSpan.value = spin ? Math.PI : 1.45; this.t = 0; this.mesh.visible = true; }

  update(dt) { if (!this.mesh.visible) return; this.t += dt; this.m.uniforms.uP.value = this.t / 0.26; if (this.t > 0.26) this.mesh.visible = false; }
}

export class Rings {
  constructor(scene) { this.scene = scene; this.live = []; this.geo = new THREE.RingGeometry(0.86, 1, 64).rotateX(-Math.PI / 2); this.thin = new THREE.RingGeometry(0.95, 1, 64).rotateX(-Math.PI / 2); }

  add(pos, { color = 0xffffff, to = 5, time = 0.6, y = 0.12, onFront } = {}) {
    const m = new THREE.Mesh(color === 0xffffff ? this.thin : this.geo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    if (color === 0xffffff) m.material.color.setScalar(lerp(1, 0.3, U.uNight.value));
    m.position.set(pos.x, pos.y + y, pos.z); this.scene.add(m); this.live.push({ m, t: 0, to, time, onFront, a: color === 0xffffff ? 0.7 : 1 });
  }

  update(dt) {
    this.live = this.live.filter((r) => {
      r.t += dt; const k = r.t / r.time, s = 0.3 + r.to * k; r.m.scale.set(s, 1, s); r.m.material.opacity = Math.max(0, 1 - k) * r.a; r.onFront?.(s);
      if (k < 1) return true;
      this.scene.remove(r.m); r.m.material.dispose(); return false;
    });
  }
}

// A column of light that marks a sigil from across the island.
export function beam(color) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 46, 40, 1, true).translate(0, 23, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...U, uC: { value: new THREE.Color(color) }, uA: { value: 1 } },
    vertexShader: 'varying vec2 vU; varying float vF; void main() { vU = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z)); vF = abs(dot(n.xz, normalize(mv.xz))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; varying float vF; uniform vec3 uC; uniform float uTime, uA; void main() { float s = 0.75 + 0.25 * sin(vU.x * 25.0 + uTime * 2.0); gl_FragColor = vec4(uC, pow(max(0.0, 1.0 - vU.y), 1.8) * 0.42 * s * uA * vF * vF * smoothstep(0.0, 0.012, vU.y)); }',
  }));
  return m;
}
