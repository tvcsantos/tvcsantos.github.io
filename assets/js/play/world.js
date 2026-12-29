// Turns the CV data into a map: one zone per chapter, oldest in the south,
// joined by routes. Tiles are (x, r) with r counting north; world z = -r.
import * as T from '../../lib/three.min.js';
import { solidMat, leafMat, grassMat, groundMaterial, waterMaterial, canvasTexture, rng, U } from './materials.js';
import * as M from './models.js';
import { creature } from './creatures.js';

export const FREE = 0, BLOCKED = 1, GRASS = 2;
const W = 36, PATH = [17, 18], MINX = 8, MAXX = 27, ZONE = 14;

const firstYear = time => parseInt(time, 10) || 0;
const lastYear = time => time.split('—').pop().trim();

/* ---------- CV data -> chapters ---------- */
export function chapters(cv) {
  const jobs = [...cv.experiences].reverse();
  const orgs = jobs.map(job => ({ kind: 'job', name: job.company, job, studies: [] }));
  for (const study of [...cv.education].reverse()) {
    let org = orgs.find(o => o.name === study.university);
    if (!org) orgs.push(org = { kind: 'job', name: study.university, studies: [] });
    org.studies.push(study);
  }
  for (const org of orgs) {
    const times = [...org.studies.map(s => s.time), ...(org.job ? [org.job.time] : [])];
    org.from = Math.min(...times.map(firstYear));
    const ends = times.map(lastYear);
    org.to = ends.find(e => !/^\d+$/.test(e)) || Math.max(...ends.map(Number));
    org.style = org.studies.length ? 'campus' : 'contact';
  }
  orgs.sort((a, b) => a.from - b.from);
  const current = orgs[orgs.length - 1];
  if (current && !current.studies.length) current.style = 'tower';

  const list = [
    { kind: 'home', name: 'Home', style: 'home', sub: cv.about.title },
    ...orgs.map(o => ({ ...o, sub: `${o.from} — ${o.to}` })),
    { kind: 'projects', name: cv.projects.title, sub: 'Side quests', projects: cv.projects.assignments },
    { kind: 'contact', name: 'Contact', style: 'hall', sub: 'Say hello' },
  ];

  // Each stack creature waits on the route to the first job that used it.
  list.forEach(c => { c.wild = []; });
  const spare = [];
  for (const { item } of cv.stack) {
    const at = list.findIndex(c => c.job && (c.job.tags || []).some(t => t.toLowerCase() === item.toLowerCase()));
    if (at > 0) list[at - 1].wild.push(item); else spare.push(item);
  }
  list[0].wild.push(...spare);
  return list;
}

/* ---------- Tile maps for the ground shader ---------- */
const CHANNEL = { path: 0, plaza: 1, wave: 2, deck: 3 };
function tileMaps(H, tiles, shade) {
  const splat = new Uint8Array(W * H * 4), mask = new Uint8Array(W * H * 4);
  tiles.forEach((kind, i) => {
    if (kind in CHANNEL) splat[i * 4 + CHANNEL[kind]] = 255;
    if (kind === 'meadow') mask[i * 4] = 255;
    if (kind === 'water') mask[i * 4 + 1] = 255;
  });
  const map = data => {
    const t = new T.DataTexture(data, W, H);
    t.magFilter = t.minFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  };
  // Soft contact shade under trees and buildings
  const Q = 8;
  const ao = canvasTexture(W * Q, H * Q, c => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, W * Q, H * Q);
    for (const [x, r, rx, ry, k] of shade) {
      c.save();
      c.translate((x + 0.5) * Q, (H - r - 0.5) * Q);
      c.scale(rx, ry);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, Q);
      g.addColorStop(0, `rgba(20,30,50,${k})`); g.addColorStop(0.55, `rgba(20,30,50,${k * 0.75})`); g.addColorStop(1, 'rgba(20,30,50,0)');
      c.fillStyle = g;
      c.fillRect(-Q, -Q, Q * 2, Q * 2);
      c.restore();
    }
  });
  ao.generateMipmaps = false;
  ao.minFilter = T.LinearFilter;
  return { splat: map(splat), mask: map(mask), ao };
}

