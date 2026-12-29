// Turns the CV data into a map: one zone per chapter, oldest in the south,
// joined by routes. Tiles are (x, r) with r counting north; world z = -r.
import * as T from '../../lib/three.min.js';
import { wallMat, leafMat, grassMat, carpetMat, groundMaterial, waterMaterial, canvasTexture, rng, U } from './materials.js';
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

  const items = [], spots = [], npcs = [], spinners = [], lamps = [], shade = [], reserved = new Set(), tidy = new Set(), indoors = new Set(), waters = [], strips = [];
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

  // Scenery on free lawn. `wide`: how many tiles it covers either side.
  const props = [];
  const dress = (obj, x, y, ry = 0, wide = 0) => props.push([obj, x, y, ry, wide]);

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
        addItem({ show: ped.userData.spin, id: `project:${p.title}`, kind: 'project', chapter: c, project: p, label: p.title, area: [x, x, y, y, 1.8], stands: [[x, y - 1]] });
      });
      for (const x of [16, 19]) for (const y of [r0 + 2, r0 + 11]) addLamp(x, y);
      for (const y of [r0 + 2, r0 + 11]) put(M.bunting(3, 2.12), 17.5, y);
      dress(M.bench(), 13, r0 + 13, 0, 1); dress(M.bench(), 22, r0 + 13, 0, 1);
      dress(M.barrels(), 10, r0 + 2); dress(M.barrels(), 25, r0 + 9);
    } else if (c.style === 'hall') {
      bx = 17.5;
      paint('plaza', 12, 23, r0 + 2, r0 + 7);
      put(M.building('hall', c.name), bx, r0 + 9.5);
      addItem({ id: 'contact', kind: 'contact', chapter: c, label: c.name, area: [13, 22, r0 + 8, r0 + 11, 4], stands: [[17, r0 + 7], [18, r0 + 7]] });
      for (const x of [13, 22]) for (const y of [r0 + 3, r0 + 6]) addLamp(x, y);
      dress(M.bench(), 10, r0 + 5, 0, 1); dress(M.bench(), 25, r0 + 5, 0, 1);
      dress(M.barrels(), 11, r0 + 8); dress(M.barrels(), 24, r0 + 8);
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
      if (c.style !== 'home') { addLamp(16, r0 + 3); addLamp(19, r0 + 8); dress(M.bench(), s < 0 ? 12 : 23, r0 + 2, 0, 1); dress(M.barrels(), s < 0 ? 16 : 27, r0 + 7); }
      else {
        for (const [x, w] of [[12, 7], [23, 7]]) dress(M.fence(w), x, r0 + 1, 0, 3);
        dress(M.barrels(), 20, r0 + 6); dress(M.bench(), 23, r0 + 7, -0.5, 1);
      }
      if (c.style === 'contact') { dress(M.cafe('#e0644f'), 23, r0 + 4, 0.3, 1); dress(M.cafe('#5fb8a8'), 26, r0 + 5, -0.4); }
      if (c.style === 'tower') dress(M.charger(), other - 2, r0 + 10);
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

  // Keep flowers off doorsteps and out of walls
  for (const { area: [x0, x1, y0, y1] } of items) if (x1 - x0 > 3) for (let y = y0 - 1; y <= y1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) { tidy.add(idx(x, y)); if (y >= y0 && x >= x0 && x <= x1) indoors.add(idx(x, y)); }
  for (const [obj, x, y, ry, wide] of props) {
    const cells = [];
    for (let k = Math.ceil(x - wide); k <= x + wide; k++) cells.push([k, y]);
    if (cells.some(([a, b]) => tiles[idx(a, b)] || reserved.has(idx(a, b)) || grid[idx(a, b)] !== FREE)) continue;
    put(obj, x, y, ry);
    cells.forEach(([a, b]) => { block(a, b); tidy.add(idx(a, b)); });
    shade.push([x, y, 0.75 + wide, 0.7, 0.35]);
  }

  /* Plants. Everything is instanced in blocks of tiles so off-screen blocks are culled. */
  const BAND = 12, BLOCK = 13, dummy = new T.Object3D(), tone = new T.Color();
  const scatter = (geo, mat, spots_, { cast = true, vary = 0, y: height = 0, small = false, far = null } = {}) => {
    const bands = new Map();
    for (const p of spots_) {
      const k = Math.floor(p[1] / BAND) * 16 + Math.floor((p[0] + 14) / BLOCK);
      if (!bands.has(k)) bands.set(k, []);
      bands.get(k).push(p);
    }
    for (const [k, list_] of bands) {
      const mesh = new T.InstancedMesh(geo, mat, list_.length);
      list_.forEach(([x, y, size, turn], i) => {
        dummy.position.set(x, height, -y); dummy.rotation.set(0, turn, 0); dummy.scale.setScalar(size); dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        if (vary) mesh.setColorAt(i, tone.setRGB(1 + (rand() - 0.5) * vary * 1.6, 1 + (rand() - 0.5) * vary, 1 + (rand() - 0.5) * vary));
      });
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      const band = { z: -(Math.floor(k / 16) + 0.5) * BAND, small, mesh, far: null };
      if (far) { // same places, lighter model
        band.far = new T.InstancedMesh(far, mat, list_.length);
        band.far.instanceMatrix = mesh.instanceMatrix;
        band.far.instanceColor = mesh.instanceColor;
        band.far.castShadow = band.far.receiveShadow = true;
        band.far.computeBoundingSphere();
        group.add(band.far);
      }
      strips.push(band);
      group.add(mesh);
    }
  };
  const trees = { pine: [], stonepine: [], oak: [] }, tufts = [], bushes = [], rocks = [], carpet = [], reeds = [], lilies = [], toadstools = [], stumps = [], pebbles = [], petals = { '#ffffff': [], '#ffd84d': [], '#ff8fb0': [], '#b79bf2': [], '#ff8a5c': [] };
  // Flowers grow in drifts, each drift mostly one colour
  const wave = (x, y, k) => Math.sin(x * 0.61 + y * 0.33 + k) + Math.sin(y * 0.52 - x * 0.27 + k * 2.3) + Math.sin((x + y) * 0.21 + k * 5);
  const colours = Object.keys(petals);
  const spanZone = y => list.find(c => y >= c.r0 && y < c.route + c.routeLen) || list[y < 7 ? 0 : list.length - 1];
  const inRiver = (y, pad) => list.some(c => c.water && y >= c.water[0] - pad && y <= c.water[1] + pad);
  const firstRiver = list.findIndex(z => z.river), stands = items.flatMap(i => i.stands.map(([x, y]) => [x, y, ...(['npc', 'sign'].includes(i.kind) ? [2.9, 6] : [4.6, 9.5])]));
  for (let y = -6; y < H + 8; y++) {
    const south = firstRiver >= list.indexOf(spanZone(y));
    for (let x = -14; x < W + 14; x++) {
      const on = inside(x, y), i = on ? idx(x, y) : -1;
      if (on && tiles[i] === 'path') for (const s of [-1, 1]) if (!tiles[idx(x + s, y)] && rand() < 0.4) pebbles.push([x + s * (0.52 + rand() * 0.14), y + rand() - 0.5, 0.7 + rand() * 0.6, rand() * 6]);
      if ((!on || (!tiles[i] && !indoors.has(i))) && !inRiver(y, 1) && x > -10 && x < W + 10) for (let k = 0; k < 2; k++) carpet.push([x + (rand() - 0.5) * 0.5, y + (k - 0.5) * 0.45 + (rand() - 0.5) * 0.3, 0.8 + rand() * 0.55, rand() * 6]);
      if (on && (tiles[i] || reserved.has(i))) continue;
      if (on && tidy.has(i)) continue;
      if (inRiver(y, 1)) {
        if (!inRiver(y, 0) && Math.abs(x - 17.5) > 3 && rand() < 0.3) rocks.push([x + rand() - 0.5, y + (inRiver(y + 1, 0) ? 0.45 : -0.45), 0.35 + rand() * 0.6, rand() * 6]);
        if (Math.abs(x - 17.5) > 3 && x > -8 && x < W + 8 && wave(x, y, 1) > 0.2) {
          const bank = inRiver(y + 1, 0) && !inRiver(y, 0) ? 1 : inRiver(y - 1, 0) && !inRiver(y, 0) ? -1 : 0;
          if (bank) for (let k = 0; k < 2; k++) reeds.push([x + rand() - 0.5, y + bank * (0.35 + rand() * 0.25), 0.7 + rand() * 0.4, rand() * 6]);
          else if ((!inRiver(y - 1, 0) || !inRiver(y + 1, 0)) && rand() < 0.4) lilies.push([x + rand() - 0.5, y + (inRiver(y - 1, 0) ? -0.45 : 0.45), 0.9 + rand() * 0.5, rand() * 6]);
        }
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
        if (stands.some(([sx, sy, side, front]) => Math.abs(px - sx) < side && py < sy + 0.5 && py > sy - front)) { bushes.push([px, py, size * 0.75, rand() * 6]); continue; }
        // Nor around a creature's patch, where the whole Stackdex may gather
        const open = spots.find(s => Math.abs(px - s.x) < 4.4 && py < s.r + 2.8 && py > s.r - 5.5);
        if (open) {
          if (on) block(x, y);
          if (Math.hypot(px - open.x, py - open.r) > 3) bushes.push([px, py, size * 0.7, rand() * 6]);
          continue;
        }
        trees[kind].push([px, py, size, rand() * 6]);
        shade.push([px, py, 1.25 * size, 1.1 * size, 0.42]);
        if (on) block(x, y);
        continue;
      }
      if (deep) continue;
      if (outer && rand() < 0.35) { bushes.push([x + rand() - 0.5, y + rand() - 0.5, 0.6 + rand() * 0.6, rand() * 6]); continue; }
      if (outer && rand() < 0.1) { (rand() < 0.4 ? stumps : toadstools).push([x + rand() - 0.5, y + rand() - 0.5, 0.8 + rand() * 0.5, rand() * 6]); continue; }
      if (rand() < 0.7) tufts.push([x + rand() - 0.5, y + rand() - 0.5, 0.8 + rand() * 0.7, rand() * 6]);
      const drift = colours.reduce((best, col, k) => { const v = wave(x, y, k * 1.9); return v > best[1] ? [col, v] : best; }, ['', 0]);
      const many = drift[1] > 2.25 ? 3 : drift[1] > 1.9 ? 1 : rand() < 0.05 ? 1 : 0;
      for (let k = 0; k < many; k++) petals[rand() < 0.88 ? drift[0] || '#ffffff' : '#ffffff'].push([x + rand() - 0.5, y + rand() - 0.5, 0.75 + rand() * 0.55, rand() * 6]);
    }
  }
  for (const k of Object.keys(trees)) scatter(M.treeGeometry(k), leafMat, trees[k], { vary: 0.22, far: M.treeGeometry(k, true) });
  scatter(M.bushGeometry(), leafMat, bushes, { vary: 0.2 });
  scatter(M.rockGeometry(), wallMat, rocks, { vary: 0.12 });
  scatter(M.carpetGeometry(), carpetMat(), carpet, { cast: false, small: true });
  scatter(M.reedGeometry(), grassMat, reeds, { vary: 0.15 });
  scatter(M.lilyGeometry(), wallMat, lilies, { cast: false, y: -0.18 });
  scatter(M.mushroomGeometry(), wallMat, toadstools, { small: true });
  scatter(M.stumpGeometry(), wallMat, stumps, { vary: 0.1 });
  scatter(M.pebbleGeometry(), wallMat, pebbles, { cast: false, vary: 0.15, small: true });
  scatter(M.tuftGeometry(), grassMat, tufts, { cast: false, vary: 0.18, small: true });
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
    waters.push(water);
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
    group, list, items, spots, npcs, kindAt, route, H, water: waters,
    spawn: [17, home.r0 + 3],
    itemAt: (x, y) => items.find(({ area: [a, b, c, d] }) => x >= a && x <= b && y >= c && y <= d),
    chapterAt: y => spanZone(y),
    chimney: new T.Vector3(12 + 1.6, 4.1, -(home.r0 + 8.5) - 0.55),
    // Draw only what matters from `z`: full trees up close, simple ones further
    // off and in reflections, small plants nearby only, nothing beyond the fog
    detail(z, mirrored) {
      for (const { z: at_, small, mesh, far } of strips) {
        const ahead = z - at_, near = !mirrored && ahead < 38;
        mesh.visible = small || far ? near : ahead < 76;
        if (far) far.visible = !near && ahead < 76;
      }
      for (const w of waters) w.visible = !mirrored;
    },
    // Hand the nearest lamps to the shaders once it starts getting dark
    light(focus, night) {
      const on = Math.min(1, Math.max(0, (night - 0.45) * 2.4));
      if (!on) return;
      const near = lamps.map(([x, y]) => [x, y, Math.hypot(x - focus.x, -y - focus.z)]).sort((a, b) => a[2] - b[2]);
      U.lamps.value.forEach((v, i) => {
        const l = near[i];
        if (l) v.set(l[0], 1.95, -l[1], on * 1.9 * Math.min(1, Math.max(0, (24 - l[2]) / 6))); else v.w = 0;
      });
    },
    tick(time, calm, hero, ease, talk) {
      npcs.forEach((n, i) => {
        // Look up at whoever comes close, otherwise glance about
        const dx = hero.x - n.position.x, dz = hero.z - n.position.z, near = dx * dx + dz * dz < 14;
        const want = near ? Math.atan2(dx, dz) : calm ? 0 : Math.sin(time * 0.35 + i * 2) * 0.7;
        n.rotation.y += Math.atan2(Math.sin(want - n.rotation.y), Math.cos(want - n.rotation.y)) * ease * 0.45;
        if (!calm) n.userData.idle(time, i * 1.3);
      });
      poolMat.opacity = Math.max(0, U.night.value - 0.45) * 0.45;
      // Project models turn slowly; the one being talked about rises and faces the camera
      for (const s of spinners) {
        const want = talk && talk.show === s ? 1 : 0, up = s.userData.up = (s.userData.up || 0) + (want - (s.userData.up || 0)) * (calm ? 1 : ease * 0.6);
        const turn = calm ? 0 : Math.atan2(Math.sin(time * 0.9), Math.cos(time * 0.9));
        s.rotation.y = turn * (1 - up);
        s.position.y = 0.98 + up * 0.5;
        s.scale.setScalar(1 + up * 0.35);
      }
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
