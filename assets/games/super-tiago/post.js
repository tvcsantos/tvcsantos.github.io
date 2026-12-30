// Everything between the 3D scene and the screen: glow on bright things, a
// background that falls gently out of focus, and a touch of grading.

import {
  Color, DepthTexture, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry,
  Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
} from './lib/three.min.js';

const LEVELS = 5;

const vertexShader = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const pass = (uniforms, fragmentShader, extra) => new ShaderMaterial({
  uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...extra,
});

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.quad = new Mesh(new PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new Scene();
    this.scene.add(this.quad);
    this.flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const rt = (opts) => new WebGLRenderTarget(4, 4, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false, ...opts });
    this.main = rt({ samples: 4, depthBuffer: true });
    this.main.depthTexture = new DepthTexture(4, 4);
    this.far = [rt(), rt(), rt()];
    this.glow = Array.from({ length: LEVELS }, () => rt());
    this.rise = Array.from({ length: LEVELS - 1 }, () => rt());

    // Background only, premultiplied by how far back it is, so that the hero
    // and the blocks never smear into the blur behind them.
    this.split = pass({
      map: { value: null }, depth: { value: this.main.depthTexture }, near: { value: 1 }, end: { value: 260 },
      from: { value: 30 }, step1: { value: new Vector2() },
    }, `
      varying vec2 v;
      uniform sampler2D map, depth;
      uniform float near, end, from;
      uniform vec2 step1;
      float dist(vec2 p){ float d = texture2D(depth, p).x; return near * end / (end - d * (end - near)); }
      void main(){
        vec4 sum = vec4(0.);
        for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) {
          vec2 p = v + vec2(x, y) * step1;
          float w = smoothstep(from, from + 3., dist(p));
          sum += vec4(min(texture2D(map, p).rgb, vec3(4.)) * w, w);
        }
        gl_FragColor = sum / 4.;
      }`);

    // Nine-tap tent, used to shrink and to blur.
    this.soft = pass({ map: { value: null }, step1: { value: new Vector2() } }, `
      varying vec2 v;
      uniform sampler2D map;
      uniform vec2 step1;
      void main(){
        vec4 c = texture2D(map, v) * 4.;
        c += (texture2D(map, v + vec2(step1.x, 0.)) + texture2D(map, v - vec2(step1.x, 0.))
            + texture2D(map, v + vec2(0., step1.y)) + texture2D(map, v - vec2(0., step1.y))) * 2.;
        c += texture2D(map, v + step1) + texture2D(map, v - step1)
           + texture2D(map, v + vec2(step1.x, -step1.y)) + texture2D(map, v + vec2(-step1.x, step1.y));
        gl_FragColor = c / 16.;
      }`);

    this.bright = pass({ map: { value: null }, step1: { value: new Vector2() }, floor1: { value: 0.9 } }, `
      varying vec2 v;
      uniform sampler2D map;
      uniform vec2 step1;
      uniform float floor1;
      vec3 pick(vec2 p){
        vec3 c = min(texture2D(map, p).rgb, vec3(6.));
        float l = max(c.r, max(c.g, c.b));
        return c * smoothstep(floor1, floor1 + .5, l) / (1. + l * .25);
      }
      void main(){
        gl_FragColor = vec4((pick(v + step1) + pick(v - step1) + pick(v + vec2(step1.x, -step1.y)) + pick(v + vec2(-step1.x, step1.y))) / 4., 1.);
      }`);

    this.add = pass({ a: { value: null }, b: { value: null }, step1: { value: new Vector2() } }, `
      varying vec2 v;
      uniform sampler2D a, b;
      uniform vec2 step1;
      void main(){
        vec3 c = texture2D(b, v).rgb * 2.;
        c += texture2D(b, v + step1).rgb + texture2D(b, v - step1).rgb
           + texture2D(b, v + vec2(step1.x, -step1.y)).rgb + texture2D(b, v + vec2(-step1.x, step1.y)).rgb;
        gl_FragColor = vec4(texture2D(a, v).rgb + c / 6., 1.);
      }`);

    this.final = pass({
      map: { value: null }, depth: { value: this.main.depthTexture }, near: { value: 1 }, end: { value: 260 },
      from: { value: 30 }, blur1: { value: null }, blur2: { value: null }, glow: { value: null },
      amount: { value: 0.5 }, tint: { value: new Color('#ffffff') }, edge: { value: 0.2 }, aspect: { value: 1 },
    }, `
      varying vec2 v;
      uniform sampler2D map, depth, blur1, blur2, glow;
      uniform float near, end, from, amount, edge, aspect;
      uniform vec3 tint;
      void main(){
        vec3 c = texture2D(map, v).rgb;
        float d = texture2D(depth, v).x;
        float z = near * end / (end - d * (end - near));
        float f = smoothstep(from + 3., from + 34., z);
        vec4 b1 = texture2D(blur1, v);
        vec4 b2 = texture2D(blur2, v);
        if (f > 0.) {
          vec3 near1 = b1.a > .02 ? b1.rgb / b1.a : c;
          vec3 far1 = b2.a > .02 ? b2.rgb / b2.a : near1;
          c = mix(c, near1, smoothstep(0., .35, f));
          c = mix(c, far1, smoothstep(.3, 1., f));
        }
        c += texture2D(glow, v).rgb * amount;
        // Grading: a little more colour, and corners that sit back.
        float l = dot(c, vec3(.2126, .7152, .0722));
        c = max(vec3(0.), mix(vec3(l), c, 1.1)) * tint;
        vec2 q = (v - .5) * vec2(mix(1., aspect, .35), 1.);
        c *= 1. - edge * smoothstep(.32, .95, length(q));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, { toneMapped: true });
  }

  resize(w, h) {
    this.main.setSize(w, h);
    let [a, b] = [w, h];
    const half = () => { a = Math.max(2, Math.round(a / 2)); b = Math.max(2, Math.round(b / 2)); };
    half();
    this.far[0].setSize(a, b);
    this.far[1].setSize(Math.ceil(a / 2), Math.ceil(b / 2));
    this.far[2].setSize(Math.ceil(a / 2), Math.ceil(b / 2));
    for (let i = 0; i < LEVELS; i++) {
      this.glow[i].setSize(a, b);
      this.rise[i]?.setSize(a, b);
      half();
    }
    this.final.uniforms.aspect.value = w / h;
  }

  draw(material, target, inputs, texel) {
    const u = material.uniforms;
    for (const k in inputs) u[k].value = inputs[k];
    if (texel) u.step1.value.set(texel[1] / texel[0].width, texel[1] / texel[0].height);
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.flat);
  }

  // focus: distance from the camera to where the blur starts
  render(scene, camera, focus, look) {
    const { renderer: r, main, far, glow, rise } = this;
    r.setRenderTarget(main);
    r.render(scene, camera);
    const auto = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;

    this.draw(this.split, far[0], { map: main.texture, near: camera.near, end: camera.far, from: focus }, [main, 1]);
    this.draw(this.soft, far[1], { map: far[0].texture }, [far[0], 1.5]);
    this.draw(this.soft, far[2], { map: far[1].texture }, [far[1], 1.6]);

    this.draw(this.bright, glow[0], { map: main.texture, floor1: look.floor }, [main, 1]);
    for (let i = 1; i < LEVELS; i++) this.draw(this.soft, glow[i], { map: glow[i - 1].texture }, [glow[i - 1], 1.4]);
    let up = glow[LEVELS - 1];
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.draw(this.add, rise[i], { a: glow[i].texture, b: up.texture }, [up, 1]);
      up = rise[i];
    }

    this.draw(this.final, null, {
      map: main.texture, near: camera.near, end: camera.far, from: focus,
      blur1: far[0].texture, blur2: far[2].texture, glow: up.texture, amount: look.glow, edge: look.edge,
    });
    r.shadowMap.autoUpdate = auto;
  }
}