/* ---------- World ---------- */
export function createWorld(cv) {
  const list = chapters(cv);
  const group = new T.Group(), rand = rng(2005);

  // Rows: southern border, then zone + route per chapter, then northern border
  let r = 7;
  list.forEach((c, i) => {
    c.r0 = r;
    r += ZONE;
    c.route = r;
    c.river = c.style === 'campus';
    c.routeLen = i === list.length - 1 ? 0 : c.river ? 21 : c.wild.length ? 12 : 5;
    r += c.routeLen;
  });
  const H = r + 12;

  const grid = new Uint8Array(W * H), tiles = new Array(W * H);
  const idx = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && x < W && y >= 0 && y < H;
  const block = (x, y) => { grid[idx(x, y)] = BLOCKED; };
  const paint = (kind, x0, x1, y0, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[idx(x, y)] = kind; };
  const put = (obj, x, y, ry = 0) => { obj.position.set(x, 0, -y); obj.rotation.y = ry; group.add(obj); return obj; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (x < MINX || x > MAXX || y < 7 || y >= H - 12) block(x, y);

  const items = [], spots = [], npcs = [], spinners = [], lamps = [], shade = [], reserved = new Set();
  const reserve = (x, y) => reserved.add(idx(x, y));
  const addItem = item => {
    const [x0, x1, y0, y1, h] = item.area;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) block(x, y);
    item.box = new T.Box3(new T.Vector3(x0 - 0.5, 0, -y1 - 0.5), new T.Vector3(x1 + 0.5, h, -y0 + 0.5));
    item.stands.forEach(([x, y]) => reserve(x, y));
    items.push(item);
    const big = x1 - x0 > 3;
    shade.push([(x0 + x1) / 2, (y0 + y1) / 2 - (big ? 0.2 : 0), (x1 - x0 + 1) * (big ? 0.72 : 0.62), (y1 - y0 + 1) * (big ? 0.85 : 0.62), big ? 0.75 : 0.4]);
    return item;
  };
  const addLamp = (x, y) => { put(M.lamp(), x, y); block(x, y); lamps.push([x, y]); };

  paint('path', PATH[0], PATH[1], 9, list[list.length - 1].r0 + 7);

  list.forEach((c, i) => {
    const s = i % 2 ? 1 : -1, r0 = c.r0, other = s < 0 ? 23 : 12;
    let bx = s < 0 ? 12 : 23;
    const paving = c.style === 'contact' || c.style === 'tower' ? 'wave' : 'plaza';

    if (c.kind === 'projects') {
      paint('plaza', 11, 24, r0 + 2, r0 + 11);
      paint('path', PATH[0], PATH[1], r0, r0 + ZONE - 1);
      // As many pedestals as there are projects, alternating sides of the path
      c.projects.forEach((p, n) => {
        const x = [14, 21, 12, 23][n % 4], y = r0 + 4 + (n >> 1) * 4 - (n >> 2) * 6;
        const ped = put(M.pedestal(p.title), x, y);
        spinners.push(ped.userData.spin);
        addItem({ id: `project:${p.title}`, kind: 'project', chapter: c, project: p, label: p.title, area: [x, x, y, y, 1.8], stands: [[x, y - 1]] });
      });
      for (const x of [16, 19]) for (const y of [r0 + 2, r0 + 11]) addLamp(x, y);
    } else if (c.style === 'hall') {
      bx = 17.5;
      paint('plaza', 12, 23, r0 + 2, r0 + 7);
      put(M.building('hall', c.name), bx, r0 + 9.5);
      addItem({ id: 'contact', kind: 'contact', chapter: c, label: c.name, area: [13, 22, r0 + 8, r0 + 11, 4], stands: [[17, r0 + 7], [18, r0 + 7]] });
      for (const x of [13, 22]) for (const y of [r0 + 3, r0 + 6]) addLamp(x, y);
    } else {
      const lo = Math.min(bx, 17), hi = Math.max(bx, 18);
      paint(c.style === 'home' ? 'path' : paving, lo, hi, r0 + 5, r0 + 6);
      if (c.style !== 'home') paint(paving, bx - 3, bx + 3, r0 + 4, r0 + 6);
      put(M.building(c.style, c.name), bx, r0 + 8.5);
      const main = { id: `place:${c.name}`, kind: c.kind, chapter: c, label: c.name, area: [bx - 3, bx + 3, r0 + 7, r0 + 10, 3.4], stands: [[bx, r0 + 6]] };

      if (c.studies && c.studies.length) {
        const n = c.studies.length, x0 = Math.round(other - (n - 1));
        paint('plaza', x0 - 1, x0 + n * 2 - 1, r0 + 4, r0 + 7);
        paint('plaza', Math.min(other, 18), Math.max(other, 17), r0 + 5, r0 + 6);
        c.studies.forEach((study, k) => {
          const x = x0 + k * 2;
          put(M.plaque(), x, r0 + 7);
          addItem({ id: `study:${study.degree}`, kind: 'study', chapter: c, study, label: study.degree, area: [x, x, r0 + 7, r0 + 7, 1.6], stands: [[x, r0 + 6]] });
        });
      }
      if (c.job || c.kind === 'home') addItem(main);
      else for (let x = bx - 3; x <= bx + 3; x++) for (let y = r0 + 7; y <= r0 + 10; y++) block(x, y);

      if (c.style === 'contact') {
        paint('wave', other - 3, other + 3, r0 + 8, r0 + 9);
        put(M.tram(), other, r0 + 8.5);
        for (let x = other - 2; x <= other + 2; x++) { block(x, r0 + 8); block(x, r0 + 9); }
      }
      if (c.style === 'tower') {
        paint('wave', other - 3, other + 3, r0 + 7, r0 + 9);
        put(M.car(), other, r0 + 8, s < 0 ? Math.PI : 0);
        for (let x = other - 1; x <= other + 1; x++) block(x, r0 + 8);
      }
      if (c.style !== 'home') { addLamp(16, r0 + 3); addLamp(19, r0 + 8); }
    }

    // A local with a hint
    const nx = c.kind === 'projects' ? 20 : c.style === 'hall' ? 15 : bx + s * 2, ny = c.kind === 'projects' ? r0 + 7 : r0 + 5;
    const npc = put(M.person(M.FOLK[i % M.FOLK.length]), nx, ny);
    npcs.push(npc);
    addItem({ id: `npc:${i}`, kind: 'npc', index: i, chapter: c, mesh: npc, label: 'Talk', area: [nx, nx, ny, ny, 1.4], stands: [[nx, ny - 1], [nx - 1, ny], [nx + 1, ny]] });

    if (!c.routeLen) return;

    /* Route to the next chapter */
    const next = list[i + 1], q = c.route;
    put(M.signpost(), 19, q);
    addItem({ id: `sign:${i}`, kind: 'sign', chapter: c, next, label: 'Sign', area: [19, 19, q, q, 1], stands: [[19, q - 1], [18, q], [20, q]] });
    reserve(20, q);

    let g0 = q + 2;
    if (c.river) {
      const w0 = q + 2, w1 = q + 9;
      paint('water', 0, W - 1, w0, w1);
      paint('deck', PATH[0], PATH[1], w0 - 1, w1 + 1);
      for (let y = w0; y <= w1; y++) for (let x = 0; x < W; x++) if (!PATH.includes(x)) block(x, y);
      for (const y of [w0 - 1, w1 + 1]) { block(16, y); block(19, y); }
      put(M.bridge(w1 - w0 + 3), 17.5, (w0 + w1) / 2);
      c.water = [w0, w1];
      g0 = w1 + 3;
    }
    if (c.wild.length) {
      // Meadows either side of the path; one creature per slot
      const slots = [[11, 2], [24, 5], [14, 6], [21, 1]];
      for (let y = g0; y < g0 + 8; y++) for (let x = 9; x <= 26; x++) {
        const side = x < 17 ? 12 : 23, d = ((x - side) / 3.8) ** 2 + ((y - g0 - 3.5) / 4.1) ** 2;
        if (d < 0.85 + rand() * 0.25 && !(x > 15 && x < 20)) { tiles[idx(x, y)] = 'meadow'; grid[idx(x, y)] = GRASS; }
      }
      c.wild.forEach((name, n) => {
        const [sx, sy] = slots[n % 4], x = sx + (n >> 2), y = g0 + sy;
        tiles[idx(x, y)] = 'meadow'; grid[idx(x, y)] = GRASS;
        spots.push({ name, x, r: y });
      });
    }
  });

  /* Plants. Everything is instanced in bands of rows so off-screen bands are culled. */
  const BAND = 20, dummy = new T.Object3D(), tone = new T.Color();
  const scatter = (geo, mat, spots_, { cast = true, vary = 0 } = {}) => {
    const bands = new Map();
    for (const p of spots_) {
      const k = Math.floor(p[1] / BAND);
      if (!bands.has(k)) bands.set(k, []);
      bands.get(k).push(p);
    }
    for (const list_ of bands.values()) {
      const mesh = new T.InstancedMesh(geo, mat, list_.length);
      list_.forEach(([x, y, size, turn], i) => {
        dummy.position.set(x, 0, -y); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(size); dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (vary) mesh.setColorAt(i, tone.setRGB(1 + (rand() - 0.5) * vary * 1.6, 1 + (rand() - 0.5) * vary, 1 + (rand() - 0.5) * vary));
      });
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  };
  const trees = { pine: [], stonepine: [], oak: [] }, tufts = [], bushes = [], rocks = [], petals = { '#ffffff': [], '#ffd84d': [], '#ff8fb0': [] };
  const spanZone = y => list.find(c => y >= c.r0 && y < c.route + c.routeLen) || list[y < 7 ? 0 : list.length - 1];
  const inRiver = (y, pad) => list.some(c => c.water && y >= c.water[0] - pad && y <= c.water[1] + pad);
  const firstRiver = list.findIndex(z => z.river), stands = items.flatMap(i => i.stands);
  for (let y = -6; y < H + 8; y++) {
    const south = firstRiver >= list.indexOf(spanZone(y));
    for (let x = -14; x < W + 14; x++) {
      const on = inside(x, y), i = on ? idx(x, y) : -1;
      if (on && (tiles[i] || reserved.has(i))) continue;
      if (inRiver(y, 1)) {
        if (!inRiver(y, 0) && Math.abs(x - 17.5) > 3 && rand() < 0.3) rocks.push([x + rand() - 0.5, y + (inRiver(y + 1, 0) ? 0.45 : -0.45), 0.35 + rand() * 0.6, rand() * 6]);
        continue;
      }
      // Keep the tree line low just south of the start, where it would hide the player
      if (y >= 2 && y < 7 && x >= MINX && x <= MAXX) { if (rand() < (7 - y) * 0.2) bushes.push([x + rand() - 0.5, y - rand() * 0.6, 0.8 + rand() * 0.6, rand() * 6]); }
      const low = y >= 2 && y < 7 && x >= MINX && x <= MAXX;
      const outer = !low && (x < MINX || x > MAXX || y < 7 || y >= H - 12);
      const deep = !low && (x < MINX - 4 || x > MAXX + 4 || y < 3 || y > H - 8);
      const edge = !outer && !low && grid[i] === FREE && (x < MINX + 2 || x > MAXX - 2) && rand() < 0.26;
      if ((outer && (deep ? x % 2 === 0 && y % 2 === 0 : (x + y) % 2 === 0)) || edge) {
        const roll = rand(), kind = south ? (roll < 0.5 ? 'stonepine' : roll < 0.72 ? 'oak' : 'pine') : roll < 0.62 ? 'pine' : 'oak';
        const size = (deep ? 1.25 : 0.95) + rand() * 0.45, px = x + (rand() - 0.5) * 0.4, py = y + (rand() - 0.5) * 0.4;
        // Nothing tall between a talking spot and the dialogue camera
        if (stands.some(([sx, sy]) => Math.abs(px - sx) < 2.9 && py < sy + 0.5 && py > sy - 6)) { bushes.push([px, py, size * 0.75, rand() * 6]); continue; }
        trees[kind].push([px, py, size, rand() * 6]);
        shade.push([px, py, 1.25 * size, 1.1 * size, 0.42]);
        if (on) block(x, y);
        continue;
      }
      if (deep) continue;
      if (outer && rand() < 0.35) { bushes.push([x + rand() - 0.5, y + rand() - 0.5, 0.6 + rand() * 0.6, rand() * 6]); continue; }
      const n = grid[i] === BLOCKED && !outer && !low ? 1 : 3;
      for (let k = 0; k < n; k++) if (rand() < 0.75) tufts.push([x + rand() - 0.5, y + rand() - 0.5, 0.7 + rand() * 0.8, rand() * 6]);
      if (rand() < 0.13) petals[Object.keys(petals)[rand() * 3 | 0]].push([x + (rand() - 0.5) * 0.6, y + (rand() - 0.5) * 0.6, 0.9 + rand() * 0.5, rand() * 6]);
    }
  }
  for (const k of Object.keys(trees)) scatter(M.treeGeometry(k), leafMat, trees[k], { vary: 0.22 });
  scatter(M.bushGeometry(), leafMat, bushes, { vary: 0.2 });
  scatter(M.rockGeometry(), solidMat, rocks, { vary: 0.12 });
  scatter(M.tuftGeometry(), grassMat, tufts, { cast: false, vary: 0.18 });
  for (const [color, at] of Object.entries(petals)) scatter(M.flowerGeometry(color), leafMat, at, { cast: false });

  /* Tall grass; tufts on creature tiles are separate so they can rustle */
  const tall = [], tallGeo = M.tallGrassGeometry();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[idx(x, y)] === GRASS && !spots.some(s => s.x === x && s.r === y)) tall.push([x + (rand() - 0.5) * 0.2, y + (rand() - 0.5) * 0.2, 0.9 + rand() * 0.3, rand() * 6]);
  }
  scatter(tallGeo, grassMat, tall, { vary: 0.2 });
  for (const s of spots) {
    s.mesh = put(new T.Mesh(tallGeo, grassMat), s.x, s.r);
    s.mesh.castShadow = s.mesh.receiveShadow = true;
    s.peek = put(creature(s.name).build(), s.x, s.r);
    s.peek.scale.setScalar(0.8);
  }

  /* Ground runs well past the map; the shader stretches the edge tiles outwards */
  const ground = new T.Mesh(new T.PlaneGeometry(W + 120, H + 90), groundMaterial(W, H, tileMaps(H, tiles, shade)));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set((W - 1) / 2, 0, -(H - 1) / 2);
  ground.receiveShadow = true;
  group.add(ground);
  for (const c of list) if (c.water) {
    const near = -(c.water[0] - 0.5), far = -(c.water[1] + 0.5);
    const water = new T.Mesh(new T.PlaneGeometry(W + 120, near - far + 2), waterMaterial(near, far));
    water.rotation.x = -Math.PI / 2;
    water.position.set(17.5, -0.2, (near + far) / 2);
    water.receiveShadow = true;
    group.add(water);
  }

  /* Pools of lamplight that fade in towards dusk */
  const pool = canvasTexture(128, 128, c => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,190,100,0.75)'); g.addColorStop(0.4, 'rgba(255,170,80,0.3)'); g.addColorStop(1, 'rgba(255,150,60,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const poolMat = new T.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const poolGeo = new T.PlaneGeometry(5.6, 5.6).rotateX(-Math.PI / 2);
  for (const [x, y] of lamps) {
    const m = new T.Mesh(poolGeo, poolMat);
    m.position.set(x, 0.03, -y);
    group.add(m);
  }

  const kindAt = (x, y) => (inside(x, y) ? grid[idx(x, y)] : BLOCKED);

  // Shortest path; tall grass is avoided unless it is the destination.
  function route(from, goals, throughGrass = false) {
    const goal = new Set(goals.map(([x, y]) => idx(x, y))), start = idx(...from);
    if (goal.has(start)) return [];
    const prev = new Map([[start, -1]]), queue = [start];
    for (let h = 0; h < queue.length; h++) {
      const cur = queue[h];
      if (goal.has(cur)) {
        const out = [];
        for (let n = cur; n !== start; n = prev.get(n)) out.unshift([n % W, Math.floor(n / W)]);
        return out;
      }
      const x = cur % W, y = Math.floor(cur / W);
      for (const [a, b] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + a, ny = y + b, n = idx(nx, ny), k = kindAt(nx, ny);
        if (k === BLOCKED || prev.has(n) || (k === GRASS && !throughGrass && !goal.has(n))) continue;
        prev.set(n, cur);
        queue.push(n);
      }
    }
    return throughGrass ? null : route(from, goals, true);
  }

  const home = list[0];
  return {
    group, list, items, spots, npcs, kindAt, route, H,
    spawn: [17, home.r0 + 3],
    itemAt: (x, y) => items.find(({ area: [a, b, c, d] }) => x >= a && x <= b && y >= c && y <= d),
    chapterAt: y => spanZone(y),
    chimney: new T.Vector3(12 + 1.6, 4.1, -(home.r0 + 8.5) - 0.55),
    tick(time, calm, hero, ease) {
      npcs.forEach((n, i) => {
        // Look up at whoever comes close, otherwise glance about
        const dx = hero.x - n.position.x, dz = hero.z - n.position.z, near = dx * dx + dz * dz < 14;
        const want = near ? Math.atan2(dx, dz) : calm ? 0 : Math.sin(time * 0.35 + i * 2) * 0.7;
        n.rotation.y += Math.atan2(Math.sin(want - n.rotation.y), Math.cos(want - n.rotation.y)) * ease * 0.45;
        if (!calm) n.userData.idle(time, i * 1.3);
      });
      poolMat.opacity = Math.max(0, U.night.value - 0.45) * 1.5;
      for (const s of spinners) if (!calm) s.rotation.y = time * 0.9;
      for (const s of spots) {
        s.peek.visible = !s.done;
        if (s.done) { s.mesh.rotation.z = 0; s.mesh.scale.y = 1; continue; }
        // Duck, rustle, pop up for a look around, repeat
        const up = calm ? 1 : Math.min(1, Math.max(0, Math.sin(time * 1.5 + s.x * 1.3) * 3 - 0.6));
        s.peek.position.y = -0.95 + up * 1.2;
        s.peek.rotation.y = calm ? 0 : Math.sin(time * 1.1 + s.r) * 0.6;
        s.mesh.rotation.z = calm ? 0.12 : Math.sin(time * 26) * (up > 0 && up < 1 ? 0.26 : 0.05);
      }
    },
  };
}
