// Draws the simulation: builds a world, follows the hero, and turns simulation
// events into movement, particles and sound.

import {
  BackSide, Color, DirectionalLight, Fog, Group, HemisphereLight, InstancedMesh, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera,
  PlaneGeometry, PMREMGenerator, PointLight, RoomEnvironment, Scene, ShaderMaterial,
  SphereGeometry, Sprite, SpriteMaterial, Vector3, VSMShadowMap, WebGLRenderer,
  WebGLRenderTarget,
} from './lib/three.min.js';
import * as tex from './textures.js';
import {
  ball, box, bubble, bug, cartridge, checkpoint, chunk, coinGeo, coinMat, cone, cyl, hero, mat, medal, mesh,
  monolith, phone, pipe, place, plane, powerUp, rbox, ring, scatter, sign, van,
} from './models.js';
import { THEMES, dress } from './themes.js';
import { buildExhibits } from './exhibits.js';
import { tick, water, worldUV } from './nature.js';
import { Post } from './post.js';

const DEPTH = 4;
const MID = -0.6; // the strip runs from z = -2.6 to z = 1.4
const FOV = 27;
const VAN = ['#f0594a', '#ffc83d', '#2ec4b6', '#7a8cff'];
const BOX = ['#e2574c', '#2f8fd8', '#f2a93b', '#35a87c'];

const random = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

export class View {
  constructor(canvas, audio, { calm, small }) {
    this.audio = audio;
    this.calm = calm;
    this.small = small;
    const r = this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.toneMapping = NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    if (!shadowsWork(r)) r.shadowMap.type = VSMShadowMap;
    this.ratio = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);

    const scene = this.scene = new Scene();
    const surroundings = () => { scene.environment = new PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; };
    surroundings();
    // Phones may drop the graphics of a page in the background. three.js puts
    // back everything except what was rendered once, like this.
    canvas.addEventListener('webglcontextrestored', surroundings);
    scene.environmentIntensity = 0.32;
    scene.fog = new Fog('#fff', 40, 140);

    this.post = new Post(r);
    this.camera = new PerspectiveCamera(FOV, 1, 4, 260);
    this.focus = new Vector3(4, 3.4, 0);
    this.ahead = 0;
    this.floorY = 0;
    this.shake = 0;
    this.title = true;
    this.zoom = 1; // 1 is the close-up behind the title, 0 is play

