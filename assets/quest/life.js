// Small things that make the island feel lived in: gulls, butterflies, falling
// petals, chimney smoke and a sailing boat that never comes ashore.
import * as THREE from './lib/three.min.js';
import { U, CLOUD_GLSL, Builder, cyl, cone, sph, box, toon, damp, dampAngle, rng } from './gfx.js';
import { ground } from './terrain.js';
import { CORAL } from './models.js';

const PI = Math.PI;

function gull() {
  const root = new THREE.Group(), b = new Builder();
  b.add(sph(0.16, 12, 8), 0xffffff, [0, 0, 0], [0, 0, 0], [0.8, 0.75, 2]); b.add(sph(0.1, 10, 8), 0xffffff, [0, 0.07, 0.32]); b.add(cone(0.035, 0.14, 6), 0xf2a53a, [0, 0.06, 0.46], [PI / 2, 0, 0]); b.add(cone(0.12, 0.22, 4), 0xdfe8ea, [0, 0, -0.36], [-PI / 2, 0, 0], [1.2, 1, 0.3]);
  root.add(b.mesh());
  const wings = [-1, 1].map((s) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.13, s * 0.5, 0.07, 0.17, 0, 0, -0.13, s * 0.5, 0.07, 0.17, s * 1.05, 0, -0.1, 0, 0, -0.13], 3)); g.computeVertexNormals();
    const w = new THREE.Mesh(g, toon({ color: 0xf4f8f8, side: THREE.DoubleSide, rim: 0 })); w.castShadow = true; root.add(w); return w;
  });
  return { root, wings };
}

function boat() {
  const b = new Builder();
  b.add(sph(1, 20, 10), [0x7a4b2c, 0xa8744a], [0, 0.1, 0], [0, 0, 0], [0.75, 0.55, 2.2]); b.add(box(0.12, 0.08, 4), 0x6d4527, [0, 0.62, 0]); b.add(cyl(0.05, 0.07, 4.4, 8), 0x6d4527, [0, 2.4, 0.3]);
  const g = new THREE.Group(); g.add(b.mesh());
  for (const [pts, c] of [[[0, 4.4, 0.25, 0, 0.9, 0.25, 0.5, 0.9, -1.9], 0xfff6df], [[0, 4.1, 0.4, 0, 0.9, 0.4, 0.3, 0.9, 1.9], CORAL]]) {
    const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); s.computeVertexNormals(); g.add(new THREE.Mesh(s, toon({ color: c, side: THREE.DoubleSide, rim: 0 })));
  }
  return g;
}

