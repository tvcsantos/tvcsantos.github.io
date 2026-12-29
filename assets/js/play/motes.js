// Drifting pollen by day, fireflies at dusk, in a box that follows the camera.
import * as T from '../../lib/three.min.js';
import { U, rng } from './materials.js';

export function createMotes(count = 90) {
  const rand = rng(42), pos = [];
  for (let i = 0; i < count * 3; i++) pos.push(rand());
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const uniforms = { uTime: U.time, uNight: U.night, uCentre: { value: new T.Vector3() }, uSize: { value: 1 } };
  const points = new T.Points(geo, new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `
      uniform float uTime, uNight, uSize; uniform vec3 uCentre; varying float vA;
      void main() {
        vec3 size = vec3(26.0, 4.5, 24.0);
        vec3 p = position * size + vec3(uTime * 0.35, sin(uTime * 0.6 + position.x * 40.0) * 0.35, uTime * 0.12);
        vec3 lo = uCentre - size * vec3(0.5, 0.0, 0.5);
        p = lo + mod(p - lo, size);
        p.y = 0.35 + fract(position.y) * 3.4 + sin(uTime * 0.7 + position.z * 30.0) * 0.3;
        float blink = 0.5 + 0.5 * sin(uTime * (1.2 + position.x * 2.0) + position.z * 60.0);
        vA = mix(0.28, blink * 0.95, smoothstep(0.5, 0.9, uNight));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (1.0 + uNight * 1.2) * (0.6 + position.x) / -mv.z;
      }`,
    fragmentShader: `
      uniform float uNight; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        vec3 c = mix(vec3(1.0, 0.97, 0.85), vec3(1.5, 1.35, 0.45), uNight);
        gl_FragColor = vec4(c, smoothstep(0.5, 0.0, d) * vA);
      }`,
  }));
  points.frustumCulled = false;
  return {
    points,
    update(focus, night, calm) {
      points.visible = !calm;
      uniforms.uCentre.value.copy(focus);
      uniforms.uSize.value = innerHeight * Math.min(2, window.devicePixelRatio || 1) * 0.11;
    },
  };
}