    this.sun = new DirectionalLight('#fff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 18, bottom: -14, near: 1, far: 70 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    if (r.shadowMap.type === VSMShadowMap) Object.assign(this.sun.shadow, { radius: 2.5, blurSamples: 8 });
    this.fill = new HemisphereLight('#fff', '#888', 1.5);
    this.lantern = new PointLight('#ffd9a0', 0, 16, 1.6);
    scene.add(this.sun, this.sun.target, this.fill, this.lantern);

    this.sky = new Mesh(new SphereGeometry(200, 32, 20), new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        top: { value: new Color() }, mid: { value: new Color() }, low: { value: new Color() },
        glare: { value: new Color() }, sun: { value: new Vector3(-0.42, 0.26, -0.87).normalize() },
        disc: { value: 1 }, stars: { value: 0 }, time: { value: 0 },
      },
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `
        varying vec3 d;
        uniform vec3 top, mid, low, glare, sun;
        uniform float disc, stars, time;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main(){
          vec3 n = normalize(d);
          float h = n.y;
          vec3 c = mix(low, mid, smoothstep(-.1, .1, h));
          c = mix(c, top, smoothstep(.06, .4, h));
          float a = max(0., dot(n, sun));
          c = mix(c, glare, disc * (smoothstep(.9975, .9982, a) + .45 * pow(a, 60.) + .2 * pow(a, 9.)));
          vec2 g = vec2(atan(n.x, -n.z), h) * 90.;
          float s = hash(floor(g));
          float dotp = smoothstep(.22, .0, length(fract(g) - .5));
          c += stars * step(.965, s) * dotp * smoothstep(.02, .22, h) * (.6 + .4 * sin(time * 2. + s * 900.));
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1;
    scene.add(this.sky);

    this.hero = hero();
    scene.add(this.hero.root);
    this.dustTimer = 0;
    // A soft spot straight below, which shows where a jump will land.
    this.spot = mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: tex.glow(), color: '#0b0a24', transparent: true, depthWrite: false, opacity: 0.4 }), 0, 0, 0, scene, false);
    this.spot.rotation.x = -Math.PI / 2;

    // Particles share one instanced mesh.
    this.bits = [];
    this.bitMesh = new InstancedMesh(chunk(), new MeshStandardMaterial({ roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.06 }), 260);
    this.bitMesh.frustumCulled = false;
    this.bitMesh.castShadow = false;
    for (let i = 0; i < 260; i++) this.bitMesh.setColorAt(i, new Color('#fff'));
    this.bitMesh.count = 0;
    scene.add(this.bitMesh);

    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.post.resize(Math.round(w * this.ratio), Math.round(h * this.ratio));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Show about 13.5 tiles of height, or enough width to see what is coming.
    const tall = Math.max(13.5, Math.min(24, 12.5 / this.camera.aspect));
    this.tall = tall;
    this.distance = tall / 2 / Math.tan((FOV / 2) * (Math.PI / 180));
    this.halfWidth = (tall * this.camera.aspect) / 2;
  }

  /* ---------- Building a world ---------- */

  load(sim) {
    if (this.world) this.unload();
    const { level } = sim;
    const theme = this.theme = THEMES[level.theme];
    const w = this.world = new Group();
    this.scene.add(w);
    const rnd = random(level.number * 7919 + 17);

    const u = this.sky.material.uniforms;
    u.top.value.set(theme.sky[0]);
    u.mid.value.set(theme.sky[1]);
    u.low.value.set(theme.sky[2]);
    u.glare.value.set(theme.glare || '#fff');
    u.disc.value = theme.glare ? 1 : 0;
    u.stars.value = theme.stars || 0;
    this.scene.fog.color.set(theme.fog);
    [this.scene.fog.near, this.scene.fog.far] = theme.fogRange;
    this.sun.color.set(theme.sun[0]);
    this.sun.intensity = theme.sun[1];
    this.fill.color.set(theme.fill[0]);
    this.fill.groundColor.set(theme.fill[1]);
    this.fill.intensity = theme.fill[2];
    this.lantern.intensity = theme.lantern || 0;

    this.buildGround(level, theme, w, rnd);
    this.live = dress(w, level, rnd);
    this.exhibits = buildExhibits(level, w, this.audio);
    this.buildBlocks(sim, theme, w);
    this.buildSolids(sim, theme, w);
    this.buildThings(sim, theme, w);

    this.water = null;
    if (theme.floor) {
      this.water = water(level.width, theme, this.scene);
      // Tall screens see below the surface, through the gaps.
      w.add(this.water.surface);
      mesh(plane(level.width + 240, 20), mat(theme.floor[0], { roughness: 0.6 }), level.width / 2, theme.floor[1] - 10, 1.3, w, false);
    }

    this.items = new Map();
    this.pops = [];
    // Coming back from the secret room, names stay where they were.
    for (const t of sim.tiles.values()) if (t.kind === 'used' && t.label) this.popLabel(t.label, { x: t.x + 0.5, y: t.y + 0.5 });
    this.bits.length = 0;
    this.snap(sim);
  }

  unload() {
    this.scene.remove(this.world);
    // Some of these are shared with the next world; three.js uploads them again
    // when they are next drawn, so freeing everything is safe.
    this.world.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      if (o.material) {
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
  }

  buildGround(level, theme, group, rnd) {
    const [style, a, b, line] = theme.body;
    const map = tex.body(style, a, b, line);
    const side = new MeshStandardMaterial({ map, roughness: 0.85 });
    const cap = theme.turf ? new MeshStandardMaterial({ color: theme.cap, map: tex.turf(theme.turf), roughness: 0.8 }) : mat(theme.cap, { roughness: 0.75 });
    const floating = level.theme === 'sky';
    const drips = [];
    const puffs = [];
    let x = 0;
    while (x < level.width) {
      const h = level.heights[x];
      let n = 1;
      while (x + n < level.width && level.heights[x + n] === h) n++;
      if (h != null) {
        const deep = floating ? 0.7 : 14;
        const start = x === 0 ? -24 : x;
        const end = x + n >= level.width ? x + n + 24 : x + n;
        const w = end - start;
        const cx = (start + end) / 2;
        mesh(worldBox(w - 0.08, deep, DEPTH - 0.1, start, h), side, cx, h - 0.2 - deep / 2, MID, group);
        if (level.theme === 'road') {
          mesh(rbox(w, 0.3, DEPTH, 0.06), mat('#c3c9db', { roughness: 0.6 }), cx, h - 0.15, MID, group);
          const top = mesh(new PlaneGeometry(w - 0.1, DEPTH - 0.7), new MeshStandardMaterial({ map: tex.asphalt(), roughness: 0.75 }), cx, h + 0.012, MID, group);
          stretch(top.geometry, start, w, 8);
          top.rotation.x = -Math.PI / 2;
        } else {
          mesh(worldUV(rbox(w + 0.12, 0.5, DEPTH + 0.16, 0.2), cx, h), cap, cx, h - 0.25, MID, group);
        }
        if (floating) {
          for (let i = start; i < end + 0.4; i += 0.85) {
            const r = 0.55 + rnd() * 0.4;
            puffs.push({ p: [i, h - 0.62 - rnd() * 0.25, 1.1 + rnd() * 0.25], s: [r, r * 0.75, r * 0.7] });
            puffs.push({ p: [i, h - 1.7 - rnd() * 0.6, -0.4 + rnd()], s: [r * 1.5, r, r * 1.6], c: '#e6dcff' });
          }
        } else if (theme.drip && level.theme !== 'road') {
          for (let i = start + 0.25; i < end; i += 0.5) {
            drips.push({ p: [i, h - 0.42, 1.36], s: [0.27, 0.2 + rnd() * 0.24, 0.13] });
          }
        }
      }
      x += n;
    }
    scatter(ball(1, 14), mat(theme.drip, { roughness: 0.75 }), drips, group);
    scatter(ball(1, 16), mat('#ffffff', { roughness: 0.95 }), puffs, group);
  }

  buildBlocks(sim, theme, group) {
    const tiles = [...sim.tiles.values()];
    const lit = (glyph, face, edge) => {
      const map = tex.block(glyph, face, edge);
      return new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', roughness: 0.4 });
    };
    const gold = lit('?', '#ffb21c', '#d9780c');
    const code = lit('{  }', '#ffb21c', '#d9780c');
    this.pulse = [gold, code];
    const kinds = {
      coin: gold,
      power: gold,
      skill: code,
      brick: new MeshStandardMaterial({ map: tex.brick(...theme.brick), roughness: 0.7 }),
      hard: new MeshStandardMaterial({ map: tex.block(' ', '#c9cfde', '#98a1ba'), roughness: 0.6 }),
      used: new MeshStandardMaterial({ map: tex.block(' ', '#a37b5e', '#7d5942'), roughness: 0.75 }),
    };
    const shape = rbox(0.98, 0.98, 0.98, 0.1);
    this.blocks = [];
    this.pools = {};
    const lists = { coin: [], power: [], skill: [], brick: [], hard: [], used: [] };
    for (const t of tiles) {
      if (t.kind === 'switch') {
        const m = mesh(rbox(1.25, 1.02, 1.02, 0.12), new MeshStandardMaterial({ map: tex.block(t.label, theme.accent, '#1d3f8f', '#fff', 'rgba(0,0,40,.4)'), roughness: 0.35 }), t.x + 0.5, t.y + 0.5, 0, group);
        this.blocks.push({ t, m });
        continue;
      }
      const slot = { t, kind: t.kind, i: lists[t.kind].push(t) - 1, last: null };
      if (['coin', 'power', 'skill'].includes(t.kind)) slot.u = lists.used.push(t) - 1;
      this.blocks.push(slot);
    }
    for (const [kind, list] of Object.entries(lists)) {
      this.pools[kind] = scatter(shape, kinds[kind], list.map((t) => ({ p: [t.x + 0.5, t.y + 0.5, 0], s: kind === 'used' ? 0 : 1 })), group);
    }
  }

  buildSolids(sim, theme, group) {
    this.movers = [];
    for (const s of sim.solids) {
      let root;
      const extra = {};
      const cx = s.w / 2;
      if (s.kind === 'pipe') {
        root = pipe(s.w, s.h, theme.pipe);
        if (s.warp === 'in') {
          extra.hint = mesh(cone(0.3, 0.5, 4), mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.4 }), 0, 0, 0, root);
          extra.hint.rotation.x = Math.PI;
        }
      } else if (s.kind === 'exit') {
        root = pipe(s.h, s.w, theme.pipe, true);
        root.position.set(s.x, 0, 0);
        group.add(root);
        const arrow = mesh(cone(0.38, 0.6, 3), mat('#ffffff', { emissive: '#fff', emissiveIntensity: 0.4 }), s.x + 1.2, s.h + 1.1, 0, group);
        arrow.rotation.z = -Math.PI / 2;
        this.arrow = arrow;
        continue;
      } else if (s.kind === 'bubble') {
        const b = bubble(s.w, s.tint);
        root = b.root;
        extra.dots = b.dots;
      } else if (s.kind === 'phone') {
        const p = phone();
        root = p.root;
        extra.handset = p.handset;
      } else if (s.kind === 'node') {
        root = new Group();
        mesh(rbox(s.w, s.h, 1.7, 0.1), mat('#ffd25e', { roughness: 0.35 }), 0, s.h / 2, 0, root);
        mesh(rbox(0.09, s.h * 0.9, 0.06, 0.02), '#8a5a10', 0.5, s.h / 2, 0.85, root, false);
        mesh(ball(0.15, 14), '#8a5a10', 0.95, s.h / 2, 0.82, root, false);
        const text = mesh(plane(1.3, 0.62), new MeshStandardMaterial({ map: tex.label('data', '#8a5a10', '#ffd25e', 256, 122, 90) }), -0.42, s.h / 2, 0.856, root, false);
        text.receiveShadow = true;
        if (s.next) {
          const dx = s.next.x - (s.x + s.w);
          const dy = s.next.y - s.y;
          const len = Math.hypot(dx, dy);
          const link = new Group();
          link.position.set(cx, s.h / 2, 0);
          link.rotation.z = Math.atan2(dy, dx);
          mesh(cyl(0.06, 0.06, len - 0.25, 8), '#ffffff', (len - 0.25) / 2, 0, 0, link).rotation.z = Math.PI / 2;
          mesh(cone(0.17, 0.32, 12), '#ffffff', len - 0.18, 0, 0, link).rotation.z = -Math.PI / 2;
          root.add(link);
        }
      } else if (s.kind === 'lift') {
        root = new Group();
        mesh(rbox(s.w, s.h, 2, 0.12), mat('#2ec4c4', { roughness: 0.3, emissive: '#1fd0d0', emissiveIntensity: 0.25 }), 0, s.h / 2, 0, root);
        mesh(plane(0.9, 0.42), new MeshStandardMaterial({ map: tex.label(s.end > 0 ? '*p' : '*q', '#fff', '#2ec4c4', 256, 120, 100) }), 0, s.h / 2, 1.01, root, false);
        const rope = mat('#f0e6ff');
        for (const x of [-s.w / 2 + 0.15, s.w / 2 - 0.15]) mesh(cyl(0.035, 0.035, 14, 6), rope, x, 7, -0.7, root, false);
      } else if (s.kind === 'desk') {
        root = new Group();
        const wood = mat('#c98a52', { roughness: 0.6 });
        mesh(rbox(s.w, 0.16, 1.5, 0.05), wood, 0, s.h - 0.08, 0, root);
        for (const x of [-s.w / 2 + 0.12, s.w / 2 - 0.12]) mesh(rbox(0.14, s.h - 0.1, 1.3, 0.04), wood, x, (s.h - 0.1) / 2, 0, root);
        mesh(rbox(s.w - 0.3, 0.6, 0.08, 0.03), '#a86d3c', 0, s.h - 0.5, -0.5, root);
        mesh(rbox(0.5, 0.1, 0.36, 0.03), '#f0594a', -0.4, s.h - 0.26, 0.4, root);
      } else if (s.kind === 'hoist') {
        root = van(VAN[s.tint], s.w, s.h);
        const steel = mat('#dfe4ee', { metalness: 0.6, roughness: 0.25 });
        mesh(rbox(s.w * 0.86, 0.16, 1.1, 0.05), mat('#ffc83d'), 0, -0.3, 0, root);
        mesh(cyl(0.17, 0.17, 12, 16), steel, 0, -6.4, 0, root);
      } else if (s.kind === 'carrier') {
        root = van(VAN[s.tint], s.w, s.h);
        const paint = mat('#ffc83d');
        for (const x of [-1.3, 1.3]) mesh(rbox(0.14, 9, 0.14, 0.04), paint, x, 4.4, -0.95, root);
        mesh(rbox(3.2, 0.18, 1.7, 0.06), paint, 0, -0.28, -0.1, root);
        mesh(rbox(3.4, 0.36, 0.5, 0.08), '#59607c', 0, 8.9, -0.95, root);
        mesh(rbox(s.move.range + 6, 0.24, 0.3, 0.05), mat('#dfe4ee', { metalness: 0.5, roughness: 0.3 }), s.x0 + cx + s.move.range / 2, s.y0 + 9.2, -0.95, group);
      } else if (s.kind === 'container') {
        root = new Group();
        const m = new MeshStandardMaterial({ map: tex.corrugated(BOX[s.tint]), roughness: 0.6 });
        mesh(box(s.w - 0.06, s.h - 0.06, 2), m, 0, s.h / 2, -0.1, root);
        for (const y of [0.07, s.h - 0.07]) mesh(rbox(s.w, 0.14, 2.06, 0.04), BOX[s.tint], 0, y, -0.1, root);
      } else continue; // drawn by an exhibit
      root.position.set(s.x + cx, s.y, 0);
      group.add(root);
      this.movers.push({ s, root, cx, ...extra });
    }
  }

  buildThings(sim, theme, group) {
    const plain = sim.coins.filter((c) => !c.cartridge && c.medal == null);
    this.coins = plain;
    this.coinMesh = scatter(coinGeo(), coinMat(), plain.map((c) => ({ p: [c.x, c.y, 0] })), group);
    const colors = ['#f0594a', '#ffc83d', '#2ec4b6', '#7a8cff', '#ff8fd0', '#7ed957'];
    this.carts = sim.coins.filter((c) => c.cartridge).map((c) => {
      const m = cartridge(colors[c.slot % colors.length]);
      m.position.set(c.x, c.y, 0);
      group.add(m);
      return { c, m };
    });

    this.medals = sim.coins.filter((c) => c.medal != null).map((c) => {
      const m = medal();
      group.add(m);
      return { c, m };
    });
    this.posts = sim.posts.map((c) => {
      const m = checkpoint();
      m.root.position.set(c.x, c.y, -0.9);
      group.add(m.root);
      return { c, m, t: c.up ? 1 : 0 };
    });

    this.enemies = sim.enemies.map((e) => {
      const m = e.kind === 'crusher' ? monolith() : bug(e.pair ? 'alias' : e.kind, theme.bug);
      group.add(m.root);
      // One light per hit the boss can still take.
      const pips = e.kind !== 'boss' ? null : [0, 1, 2].map(() => mesh(ball(0.17, 16), mat('#ff5a4a', { emissive: '#ff3b2a', emissiveIntensity: 0.7, roughness: 0.3 }), 0, 0, 0, group, false));
      return { e, m, pips, gone: e.alive ? 0 : 9 };
    });
    // A dashed line between two bugs that are really one.
    this.links = [];
    const seen = {};
    for (const e of sim.enemies) {
      if (!e.pair) continue;
      if (seen[e.pair]) {
        const dots = Array.from({ length: 9 }, () => mesh(ball(0.05, 8), mat('#8dfcff', { emissive: '#58e6ff', emissiveIntensity: 1 }), 0, 0, 0, group, false));
        this.links.push({ a: seen[e.pair], b: e, dots });
      } else seen[e.pair] = e;
    }

    this.signs = [];
    for (const s of sim.signs) {
      const g = sign(s.board.title, s.board.line, theme.trim, theme.lantern ? '#b9b2c9' : '#ffffff');
      g.position.set(s.x, s.y, -1.75);
      group.add(g);
      this.signs.push(g);
    }

    this.flag = null;
    if (sim.level.flag) {
      const x = sim.level.flag;
      mesh(cyl(0.08, 0.1, 9.4, 14), mat('#e9edf5', { metalness: 0.5, roughness: 0.25 }), x, 4.7, 0, group);
      mesh(ball(0.26), mat('#ffc83d', { metalness: 0.4, roughness: 0.25 }), x, 9.5, 0, group);
      mesh(rbox(1, 0.5, 1, 0.08), mat('#c9cfde'), x, 0.25, 0, group);
      const cloth = new PlaneGeometry(2.3, 1.4, 14, 1);
      cloth.translate(1.15, 0, 0);
      const map = tex.label(sim.level.initials, '#fff', '#f0594a', 384, 234, 170);
      const m = new MeshStandardMaterial({ map, roughness: 0.7, side: 2 });
      this.flag = mesh(cloth, m, x + 0.06, 8.4, 0, group);
      this.flagY = 8.4;
    }
  }

  // Jump the camera straight to the hero, for level starts and respawns.
  snap(sim) {
    const p = sim.hero;
    this.floorY = p.y;
    this.ahead = 2.2;
    this.focus.set(p.x, 0, 0);
    this.follow(sim, 0, true);
  }

  /* ---------- Frame ---------- */

  update(sim, dt, time) {
    for (const e of sim.events) this.react(e, sim);
    sim.events.length = 0;

    this.hero.update(sim.hero, this.title ? 'title' : sim.state, dt, time);
    // Well inside the exit pipe, nothing of him may poke through its side.
    if (sim.state === 'pipe' && sim.hero.y < 1 && sim.hero.x > sim.level.exit + 0.7) this.hero.root.visible = false;
    this.blocksFrame(sim);
    this.solidsFrame(sim, dt, time);
    this.thingsFrame(sim, dt, time);
    this.bitsFrame(dt);
    tick(time);
    const air = { x: this.focus.x, y: this.focus.y, half: this.halfWidth, tall: this.tall };
    for (const f of this.live) f(time, air);
    // The first sign would sit behind the title, so it pops up after it.
    if (this.signs[0]) {
      const s = 1 - this.zoom ** 2;
      this.signs[0].visible = s > 0.05;
      this.signs[0].scale.setScalar(Math.max(0.01, s));
    }
    for (const x of this.exhibits) x.update?.(sim, dt, time);
    this.water?.update(time);

    const p = sim.hero;
    if (sim.state === 'play' && p.grounded && Math.abs(p.vx) > 7.6) {
      this.dustTimer -= dt;
      if (this.dustTimer < 0) {
        this.dustTimer = 0.07;
        this.spray(p.x - p.face * 0.3, p.y + 0.08, 1, ['#ffffff'], { speed: 0.9, up: 1.2, size: 0.11, life: 0.35, g: 0 });
      }
    }
    if (p.star > 0 && Math.random() < dt * 40) {
      this.spray(p.x, p.y + 0.8, 1, ['#ffe14a', '#ff8fd0', '#7de3ff', '#9bff8a'], { speed: 2, up: 1, size: 0.09, life: 0.6, g: -1 });
    }

    this.follow(sim, dt);
    this.draw();
  }

  draw() {
    const { look } = this.theme;
    if (this.plain) this.renderer.render(this.scene, this.camera);
    else this.post.render(this.scene, this.camera, this.away + 3.5, look);
  }

  follow(sim, dt, now = false) {
    const p = sim.hero;
    const k = (rate) => (now ? 1 : 1 - Math.exp(-rate * dt));
    if (sim.state !== 'dead') {
      const want = p.face * 2.2 + p.vx * 0.2;
      this.ahead += (want - this.ahead) * k(1.7);
      if (p.grounded || p.y < this.floorY || p.y > this.floorY + 5) this.floorY += (p.y - this.floorY) * k(4);
    }
    const half = this.halfWidth;
    const { width } = sim;
    // At the end, leave room for the contact panel on the left.
    const lead = sim.state === 'finished' && this.camera.aspect > 0.9 ? -half * 0.45 : Math.min(this.ahead, half * 0.4);
    // On short screens the card is as tall as the view, so stand next to it.
    const x = this.aside ? p.x - half * 0.32 : Math.max(half - 3, Math.min(width - half + 5, p.x + lead));
    if (sim.state !== 'dead' || now) this.focus.x += ((width < half * 2 ? width / 2 : x) - this.focus.x) * k(6);
    // On tall ones it hangs above the hero, so the scene moves down a little.
    const lift = (this.tall > 16 ? this.tall * 0.12 : 3.9) + (this.low ? this.tall * 0.09 : 0);
    // Tall screens have the contact panel at the bottom instead.
    const room = sim.state === 'finished' && this.camera.aspect <= 0.9 ? this.tall * 0.26 : 0;
    this.focus.y += (Math.max(-0.5, this.floorY) * 0.85 + lift - room - this.focus.y) * k(5);

    const goal = this.title ? 1 : 0;
    this.zoom = this.calm || now ? goal : this.zoom + (goal - this.zoom) * k(3);
    const z = this.zoom;
    const wide = this.camera.aspect > 0.9;
    const near = wide ? 0.5 : 0.42;
    const fx = this.focus.x + (p.x + (wide ? half * near * 0.62 : 0) - this.focus.x) * z;
    const fy = this.focus.y + (this.tall * near * (wide ? 0.33 : 0.36) - this.focus.y) * z;
    const away = this.away = this.distance * (1 + (near - 1) * z);

    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.calm ? 0 : this.shake * this.shake * 0.4;
    const c = this.camera;
    c.position.set(fx + (Math.random() - 0.5) * s, fy + 3.1 * (away / this.distance) + (Math.random() - 0.5) * s, away);
    c.lookAt(fx, fy, 0);
    this.sky.position.copy(c.position);
    this.sky.material.uniforms.time.value += dt;
    this.sun.position.set(this.focus.x - 9, 22, 17);
    this.sun.target.position.set(this.focus.x + 1, 1, -2);
    this.lantern.position.set(p.x, p.y + 2.6, 2.6);
  }

  blocksFrame(sim) {
    const touched = new Set();
    for (const b of this.blocks) {
      const { t } = b;
      const y = t.y + 0.5 + Math.sin(t.bump * Math.PI) * 0.42;
      if (b.m) { b.m.position.y = y; continue; }
      const state = t.gone ? 'gone' : t.kind;
      if (b.last === state && !t.bump && !b.moving) continue;
      b.last = state;
      b.moving = t.bump > 0;
      const used = b.u != null && t.kind === 'used';
      place(this.pools[b.kind], b.i, t.x + 0.5, y, 0, t.gone || used ? 0 : 1);
      touched.add(b.kind);
      if (b.u != null) {
        place(this.pools.used, b.u, t.x + 0.5, y, 0, used ? 1 : 0);
        touched.add('used');
      }
    }
    for (const k of touched) this.pools[k].instanceMatrix.needsUpdate = true;
    const glow = 0.1 + Math.max(0, Math.sin(sim.time * 4)) * 0.16;
    for (const m of this.pulse) m.emissiveIntensity = glow;
  }

  solidsFrame(sim, dt, time) {
    for (const m of this.movers) {
      m.root.position.set(m.s.x + m.cx, m.s.y, 0);
      m.dots?.forEach((d, i) => { d.position.y = 0.4 + Math.max(0, Math.sin(time * 5 - i * 0.9)) * 0.12; });
      if (m.hint) m.hint.position.y = m.s.h + 2.3 + Math.sin(time * 4) * 0.16;
      if (m.handset) {
        m.ring = Math.max(0, (m.ring || 0) - dt);
        const idle = time % 3 < 0.5 ? 0.05 : 0;
        m.handset.position.y = 0.66 + Math.max(0, Math.sin(m.ring * 14)) * m.ring * 0.9;
        m.handset.rotation.z = Math.sin(time * 60) * (m.ring ? 0.14 : idle);
      }
    }
    if (this.arrow) this.arrow.position.x = (sim.level.exit || 0) + 1.2 + Math.sin(time * 5) * 0.2;
  }

  thingsFrame(sim, dt, time) {
    if (this.coinMesh) {
      this.coins.forEach((c, i) => place(this.coinMesh, i, c.x, c.y, 0, c.taken ? 0 : 1, time * 3.2 + c.x * 0.25));
      this.coinMesh.instanceMatrix.needsUpdate = true;
    }
    for (const { c, m } of this.carts) {
      m.visible = !c.taken;
      m.position.y = c.y + Math.sin(time * 2.5 + c.x) * 0.1;
      m.rotation.y = Math.sin(time * 1.6 + c.x) * 0.5;
    }
    for (const { c, m } of this.medals) {
      m.visible = !c.taken;
      m.position.set(c.x, c.y + Math.sin(time * 2 + c.x) * 0.1, 0);
      m.rotation.y = time * 1.8;
    }
    for (const q of this.posts) {
      if (!q.c.up && !q.t) continue;
      q.t = Math.min(1, q.t + dt * 2.4);
      const k = 1 - (1 - q.t) ** 3;
      q.m.flag.position.y = 0.75 + k * 1.3;
      q.m.flag.rotation.y = Math.sin(time * 4) * 0.18 + (1 - k) * 6;
      q.m.cloth.material.color.set('#f0594a');
    }
    const p = sim.hero;
    const floor = sim.floorBelow(p.x, p.y);
    const drop = p.y - floor;
    this.spot.visible = floor > -5 && drop < 9 && ['play', 'walk', 'finished', 'slide'].includes(sim.state);
    this.spot.position.set(p.x, floor + 0.03, 0);
    this.spot.scale.setScalar(Math.max(0.5, (p.power ? 1.7 : 1.25) - drop * 0.09));
    this.spot.material.opacity = Math.max(0.16, 0.5 - drop * 0.045);

    for (const v of this.enemies) {
      const near = Math.abs(v.e.x - this.focus.x) < this.halfWidth + 6;
      if (!v.e.alive) v.gone += v.e.kind === 'boss' ? 1 : dt;
      v.m.root.visible = near && v.gone < 0.45;
      if (v.m.root.visible) v.m.update(v.e, dt, time);
      v.pips?.forEach((q, i) => {
        q.visible = v.e.alive && near && v.e.mode !== 'idle' && i < v.e.hp;
        q.position.set(v.e.x + (i - (v.e.hp - 1) / 2) * 0.55, v.e.y + v.e.h + 1.05 + Math.sin(time * 4 + i) * 0.06, 0);
      });
    }
    for (const l of this.links) {
      const on = l.a.alive && l.b.alive;
      l.dots.forEach((d, i) => {
        const t = ((i + (time * 1.5) % 1) / 9);
        d.visible = on;
        d.position.set(l.a.x + (l.b.x - l.a.x) * t, l.a.y + 0.9 + Math.sin(t * Math.PI) * 0.9, 0);
      });
    }

    for (const it of sim.items) {
      if (!this.items.has(it)) {
        const m = powerUp(it.item);
        this.world.add(m);
        this.items.set(it, m);
      }
      const m = this.items.get(it);
      m.position.set(it.x, it.y, 0.1);
      m.rotation.y = Math.sin(time * 3) * 0.6;
      m.scale.setScalar(Math.min(1, it.age * 4));
    }
    for (const [it, m] of this.items) {
      if (!it.done) continue;
      this.world.remove(m);
      this.items.delete(it);
    }

    // Coins and skill names that jump out of blocks
    this.pops = this.pops.filter((q) => {
      q.age += dt;
      q.step(q.age);
      if (q.age < q.life) return true;
      this.world.remove(q.m);
      return false;
    });

    if (this.flag) {
      const down = ['slide', 'walk', 'finished'].includes(sim.state);
      this.flagY += ((down ? 1.7 : 8.4) - this.flagY) * Math.min(1, dt * 3.5);
      this.flag.position.y = this.flagY;
      const pos = this.flag.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) pos.setZ(i, Math.sin(pos.getX(i) * 2.6 - time * 6) * 0.13 * pos.getX(i));
      pos.needsUpdate = true;
      if (sim.state === 'finished' && !this.calm && Math.random() < dt * 5) {
        const colors = ['#f0594a', '#ffc83d', '#2ec4b6', '#7a8cff', '#ff8fd0', '#ffffff'];
        this.spray(sim.level.door - 6 + Math.random() * 12, 6 + Math.random() * 5, 22, [colors[Math.floor(Math.random() * 6)], '#ffffff'], { speed: 5, up: 2, size: 0.12, life: 1.3, g: 4 });
        this.audio.play('pop');
      }
    }
  }

  /* ---------- Events ---------- */

  react(e, sim) {
    const { audio } = this;
    const p = sim.hero;
    const at = e.tile ? { x: e.x, y: e.y } : e;
    switch (e.type) {
      case 'jump':
        audio.play(e.double ? 'double' : 'jump');
        this.hero.bounce(-0.22);
        if (e.double) {
          this.hero.flip();
          this.spray(p.x, p.y, 7, ['#ffffff'], { speed: 2.4, up: 0, size: 0.12, life: 0.35, g: 0 });
        }
        break;
      case 'land':
        this.hero.bounce(Math.min(0.28, e.speed * 0.016));
        if (e.speed > 9) this.spray(p.x, p.y + 0.05, 5, ['#ffffff'], { speed: 2, up: 0.6, size: 0.1, life: 0.32, g: 0 });
        break;
      case 'coin':
        audio.play('coin');
        this.spray(e.x, e.y, 6, ['#ffd84a', '#fff3b8'], { speed: 2.4, up: 1, size: 0.07, life: 0.4, g: 3 });
        break;
      case 'medal':
        audio.play('medal');
        this.spray(e.x, e.y, 20, ['#ffe27a', '#ffffff', '#f0594a'], { speed: 5, up: 1.5, size: 0.11, life: 0.8, g: 4 });
        this.shock(e.x, e.y, '#ffe27a', 2.2, true);
        break;
      case 'checkpoint':
        audio.play('checkpoint');
        this.spray(e.x, e.y + 2, 10, ['#f0594a', '#ffffff'], { speed: 3, up: 2, size: 0.08, life: 0.6, g: 5 });
        break;
      case 'windup': audio.play('windup'); break;
      case 'pound':
        audio.play('slam');
        this.shake = Math.max(this.shake, 0.65);
        this.hero.bounce(0.34);
        this.shock(e.x, e.y + 0.06, '#ffffff', 2.4);
        this.spray(e.x, e.y + 0.1, 12, ['#ffffff'], { speed: 4.6, up: 0.8, size: 0.13, life: 0.4, g: 0 });
        break;
      case 'boss': audio.play('roar'); this.shake = 0.6; break;
      case 'wound':
        audio.play('stomp');
        audio.play('roar');
        this.shake = 0.9;
        this.spray(e.enemy.x, e.enemy.y + e.enemy.h, 18, ['#e23b3b', '#ffc83d', '#ffffff'], { speed: 6, up: 3, size: 0.15, life: 0.7, g: 10 });
        break;
      case 'bossDown':
        audio.play('win');
        this.shake = 1.1;
        for (let i = 0; i < 4; i++) this.spray(e.enemy.x, e.enemy.y + 0.8, 24, [['#e23b3b', '#ffc83d'], ['#ffffff', '#ffe27a'], ['#ffc83d'], ['#ff8fd0', '#7de3ff']][i], { speed: 5 + i * 2, up: 4, size: 0.17, life: 1.3, g: 8 });
        this.shock(e.enemy.x, e.enemy.y + 1, '#ffe27a', 6, true);
        this.popNumber('+20', e.enemy.x, 2.4);
        break;
      case 'cartridge':
        audio.play('skill');
        this.exhibits.forEach((x) => x.cartridge?.(e.slot));
        this.spray(e.x, e.y, 10, ['#ffffff', '#7a8cff', '#2ec4b6'], { speed: 3, up: 1, size: 0.08, life: 0.5, g: 3 });
        break;
      case 'blockCoin':
        audio.play('coin');
        this.popCoin(at);
        break;
      case 'skill':
        audio.play('skill');
        this.popCoin(at);
        this.popLabel(e.label, at);
        this.spray(at.x, at.y + 1, 10, ['#ffd84a', '#ffffff', this.theme.accent], { speed: 3.4, up: 2, size: 0.09, life: 0.6, g: 6 });
        break;
      case 'switch':
        audio.play('switch');
        this.exhibits.forEach((x) => x.on?.(e.action));
        break;
      case 'item': audio.play('item'); break;
      case 'bonk': audio.play('bonk'); break;
      case 'break':
        audio.play('break');
        this.shake = Math.max(this.shake, 0.35);
        this.spray(at.x, at.y, 14, this.theme.brick, { speed: 4.5, up: 5, size: 0.17, life: 0.9, g: 20 });
        break;
      case 'squash':
        audio.play(e.how === 'star' ? 'kick' : 'stomp', e.combo);
        // The other half of an aliased pair goes too, but pays nothing.
        this.popNumber(e.how === 'alias' ? 'alias' : `+${e.coins}`, e.enemy.x, e.enemy.y + 1.1);
        this.spray(e.enemy.x, e.enemy.y + 0.4, 10, [e.enemy.pair ? '#58e6ff' : this.theme.bug, '#ffffff'], { speed: 3.6, up: 2.4, size: 0.1, life: 0.5, g: 9 });
        this.shake = Math.max(this.shake, 0.25);
        break;
      case 'spring':
        audio.play(e.solid ? 'ring' : 'stomp');
        for (const m of this.movers) if (m.s === e.solid) m.ring = 0.9;
        this.hero.bounce(-0.3);
        break;
      case 'slam':
        audio.play('slam');
        this.shake = Math.max(this.shake, 0.8);
        this.spray(e.x, 0.1, 12, ['#ffffff', '#b8bfd6'], { speed: 4.5, up: 1.4, size: 0.16, life: 0.5, g: 2 });
        break;
      case 'gain':
        audio.play(e.item === 'star' ? 'star' : 'power');
        this.spray(p.x, p.y + 0.8, 18, ['#ffe14a', '#ffffff', '#7de3ff'], { speed: 4.2, up: 2, size: 0.1, life: 0.7, g: 2 });
        this.hero.bounce(-0.35);
        break;
      case 'hurt': audio.play('hurt'); this.shake = 0.7; break;
      case 'die':
        audio.play('die');
        this.shake = 0.8;
        if (e.fell && this.theme.floor) {
          this.spray(p.x, this.theme.floor[1], 26, [this.theme.floor[2], '#ffffff'], { speed: 4, up: 9, size: 0.17, life: 0.9, g: 22 });
        }
        break;
      case 'pipe': audio.play('pipe'); break;
      case 'flag': audio.play('flag'); break;
      default:
    }
    this.onEvent?.(e, sim);
  }

  popCoin(at) {
    const m = mesh(coinGeo(), coinMat(), at.x, at.y, 0, this.world, false);
    this.pops.push({
      m, age: 0, life: 0.6,
      step: (t) => {
        m.position.y = at.y + 0.6 + Math.sin(Math.min(1, t / 0.6) * Math.PI) * 1.9;
        m.rotation.y = t * 18;
      },
    });
  }

  popNumber(text, x, y) {
    const { map, aspect } = tex.pill(text, '#e58a12');
    const m = new Sprite(new SpriteMaterial({ map, transparent: true, alphaTest: 0.3, fog: false }));
    m.renderOrder = 6;
    this.world.add(m);
    this.pops.push({
      m, age: 0, life: 0.8,
      step: (t) => {
        const h = 0.6 * Math.min(1, t * 9) * Math.min(1, (0.8 - t) * 6);
        m.scale.set(Math.max(0.01, h * aspect), Math.max(0.01, h), 1);
        m.position.set(x, y + t * 1.7, 0.6);
      },
    });
  }

  // A ring that opens and fades: flat on the ground, or facing the camera.
  shock(x, y, color, size, upright = false) {
    const m = mesh(ring(1, 0.05), new MeshBasicMaterial({ color, transparent: true, depthWrite: false }), x, y, 0, this.world, false);
    if (!upright) m.rotation.x = Math.PI / 2;
    this.pops.push({
      m, age: 0, life: 0.42,
      step: (t) => {
        const k = t / 0.42;
        m.scale.setScalar(Math.max(0.05, size * (1 - (1 - k) ** 2)));
        m.material.opacity = 1 - k;
      },
    });
  }

  // The name stays above its block, so the level ends up spelling out the CV.
  popLabel(text, at) {
    const { map, aspect } = tex.pill(text, this.theme.pill);
    const m = new Sprite(new SpriteMaterial({ map, transparent: true, alphaTest: 0.3, fog: false }));
    m.renderOrder = 5;
    this.world.add(m);
    this.pops.push({
      m, age: 0, life: Infinity,
      step: (t) => {
        const k = Math.min(1, t / 0.4);
        const over = 1 + Math.sin(k * Math.PI) * 0.35;
        const h = (t < 1.6 ? 0.92 : 0.92 - Math.min(1, (t - 1.6) * 3) * 0.24) * k * over;
        m.scale.set(h * aspect, h, 1);
        m.position.set(at.x, at.y + 0.5 + k * 0.75 + Math.sin(t * 2) * 0.05, 0.4);
      },
    });
  }

  spray(x, y, n, colors, { speed, up, size, life, g }) {
    if (this.calm) n = Math.ceil(n / 3);
    for (let i = 0; i < n && this.bits.length < 260; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.bits.push({
        x, y, z: 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v + up, vz: (Math.random() - 0.3) * v * 0.6,
        size: size * (0.7 + Math.random() * 0.6), life, age: 0, g, c: new Color(colors[i % colors.length]), r: Math.random() * 6,
      });
    }
  }

  bitsFrame(dt) {
    this.bits = this.bits.filter((b) => (b.age += dt) < b.life);
    this.bits.forEach((b, i) => {
      b.vy -= b.g * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      const k = 1 - (b.age / b.life) ** 2;
      place(this.bitMesh, i, b.x, b.y, b.z, b.size * k, b.r + b.age * 6, b.r);
      this.bitMesh.setColorAt(i, b.c);
    });
    this.bitMesh.count = this.bits.length;
    this.bitMesh.instanceMatrix.needsUpdate = true;
    this.bitMesh.instanceColor.needsUpdate = true;
  }

  // Where the hero is on screen, for the iris.
  heroOnScreen(sim) {
    const v = new Vector3(sim.hero.x, Math.max(-1, sim.hero.y) + 0.7, 0).project(this.camera);
    return [((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight];
  }

  setRatio(ratio) {
    this.ratio = ratio;
    this.resize();
  }
}

// Some WebKit builds answer every hardware shadow comparison with "in shade",
// which turns the whole ground dark. Light one bare floor and look.
function shadowsWork(renderer) {
  const scene = new Scene();
  const light = new DirectionalLight('#fff', 3);
  light.position.set(0, 5, 0);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(64);
  Object.assign(light.shadow.camera, { near: 1, far: 20 });
  const floor = mesh(new PlaneGeometry(4, 4), new MeshStandardMaterial({ color: '#fff' }), 0, 0, 0, scene, false);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(light, light.target);
  const camera = new PerspectiveCamera(30, 1, 1, 20);
  camera.position.set(0, 4, 0.01);
  camera.lookAt(0, 0, 0);
  const target = new WebGLRenderTarget(4, 4);
  const pixel = new Uint8Array(4);
  renderer.setRenderTarget(target);
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(target, 2, 2, 1, 1, pixel);
  renderer.setRenderTarget(null);
  target.dispose();
  light.dispose();
  floor.geometry.dispose();
  floor.material.dispose();
  return pixel[0] > 40;
}

// A box whose texture is laid out in tiles, so neighbours line up.
function worldBox(w, h, d, x0, top) {
  const b = box(w, h, d).clone();
  const pos = b.attributes.position;
  const nor = b.attributes.normal;
  const uv = b.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i) + w / 2 + x0;
    const py = pos.getY(i) - h / 2 + top;
    const pz = pos.getZ(i);
    if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, pz / 4, py / 4);
    else if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, px / 4, pz / 4);
    else uv.setXY(i, px / 4, py / 4);
  }
  return b;
}

function stretch(g, x0, w, tile) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (x0 + uv.getX(i) * w) / tile);
}
