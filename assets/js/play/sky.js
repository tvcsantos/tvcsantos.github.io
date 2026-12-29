// Sky dome: gradient, sun glow, drifting clouds and two rows of far hills.
// Seen behind the title and mirrored in the river.
import * as T from '../../lib/three.min.js';
import { U, NOISE, glsl } from './materials.js';

export function createSky() {
  const uniforms = { uTime: U.time, uNight: U.night, uSun: U.sun, uSunColor: U.sunColor, uHaze: { value: new T.Color() }, uTop: { value: new T.Color() } };
  const mesh = new T.Mesh(new T.SphereGeometry(100, 32, 20), new T.ShaderMaterial({
    uniforms, side: T.DoubleSide, depthWrite: false,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec3 vDir; uniform float uTime, uNight; uniform vec3 uSun, uSunColor, uHaze, uTop; ${NOISE}
      void main() {
        vec3 d = normalize(vDir);
        float up = max(d.y, 0.0), turn = atan(d.x, -d.z);
        vec3 c = mix(uHaze * 1.1, uTop * 1.25, smoothstep(0.01, 0.2, up));
        vec2 p = d.xz / (up + 0.16) * 1.1 + uTime * vec2(0.012, 0.004);
        float cloud = fbm(p * 1.3) + 0.28 * fbm(p * 4.0) - 0.14;
        float body = smoothstep(0.5, 0.74, cloud), lit = smoothstep(0.85, 0.5, fbm(p * 1.3 + uSun.xz * 0.12));
        c = mix(c, mix(uTop * 0.75 + uHaze * 0.25, mix(vec3(1.0), uSunColor, 0.45) * mix(1.5, 0.95, uNight), 0.35 + 0.65 * lit), body * smoothstep(0.02, 0.16, up) * 0.9);
        c += uSunColor * pow(max(0.0, dot(d, uSun)), 24.0) * 0.3;
        float far = 0.05 + 0.035 * noise(vec2(turn * 5.0, 1.0)) + 0.014 * noise(vec2(turn * 17.0, 4.0));
        float near = 0.022 + 0.03 * noise(vec2(turn * 8.0, 9.0)) + 0.01 * noise(vec2(turn * 34.0, 2.0));
        vec3 green = mix(${glsl('#4fa38f')}, ${glsl('#55588a')}, uNight);
        c = mix(c, mix(mix(green, uTop, 0.4), uHaze, 0.45), smoothstep(0.003, -0.003, d.y - far));
        c = mix(c, mix(green, uHaze, 0.25), smoothstep(0.003, -0.003, d.y - near));
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return { mesh, haze: uniforms.uHaze.value, top: uniforms.uTop.value };
}