export function buildLife(scene, { blossoms, quality }) {
  const R = rng(41);
  const gulls = Array.from({ length: 6 }, (_, i) => { const g = gull(); scene.add(g.root); const a = i * 1.05; return { ...g, cx: Math.cos(a) * 58, cz: Math.sin(a) * 58, r: 12 + R() * 14, y: 13 + R() * 9, v: (0.2 + R() * 0.12) * (i % 2 ? 1 : -1), p: R() * 6 }; });

  const wing = new THREE.CircleGeometry(0.11, 10).scale(0.8, 1.15, 1).translate(0.085, 0, 0).rotateX(-PI / 2);
  const flies = Array.from({ length: quality.low ? 6 : 12 }, (_, i) => {
    const root = new THREE.Group(), m = toon({ color: [0xffd34d, 0xff8fb0, 0x8fc4ff, 0xffffff][i % 4], side: THREE.DoubleSide, rim: 0 });
    const l = new THREE.Mesh(wing, m), r = new THREE.Mesh(wing, m); r.scale.x = -1; root.add(l, r); scene.add(root);
    return { root, l, r, p: R() * 9, yaw: R() * 6, at: new THREE.Vector3(999, 0, 0), to: 0 };
  });

  // Puffs rise from the four village chimneys.
  const pipes = [[-8, 55, PI / 2, 5.4], [-13.5, 21, 2.2, 5.4], [13.5, 20.5, -2.3, 4.6], [-14, 0, 1.0, 5]].map(([x, z, r, w]) => { const lx = w * 0.27, lz = -0.7; return new THREE.Vector3(x + lx * Math.cos(r) + lz * Math.sin(r), ground(x, z) + 4.7, z - lx * Math.sin(r) + lz * Math.cos(r)); });
  const N = 11, puff = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    // Each instance holds its chimney's place, and in the diagonal its phase and its seed.
    vertexShader: `varying vec2 vP; varying float vK, vS; uniform float uTime;
      void main() { vS = instanceMatrix[1][1]; vK = fract(uTime * 0.085 + instanceMatrix[0][0]); vP = position.xy;
        vec3 p = instanceMatrix[3].xyz + vec3(vK * vK * 2.6 + sin(uTime * 0.7 + vK * 5.0) * 0.25 * vK, vK * 4.6, vK * vK * 1.4 + cos(uTime * 0.5 + vK * 4.0) * 0.2 * vK);
        vec4 v = viewMatrix * vec4(p, 1.0); v.xy += position.xy * (0.34 + vK * 1.05); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vP; varying float vK, vS; uniform float uTime; uniform vec3 uCloudL, uCloudS; ${CLOUD_GLSL}
      void main() {
        vec2 q = vP * 1.9 + vS * 17.0 - vec2(0.0, uTime * 0.12); float l = length(vP), lump = qn(q) * 0.65 + qn(q * 2.3 + 5.0) * 0.35;
        // The puff frays from its rim inwards as it climbs.
        float body = 1.0 - l + (lump - 0.5) * 0.75 - vK * 0.38, a = smoothstep(0.12, 0.34, body) * smoothstep(0.0, 0.08, vK) * smoothstep(1.0, 0.45, vK) * 0.72;
        if (a < 0.01) discard;
        float lit = smoothstep(-0.25, 0.3, dot(vP, vec2(0.45, 0.8)) + (lump - 0.5) * 0.9);
        gl_FragColor = vec4(mix(uCloudS, uCloudL, lit), a);
        #include <colorspace_fragment>
      }`,
  }), smoke = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), puff, pipes.length * N), mt = new THREE.Matrix4();
  pipes.forEach((p, i) => { for (let j = 0; j < N; j++) smoke.setMatrixAt(i * N + j, mt.makeScale(j / N + i * 0.31, R(), 1).setPosition(p)); }); smoke.frustumCulled = false; scene.add(smoke);

  const ship = boat(); scene.add(ship);
  const spot = new THREE.Vector3(); let petal = 0;

  return (dt, t, hero, fx) => {
    const day = U.uNight.value < 0.5;
    for (const g of gulls) {
      g.root.visible = day; if (!day) continue;
      const a = g.p + t * g.v, flap = Math.sin(t * 0.5 + g.p * 3) > 0 ? Math.sin(t * 8 + g.p) * 0.5 : 0.14 + Math.sin(t * 2) * 0.05;
      g.root.position.set(g.cx + Math.cos(a) * g.r, g.y + Math.sin(t * 0.6 + g.p) * 1.4, g.cz + Math.sin(a) * g.r); g.root.rotation.set(0, -a + (g.v < 0 ? PI : 0), g.v < 0 ? -0.35 : 0.35);
      g.wings[0].rotation.z = -flap; g.wings[1].rotation.z = flap;
    }
    for (const f of flies) {
      const far = f.at.distanceTo(hero); f.root.visible = day && far < 26;
      if (far > 24) { const a = Math.random() * 6.28, d = 8 + Math.random() * 14; f.at.set(hero.x + Math.cos(a) * d, 0, hero.z + Math.sin(a) * d); const h = ground(f.at.x, f.at.z); f.at.y = h > 1 ? h + 1 : 999; continue; }
      f.to -= dt; if (f.to < 0) { f.to = 0.4 + Math.random(); f.aim = f.yaw + (Math.random() - 0.5) * 3; }
      f.yaw = dampAngle(f.yaw, f.aim, 3, dt); f.at.x += Math.sin(f.yaw) * dt * 1.1; f.at.z += Math.cos(f.yaw) * dt * 1.1; f.at.y = damp(f.at.y, ground(f.at.x, f.at.z) + 0.9 + Math.sin(t * 1.3 + f.p) * 0.4, 2, dt);
      f.root.position.copy(f.at); f.root.position.y += Math.sin(t * 9 + f.p) * 0.05; f.root.rotation.y = f.yaw; const k = 0.25 + Math.abs(Math.sin(t * 13 + f.p)) * 1.1; f.l.rotation.z = k; f.r.rotation.z = -k;
    }
    petal -= dt; if (petal < 0) { petal = 0.09; const b = blossoms[Math.random() * blossoms.length | 0]; if (b && Math.hypot(b[0] - hero.x, b[2] - hero.z) < 24) fx.emit(spot.set(b[0] + (Math.random() - 0.5) * 2.6, b[1] + 3 * b[4], b[2] + (Math.random() - 0.5) * 2.6), { n: 1, color: [0xffc9d4, 0xffe4ea, 0xf9a9be], speed: 0.9, up: 0, gravity: 0.32, size: 0.08, life: 4 }); }
    const a = t * 0.012 + 0.6; ship.position.set(Math.cos(a) * 128, Math.sin(t * 0.9) * 0.18 - 0.15, Math.sin(a) * 128); ship.rotation.set(Math.sin(t * 0.8) * 0.04, -a, Math.sin(t * 1.1) * 0.06 + 0.08); ship.scale.setScalar(1.6);
  };
}
