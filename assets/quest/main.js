// The Legend of Tiago: game loop, quest logic and CV content.
// All facts come from _data/data.yml, embedded in the page as #cv-data.
import * as THREE from './lib/three.min.js';
import { U, shadowType, seeThrough, clamp, damp, dampAngle, angleDiff, lerp, smooth, halo } from './gfx.js';
import { ground, deck, pathDist, PLACES } from './terrain.js';
import { buildWorld, GEM_SPOTS, BUG_SPOTS, HEISEN_SPOTS, RACE_SPOTS, HEN_SPOTS } from './world.js';
import { Hero, Lint, Bug, Heisenbug, racePair, Hen, Monolith } from './actors.js';
import { Particles, Slash, Rings, Rubble, beam } from './fx.js';
import * as M from './models.js';
import { audio } from './audio.js';
import { Post } from './post.js';
import { UI, el } from './ui.js';

const $ = (id) => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;
const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

/* ================= CV ================= */
const raw = JSON.parse($('cv-data').textContent);
const me = raw.sidebar, first = me.name.split(' ')[0];
const byAge = (a) => [...a].reverse(); // the data lists newest first
const cv = {
  about: raw['career-profile'], jobs: byAge(raw.experiences), edu: byAge(raw.education), projects: raw.projects.assignments, stack: me.stack.map((s) => s.item).slice(0, GEM_SPOTS.length),
};
cv.quests = cv.jobs.slice(-3); // the island has three sigils

// A field missing from the CV data leaves its line out instead of breaking the page.
const text = (t, props) => (t ? el('p', { textContent: String(t).trim().replace(/\s+/g, ' '), ...props }) : null);
const link = (href, label) => el('a', { href, textContent: label, ...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {}) });
const contacts = () => el('ul', { className: 'links' }, ...[
  me.email && link(`mailto:${me.email}`, me.email), me.linkedin && link(`https://linkedin.com/in/${me.linkedin}`, 'LinkedIn'), me.github && link(`https://github.com/${me.github}`, 'GitHub'), me.pdf && link(me.pdf, 'One-page CV (PDF)'),
].filter(Boolean).map((a) => el('li', {}, a)));
const heading = (t) => el('h2', { id: 'scroll-title', textContent: t });
const pages = {
  about: () => [heading(me.name), text(me.tagline, { className: 'when' }), text(cv.about.summary)].filter(Boolean),
  job: (j) => [heading(j.company), j.roles ? text(j.time, { className: 'when' }) : null, el('ul', { className: 'roles' }, ...(j.roles || [{ title: j.role, time: j.time }]).map((r) => el('li', {}, el('span', { textContent: r.title }), el('span', { textContent: r.time })))), text(j.details), j.tags && el('ul', { className: 'tags' }, ...j.tags.map((t) => el('li', { textContent: t })))].filter(Boolean),
  edu: (e) => [heading(e.degree), text(e.time, { className: 'when' }), text(e.university), e.details && text(e.details), e.award && text(e.award)].filter(Boolean),
  project: (p) => [heading(p.title), text(p.tagline), p.link && el('p', {}, link(p.link, `Visit ${p.title}`))].filter(Boolean),
  contact: () => [heading(`Write to ${first}`), contacts()],
};

/* ================= setup ================= */
const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches || params.has('touch');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const autoLow = touch || (navigator.hardwareConcurrency || 8) <= 4, quality = { low: autoLow };
document.body.classList.toggle('is-touch', touch);

const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const SAVE = 'quest-save';
const fresh = () => ({ sword: false, sigils: [false, false, false], edu: [], projects: [], gems: [], slabs: 0, seen: {}, done: false });
// Takes only what has the expected shape, so a damaged save cannot lock anyone out.
const kind = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
const merge = (base, key) => { try { const got = JSON.parse(store.get(key) || '{}') || {}; for (const [k, v] of Object.entries(got)) if (!(k in base) || kind(v) === kind(base[k])) base[k] = v; } catch { /* unreadable: keep the defaults */ } return base; };
const save = merge(fresh(), SAVE); save.sigils = [0, 1, 2].map((i) => !!save.sigils[i]); save.slabs = clamp(save.slabs | 0, 0, 4); save.bugs = Math.max(0, save.bugs | 0);
// The CV may have changed since the last visit: finds that are no longer in it do not count.
save.gems = cv.stack.filter((n) => save.gems.includes(n)); save.projects = cv.projects.map((p) => p.title).filter((n) => save.projects.includes(n)); save.edu = save.edu.filter((i) => cv.edu[i]);
// Adds to what is stored, so a second tab left open cannot undo progress made in the first.
const persist = () => {
  const old = merge(fresh(), SAVE), out = { ...old, ...save, seen: { ...old.seen, ...save.seen }, sigils: save.sigils.map((s, i) => s || !!old.sigils[i]) };
  for (const k of ['edu', 'projects', 'gems']) out[k] = [...new Set([...old[k], ...save[k]])];
  for (const k of ['sword', 'done', 'glider']) out[k] = !!(old[k] || save[k]);
  store.set(SAVE, JSON.stringify(out));
};
const have = () => save.sigils.filter(Boolean).length;
const prefs = merge({ sound: store.get('quest-sound') !== 'off', music: 55, camera: 100, invert: false, detail: 'auto' }, 'quest-settings');
prefs.music = clamp(prefs.music, 0, 100); prefs.camera = clamp(prefs.camera, 40, 200);
if (prefs.detail !== 'auto') quality.low = prefs.detail === 'low';

const ui = new UI(audio);
audio.set(prefs.sound); audio.music(prefs.music / 100);

// If anything breaks before the island is up, say so instead of loading forever.
const broken = () => { if (!$('start').disabled || $('start').hidden) return; $('start').hidden = true; document.querySelector('.title-text').textContent = 'The island could not be raised here. The plain CV has everything in it.'; };
removeEventListener('error', window.lost); addEventListener('error', broken); addEventListener('unhandledrejection', broken);
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' }); } catch { fail(); }
function fail() { $('start').hidden = true; document.querySelectorAll('.keys, .keys-touch').forEach((k) => { k.hidden = true; }); document.querySelector('.title-text').textContent = 'This browser cannot draw the 3D island. The plain CV has everything in it.'; throw new Error('WebGL unavailable'); }

const tune = { n: 0, sum: 0, was: 0, from: 0, done: false };
let dpr = Math.min(devicePixelRatio || 1, quality.low ? 1.5 : 1.75);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = shadowType();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.2, 900);
const post = new Post(renderer, quality);
const tall = () => innerWidth / innerHeight < 0.8;
function resize() { U.uRows.value = innerHeight * dpr; renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false); post.size(Math.round(innerWidth * dpr), Math.round(innerHeight * dpr)); camera.aspect = innerWidth / innerHeight; camera.fov = tall() ? 62 : 50; camera.updateProjectionMatrix(); }
// A move to a sharper screen, or a change of zoom, sets the sharpness anew.
let ratio = devicePixelRatio; addEventListener('resize', () => { if (devicePixelRatio !== ratio) { ratio = devicePixelRatio; dpr = Math.min(ratio || 1, quality.low ? 1.5 : 1.75); tune.n = tune.sum = tune.was = 0; tune.done = false; } resize(); }); resize();

await Promise.all(['700 40px Almendra', '400 20px "Alegreya Sans"'].map((f) => document.fonts.load(f))).catch(() => {});
await wait(0.03); // let the title paint before the heavy work

const world = buildWorld(scene, cv, quality), R = world.refs;
const pref = store.get('theme-preference'), dark = pref === 'dark' || ((!pref || pref === 'system') && matchMedia('(prefers-color-scheme: dark)').matches);
world.setHour(dark ? 21.2 : 15);

/* ================= game ================= */
const game = {
  scene, camera, world, ui, audio, fx: new Particles(scene), slash: new Slash(scene), rings: new Rings(scene), rubble: new Rubble(scene), busy: true, started: false,
  trauma: 0, freeze: 0, slow: 0, hens: [], save, touch, now: 0, lock: null, get canGlide() { return !!save.glider; },
  surface(p) { return deck(p.x, p.z) > -50 && p.y > 1 ? 'wood' : p.y < 0.05 ? 'water' : p.y < 1.2 ? 'sand' : Math.hypot(p.x, p.z + 46) < 16.5 || Math.hypot(p.x, p.z - 10) < 5.4 ? 'stone' : pathDist(p.x, p.z) < 1.2 ? 'path' : 'grass'; },
  onEdge() { if (now - (this.edge || -9) > 6) { this.edge = now; ui.toast(this.hero.state === 'air' ? 'The wind carries you back' : 'The current carries you back'); } },
  onRace(won) { if (won) { ui.toast('Race condition resolved'); audio.sfx('solved'); } else if (!save.seen.race) { save.seen.race = 1; persist(); ui.toast('It came back. Fix both at nearly the same time'); } }, shake(k) { if (!calm) this.trauma = Math.min(1, this.trauma + k); }, hitStop(s) { this.freeze = s; }, slowMo(s) { if (!calm) this.slow = s; },
};
const hero = game.hero = new Hero(game), lint = game.lint = new Lint(game);
const races = RACE_SPOTS.map(([x, z]) => racePair(game, x, z));
game.bugs = [...BUG_SPOTS.map(([x, z], i) => new Bug(game, x, z, i)), ...HEISEN_SPOTS.map(([x, z]) => new Heisenbug(game, x, z)), ...races.flatMap((r) => r.bugs)];
game.hens = HEN_SPOTS.map(([x, z]) => new Hen(game, x, z));
const boss = game.boss = new Monolith(game, save.sigils[2] ? 4 : save.slabs);
hero.maxHp = hero.hp = 8 + have() * 2; const reticle = M.reticle(); scene.add(reticle);
hero.equip(save.sword); hero.place(0.5, 50.5, PI);

/* ---------- things lying about ---------- */
const gems = cv.stack.map((name, i) => { const [x, z] = GEM_SPOTS[i], m = M.gem(i); m.position.set(x, ground(x, z) + 0.75, z); m.visible = !save.gems.includes(name); scene.add(m); return { name, i, m, x, z }; });
const drops = [];
game.drop = (p, chance = 0.55) => { if (hero.hp >= hero.maxHp && Math.random() > 0.15) return; if (Math.random() > chance) return; const m = M.heartMesh(); m.position.set(p.x, ground(p.x, p.z) + 0.5, p.z); scene.add(m); drops.push({ m, t: 0 }); };

/* ---------- camera ---------- */
const cam = { clear: 1, side: 0, yaw: 0, pitch: 0.36, dist: 7.6, touchedAt: -9, look: V(), cine: null };
hero.root.updateMatrixWorld(true);
function shot(pos, look, cut = false) { cam.cine = { pos, look }; if (cut) { camera.position.copy(pos); cam.look.copy(look); } }
const frontShot = (d = 3.6, up = 1.7) => {
  const y = hero.yaw, head = V(hero.pos.x, hero.pos.y + 1.15, hero.pos.z), at = (a) => V(head.x + Math.sin(y + a) * d, hero.pos.y + up, head.z + Math.cos(y + a) * d);
  let best = null, bs = 1e9; for (const a of [0.25, -0.25, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]) { const p = at(a), s = world.clutter(head, p) + Math.abs(a) * 0.35; if (s < bs) { bs = s; best = p; } }
  shot(best, head);
};

// How far the camera arm reaches before the land would lift it more than 3 m.
function slope(a, b) {
  let was = 0;
  for (let i = 2; i <= 10; i++) { const f = i / 10, lift = (ground(lerp(a.x, b.x, f), lerp(a.z, b.z, f)) + 0.5 - lerp(a.y, b.y, f)) / f; if (lift > 3) return f - 0.1 * clamp((lift - 3) / Math.max(0.01, lift - was)); was = lift; }
  return 1;
}
function updateCamera(dt, t) {
  let pos, look, k = 9, near_ = false;
  if (!game.started) {
    const a = calm ? 0.35 : 0.35 + Math.sin(t * 0.05) * 0.35; look = V(-9 * (innerWidth / innerHeight > 1 ? 1 : 0), 6, -6); pos = V(Math.sin(a) * 66, 25 + Math.sin(t * 0.08) * (calm ? 0 : 3), 6 + Math.cos(a) * 66); if (!cam.set) { cam.set = true; camera.position.copy(pos); cam.look.copy(look); } k = 99;
  } else if (cam.cine) { pos = cam.cine.pos; look = cam.cine.look; k = 3.6; } else {
    const T = game.lock, air = hero.gliding;
    if (T && t - cam.touchedAt > 0.7) cam.yaw += clamp(angleDiff(cam.yaw, Math.atan2(hero.pos.x - T.pos.x, hero.pos.z - T.pos.z) + 0.24) * (1 - Math.exp(-4.5 * dt)), -3.2 * dt, 3.2 * dt);
    look = V(hero.pos.x, hero.pos.y + 1.25, hero.pos.z); const inArena = boss.active, d = cam.dist + (inArena ? 3 : 0) + (cam.far = damp(cam.far || 0, air ? 3.6 : T ? 0.6 : 0, 2.5, dt)), p = Math.min(1.25, cam.pitch + (inArena ? 0.12 : 0) + (cam.over = damp(cam.over || 0, inArena ? Math.max(0, 3 - boss.left) * 0.09 : 0, 2, dt))); // higher as the boss gets shorter, so the hero never hides its face
    if (T && !inArena) look.lerp(V(T.pos.x, T.pos.y + 0.8, T.pos.z), 0.3);
    if (inArena) look.lerp(V(boss.pos.x, look.y, boss.pos.z), 0.25);
    pos = V(look.x + Math.sin(cam.yaw) * Math.cos(p) * d, look.y + Math.sin(p) * d, look.z + Math.cos(cam.yaw) * Math.cos(p) * d);
    // With a building or a cliff right behind the hero, slide round to an open side.
    const at_ = (y) => V(look.x + Math.sin(y) * Math.cos(p) * d, pos.y, look.z + Math.cos(y) * Math.cos(p) * d); const open = (y) => { const q = at_(y); return Math.min(world.sight(look, q), slope(look, q)); }; let f = open(cam.yaw);
    if (f < 0.55) for (let a = 0.2; a <= 3.1; a += 0.2) { const s = cam.side || 1, hit = [s, -s].find((q) => open(cam.yaw + q * a) > 0.62); if (hit) { cam.side = hit; cam.yaw += hit * Math.min(a * (1 - Math.exp(-7 * dt)), 3.6 * dt); break; } } else cam.side = 0; cam.clear = f < cam.clear ? damp(cam.clear, f, 22, dt) : damp(cam.clear, f, 3, dt); if (cam.clear < 0.995) { near_ = true; const c = Math.max(0.06, cam.clear); pos.lerpVectors(look, pos, c); const h2 = (pos.x - look.x) ** 2 + (pos.z - look.z) ** 2; pos.y = Math.max(pos.y + (1 - c) * 0.9, look.y + Math.sqrt(Math.max(0, 7.3 - h2))); }
    // Gentle ground lifts the camera; `slope` has already ruled out the steep kind.
    for (let i = 1; i <= 4; i++) { const f = i / 4, gy = Math.max(-0.1, ground(lerp(look.x, pos.x, f), lerp(look.z, pos.z, f))) + 0.5, line = lerp(look.y, pos.y, f); if (gy > line) pos.y += (gy - line) / f; }
  }
  // Upright screens see a narrow slice, so scenes open up a little to keep both people in.
  const fov = !tall() ? 50 : cam.cine ? 70 : 62; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = damp(camera.fov, fov, 4, dt); camera.updateProjectionMatrix(); }
  camera.position.lerp(pos, 1 - Math.exp(-(near_ ? (cam.clear < 0.6 ? 30 : 18) : k) * dt));
  // Smoothing can cut a corner through a wall: step back out towards the hero.
  if (game.started && !cam.cine && world.inside(camera.position)) { const o = V(hero.pos.x, hero.pos.y + 1.25, hero.pos.z), P = camera.position; P.lerpVectors(o, P, Math.max(0.06, world.sight(o, P))); P.y = Math.max(P.y, o.y + Math.sqrt(Math.max(0, 7.3 - (P.x - o.x) ** 2 - (P.z - o.z) ** 2))); }
  game.trauma = Math.max(0, game.trauma - dt * 1.8); const s = game.trauma ** 2 * 0.35;
  const jx = (Math.random() - 0.5) * s, jy = (Math.random() - 0.5) * s; camera.position.x += jx; camera.position.y += jy; if (game.started && !cam.cine) { const P = camera.position; world.expel(P); P.y = Math.max(P.y, ground(P.x, P.z) + 0.3); }
  // The view shifts with the shake instead of turning to follow it.
  cam.look.lerp(look, 1 - Math.exp(-(k + 3) * dt)); camera.lookAt(cam.look.x + jx, cam.look.y + jy, cam.look.z); if (s) camera.rotateZ((Math.random() - 0.5) * s * 0.12);
}

/* ---------- input ---------- */
const keys = new Set(), stick = { x: 0, y: 0 };
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
// Walking goes by where a key sits, everything else by the letter printed on it, so other keyboards work too.
const ACTS = ['KeyE', 'KeyK', 'KeyO', 'KeyM', 'KeyJ', 'KeyN'];
const named = (e) => { const k = `Key${String(e.key).toUpperCase()}`; return !MOVE[e.code] && ACTS.includes(k) ? k : e.code; };
const caps = { W: 'W', A: 'A', S: 'S', D: 'D', Q: 'Q', Z: 'Z', C: 'C' };
navigator.keyboard?.getLayoutMap?.().then((m) => { for (const k in caps) { const v = m.get(`Key${k}`); if (/^[a-z]$/.test(v)) caps[k] = v.toUpperCase(); } document.querySelectorAll('[data-k]').forEach((e) => { e.textContent = caps[e.dataset.k]; }); }).catch(() => {});
addEventListener('keydown', (e) => {
  if (!game.started || ui.modal || e.metaKey || e.ctrlKey || e.altKey) return;
  const c = named(e), onButton = /^(BUTTON|A)$/.test(document.activeElement?.tagName) && document.activeElement.id !== 'say-next';
  if (ui.talking) { if (['Space', 'Enter', 'KeyE', 'Escape'].includes(c)) { e.preventDefault(); if (!e.repeat) ui.advance(); } return; }
  if (onButton && (c === 'Space' || c === 'Enter')) return;
  if (MOVE[c] || c === 'Space') e.preventDefault();
  if (e.repeat) return; keys.add(e.code); ui.key = 'E';
  if (c === 'Space') hero.attack(); if (c === 'KeyQ') toggleLock(); if (c === 'ShiftLeft' || c === 'ShiftRight' || c === 'KeyK') doRoll(); if (c === 'KeyE' || c === 'Enter') act();
  if (c === 'KeyO') openMenu('settings'); if (c === 'KeyM') openMenu('map'); if (c === 'KeyJ') openMenu('journal'); if (c === 'KeyN') skipTime();
});
// A Mac sends no keyup for keys let go while Cmd is down, so Cmd lets go of everything.
addEventListener('keyup', (e) => { if (e.key === 'Meta') keys.clear(); else keys.delete(e.code); }); addEventListener('blur', () => { keys.clear(); letGo(); drag = null; holdBtn = false; });
function doRoll() { if (!game.busy) { const m = moveVec(); if (Math.hypot(m.x, m.z) > 0.2) hero.yaw = Math.atan2(m.x, m.z); hero.roll(); } }

let drag = null, holdPad = false, holdBtn = false; const view = $('view');
view.addEventListener('contextmenu', (e) => e.preventDefault());
const look_ = (dx, dy) => { const s = prefs.camera / 100; cam.yaw -= dx * s; cam.pitch = clamp(cam.pitch + dy * s * (prefs.invert ? -1 : 1), 0.06, 1.25); cam.touchedAt = now; };
view.addEventListener('pointerdown', (e) => { if (!game.started || drag) return; if (e.button === 1 || e.button === 2) { e.preventDefault(); toggleLock(); return; } document.activeElement?.blur?.(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, at: now, mouse: e.pointerType !== 'touch' }; view.setPointerCapture(e.pointerId); });
view.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy); if (drag.moved > 5) { const k = e.pointerType === 'touch' ? 0.0075 : 0.005; if (drag.mouse && !keys.has('Space')) hero.charge = 0; look_(dx * k, dy * k * 0.7); } });
const endDrag = (e) => { if (!drag || e.pointerId !== drag.id) return; if (e.type === 'pointerup' && drag.moved < 6 && e.pointerType !== 'touch') { if (!game.busy && hero.charge < 0.6) { hero.charge = 0; hero.attack(); } } drag = null; };
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(n, endDrag);
view.addEventListener('wheel', (e) => { e.preventDefault(); cam.dist = clamp(cam.dist * (1 + e.deltaY * 0.001), 4, 15); }, { passive: false });

const pad = $('stick'), nub = pad.firstElementChild; let padId = null;
const setStick = (e) => { const r = pad.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / 46, y = (e.clientY - r.top - r.height / 2) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; nub.style.transform = `translate(${x * 36}px, ${y * 36}px)`; };
pad.addEventListener('pointerdown', (e) => { if (padId != null) return; padId = e.pointerId; pad.setPointerCapture(padId); setStick(e); }); pad.addEventListener('pointermove', (e) => { if (e.pointerId === padId) setStick(e); });
const letGo = () => { padId = null; stick.x = stick.y = 0; nub.style.transform = ''; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, (e) => { if (e.pointerId === padId) letGo(); });
$('t-attack').addEventListener('pointerdown', () => { holdBtn = true; if (!game.busy) hero.attack(); }); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) $('t-attack').addEventListener(n, () => { holdBtn = false; }); $('t-lock').addEventListener('pointerdown', () => toggleLock()); $('t-roll').addEventListener('pointerdown', doRoll); $('t-act').addEventListener('click', () => act());

// Turns a gamepad into a keyboard for the title, the scrolls and the menu.
function padPages(p) {
  const top = ['scroll', 'menu'].map($).find((d) => d.open) || $('title');
  if (p.b && top.close) return top.close();
  if (p.tab && top.id === 'menu') { const T = ['map', 'journal', 'settings'], i = T.findIndex((t) => !$(`page-${t}`).hidden); ui.tab(T[(i + p.tab + 3) % 3]); return $('menu-close').focus({ focusVisible: true }); }
  const items = [...top.querySelectorAll('button, a, input, select')].filter((e) => !e.disabled && e.tabIndex >= 0 && e.offsetParent), i = items.indexOf(document.activeElement), on = items[i];
  if (p.a) { if (on && on.tagName !== 'SELECT') on.click(); else items[0]?.focus({ focusVisible: true }); return; }
  if (p.x && on && (on.type === 'range' || on.tagName === 'SELECT')) {
    if (on.type === 'range') { if (p.x > 0) on.stepUp(); else on.stepDown(); } else on.selectedIndex = clamp(on.selectedIndex + p.x, 0, on.options.length - 1);
    on.dispatchEvent(new Event('input', { bubbles: true })); on.dispatchEvent(new Event('change', { bubbles: true })); return;
  }
  const go = p.x || p.y; if (go && items.length) items[i < 0 ? 0 : (i + go + items.length) % items.length].focus({ focusVisible: true });
  if (p.scroll) (top.querySelector('.scroll-body') || [...top.querySelectorAll('[role=tabpanel]')].find((e) => !e.hidden))?.scrollBy(0, p.scroll);
}

const padWas = {};
function gamepad(dt) {
  const g = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard'); if (!g) { holdPad = false; return { x: 0, y: 0 }; }
  const hit = (i) => { const d = g.buttons[i]?.pressed, r = d && !padWas[i]; padWas[i] = d; return r; }, dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
  const a = hit(0), b = hit(1), x = hit(2), lb = hit(4), l = [lb, hit(6), hit(11)].some(Boolean), start_ = hit(9), rb = hit(5), up = hit(12), down = hit(13), left = hit(14), right = hit(15); holdPad = !!g.buttons[2]?.pressed;
  if ([a, b, x, l, start_, up, down, left, right].some(Boolean)) ui.key = 'A';
  if (ui.modal || !game.started) padPages({ a, b: b || start_, tab: rb - lb, x: right - left, y: down - up, scroll: dz(g.axes[3]) * 900 * dt }); else { if (ui.talking) { if (a || b || x) ui.advance(); } else { if (a) act() || doRoll(); if (x && !game.busy) hero.attack(); if (b) doRoll(); if (l) toggleLock(); if (start_) openMenu('map'); } }
  const rx = dz(g.axes[2]), ry = dz(g.axes[3]); if ((rx || ry) && !ui.modal) look_(rx * 2.7 * dt, ry * 1.8 * dt);
  const held = (i) => +!!g.buttons[i]?.pressed; return { x: dz(g.axes[0]) + held(15) - held(14), y: dz(g.axes[1]) + held(13) - held(12) };
}
let gp = { x: 0, y: 0 };
function moveVec() {
  let x = stick.x + gp.x, y = stick.y + gp.y; for (const k of keys) if (MOVE[k]) { x += MOVE[k][0]; y += MOVE[k][1]; }
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw); return { x: x * c + y * s, z: -x * s + y * c, side: x };
}

/* ---------- combat ---------- */
const live = () => [...game.bugs.filter((b) => !b.dead && !b.hidden && b.root.visible), ...game.hens.filter((h) => !h.flock), ...(boss.state === 'done' ? [] : [boss])];
game.nearestTarget = (p, reach, yaw) => { let best = null, bd = reach; for (const e of live()) { if (e instanceof Hen) continue; const d = e.pos.distanceTo(p) - e.r; if (d < bd && Math.abs(angleDiff(yaw, Math.atan2(e.pos.x - p.x, e.pos.z - p.z))) < 1.5) { bd = d; best = e.pos; } } return best; };
game.setLock = (e) => { if (e === game.lock) return; game.lock = e; $('t-lock').classList.toggle('on', !!e); if (e) { audio.sfx('lock'); hero.mdir = hero.yaw; } };
function pick(reach) { let best = null, bs = 1e9; const f = cam.yaw + PI; for (const e of live()) { if (e instanceof Hen) continue; const d = e.pos.distanceTo(hero.pos); if (d > reach) continue; const s = d + Math.abs(angleDiff(f, Math.atan2(e.pos.x - hero.pos.x, e.pos.z - hero.pos.z))) * 5; if (s < bs) { bs = s; best = e; } } return best; }
function toggleLock() { if (game.busy || !game.started || ui.modal) return; if (game.lock) return game.setLock(null); if (!save.sword) return; const e = pick(16); if (e) game.setLock(e); else audio.sfx('no'); }
function updateLock(t) {
  const e = game.lock; if (e && (e.dead || e.hidden || e.state === 'done' || e.pos.distanceTo(hero.pos) > 18 || hero.state === 'down' || hero.state === 'swim' || hero.state === 'air')) game.setLock(hero.state === 'down' || hero.state === 'swim' || hero.state === 'air' ? null : pick(8));
  const l = game.lock; reticle.visible = !!l && !game.busy; if (l) { const big = l === boss, half = boss.left * 0.47, s = big ? (Math.hypot(1.25, half) + 0.2) / 0.36 : 1.5; reticle.material.map = big ? reticle.userData.wide : reticle.userData.map; reticle.position.set(l.pos.x, l.pos.y + (big ? half : 0.45), l.pos.z); reticle.scale.setScalar(s * (1 + Math.sin(t * 7) * (big ? 0.025 : 0.06))); reticle.material.rotation = t * (big ? 0.4 : 0.8); }
}
function updateCharge(dt) {
  const held = keys.has('Space') || holdPad || holdBtn || (drag?.mouse && drag.moved < 6 && now - drag.at > 0.16);
  if (held && hero.armed && hero.state === 'free' && !game.busy) { const was = hero.charge; hero.charge += dt; if (was < 0.6 && hero.charge >= 0.6) { audio.sfx('charge'); game.rings.add(hero.pos, { color: 0xbff4ff, to: 1.6, time: 0.3, y: 0.7 }); } if (hero.charge > 0.25 && Math.random() < dt * 40) game.fx.emit(V(hero.pos.x, hero.pos.y + 0.7, hero.pos.z), { n: 1, color: hero.charge > 0.6 ? 0xffffff : 0x9fe8f5, speed: 1.4, up: 1, gravity: -1, size: 0.07, life: 0.4, spread: 0.5 }); }
  else if (!held && hero.charge) hero.release(); else if (hero.state !== 'free') hero.charge = 0;
}
// With the whole stack collected, a sword swung at full health throws light.
const shots = [], shotGeo = new THREE.RingGeometry(0.55, 0.95, 28, 1, PI * 0.15, PI * 0.7).rotateX(-PI / 2);
function throwLight() { const m = new THREE.Mesh(shotGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 2.6, 2.8), transparent: true, side: THREE.DoubleSide, depthWrite: false })), y = hero.yaw; m.position.set(hero.pos.x + Math.sin(y), hero.pos.y + 0.85, hero.pos.z + Math.cos(y)); m.rotation.set(0.8, y + PI, 0, 'YXZ'); scene.add(m); shots.push({ m, y, t: 0, hit: new Set() }); audio.sfx('spin'); }
function updateShots(dt) { for (const s of shots) { s.t += dt; s.m.position.x += Math.sin(s.y) * 16 * dt; s.m.position.z += Math.cos(s.y) * 16 * dt; s.m.position.y = damp(s.m.position.y, ground(s.m.position.x, s.m.position.z) + 0.85, 12, dt); s.m.material.opacity = 1 - smooth(0.5, 0.8, s.t); s.m.scale.setScalar(1 + s.t * 0.9); game.fx.emit(s.m.position, { n: 2, color: [0x9ff0ff, 0xffffff], speed: 0.9, up: 0.4, size: 0.16, life: 0.55, gravity: 0.8, spread: 0.7, glow: 1.8 }); for (const e of live()) if (!(e instanceof Hen) && !s.hit.has(e) && Math.hypot(e.pos.x - s.m.position.x, e.pos.z - s.m.position.z) < e.r + 0.8) { s.hit.add(e); e.hit(s.m.position, 1); } if (s.t > 0.8) { scene.remove(s.m); s.m.material.dispose(); s.done = true; } } for (let i = shots.length; i--;) if (shots[i].done) shots.splice(i, 1); }
game.strike = (spin, big) => {
  const reach = big ? 3.1 : 1.95; if (!spin && hero.hp === hero.maxHp && save.gems.length >= cv.stack.length) throwLight();
  const p = hero.pos, inside = (x, z, r = 0) => { const d = Math.hypot(x - p.x, z - p.z); return d < 0.9 + r || spin || Math.abs(angleDiff(hero.yaw, Math.atan2(x - p.x, z - p.z))) < 1.3; };
  for (const e of live()) if (Math.hypot(e.pos.x - p.x, e.pos.z - p.z) < reach + e.r && Math.abs(e.pos.y - p.y) < 2 && inside(e.pos.x, e.pos.z, e.r)) e.hit(p, big ? 2 : 1);
  for (const o of R.pots) if (o.alive && Math.hypot(o.x - p.x, o.z - p.z) < reach + 0.25 && inside(o.x, o.z)) { o.alive = false; o.mesh.visible = false; o.col.off = true; audio.sfx('pot'); game.fx.emit(V(o.x, o.mesh.position.y + 0.4, o.z), { n: 16, color: [0xb5643c, 0xd98855, 0xf6ead0], speed: 3.5, up: 3.5, size: 0.17 }); game.rubble.burst(o.mesh.position, { n: 11, speed: 2.6, up: 4.2, size: 0.3, out: 0.18, color: [0xb5643c, 0xc9764a, 0x8f4a2c], flat: 0.32 }); game.drop(o.mesh.position, 0.8); }
  R.crystals.forEach((c, i) => { if (Math.hypot(c.position.x - p.x, c.position.z - p.z) < 2.6 && inside(c.position.x, c.position.z)) strikeCrystal(i); });
  if (Math.hypot(R.bell.position.x - p.x, R.bell.position.z - p.z) < 2.8 && inside(R.bell.position.x, R.bell.position.z)) ringBell();
  const cut = world.grass.cut(p.x, p.z, reach, inside);
  if (cut.length) { audio.sfx('cut'); cut.slice(0, 14).forEach((c) => game.fx.emit(V(c[0], c[1] + 0.3, c[2]), { n: 2, color: [0x9ccc58, 0x6fae48, 0xcfe88a], speed: 2, up: 2.4, size: 0.1, life: 0.6, gravity: 6 })); if (Math.random() < 0.12) game.drop(V(p.x + Math.sin(hero.yaw) * 1.4, 0, p.z + Math.cos(hero.yaw) * 1.4)); }
};
game.onBug = (b) => { if (b instanceof Heisenbug) ui.toast('Heisenbug fixed. Watch one too long and it vanishes'); save.bugs = (save.bugs || 0) + 1; persist(); if (save.bugs === 1) ui.toast('Bug fixed'); else if (save.bugs % 5 === 0) ui.toast(`${save.bugs} bugs fixed`); };
let henHits = 0;
game.onHen = () => { if (++henHits < 5) return; henHits = 0; ui.toast('The hens have opened an incident'); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, h = new Hen(game, hero.pos.x + Math.cos(a) * 11, hero.pos.z + Math.sin(a) * 11, true); h.pos.y = hero.pos.y + 3; h.life = 6 + Math.random() * 2; game.hens.push(h); } audio.sfx('cluck'); };
game.onDown = async () => {
  game.busy = true; game.setLock(null); audio.sfx('down'); await wait(1.3); await fade(true); const arena = Math.hypot(hero.pos.x, hero.pos.z + 45) < 20;
  hero.hp = hero.maxHp; ui.hearts(hero.hp, hero.maxHp); hero.state = 'free'; for (const h of game.hens) if (h.flock) h.life = 0; if (arena) teleport(0, -27.5, PI); else teleport(hero.safe.x, hero.safe.z, hero.yaw);
  hero.grace = 2.5; await wait(0.3); await fade(false); game.busy = false; ui.toast('Rolled back to the last good state');
};

/* ---------- quest helpers ---------- */
const fade = async (on) => { $('fade').classList.toggle('on', on); await wait(0.38); };
function teleport(x, z, yaw) {
  game.setLock(null); hero.place(x, z, yaw); game.landed = hero.pos.clone(); // left in peace until the first steps
  // Nobody lands beside a bug: the ones that wandered close go back to their own spot.
  for (const b of game.bugs) if (!b.dead && !b.twin && !b.hidden && b.pos.distanceTo(hero.pos) < 12) { b.pos.copy(b.home); b.lunge = 0; b.cool = 1; }
  cam.yaw = yaw + PI; cam.pitch = 0.36; cam.cine = null; const c = Math.cos(0.36) * cam.dist; camera.position.set(x + Math.sin(cam.yaw) * c, hero.pos.y + 4, z + Math.cos(cam.yaw) * c); cam.look.set(x, hero.pos.y + 1.2, z); lint.pos.set(x, hero.pos.y + 2, z); }
let talker = null; // whoever is speaking, while a conversation is on
async function scene_(fn) { if (game.busy) return; game.busy = true; hero.charge = 0; document.body.classList.add('is-busy'); keys.clear(); try { await fn(); } finally { cam.cine = null; talker = null; hero.lookAt = null; lint.perch = null; hero.hold(null); game.busy = false; document.body.classList.remove('is-busy'); refresh(); } }
// Rewards must never be lost: if a page is open, their scene waits for it to close.
async function reward(fn) { while (game.busy || ui.modal || hero.state === 'down') await wait(0.1); return scene_(fn); }
const face = (p) => { hero.yaw = Math.atan2(p.x - hero.pos.x, p.z - hero.pos.z); hero.lookAt = p; };
function talkShot(p) { talker = p; const a = Math.atan2(p.x - hero.pos.x, p.z - hero.pos.z), mx = (p.x + hero.pos.x) / 2, mz = (p.z + hero.pos.z) / 2; let s = 1; const R_ = tall() ? 5.5 : 4.6; const side = (k) => V(mx + Math.sin(a + k * 1.9) * R_, 0, mz + Math.cos(a + k * 1.9) * R_); const m = V(mx, hero.pos.y + 1, mz), cost = (k) => side(k).distanceTo(camera.position) * 0.08 + world.clutter(m, side(k).setY(hero.pos.y + 1.5)) * 2; if (cost(1) > cost(-1)) s = -1; const q = side(s); q.y = Math.max(ground(q.x, q.z), hero.pos.y) + 2.1; shot(q, V(mx, hero.pos.y + 0.75, mz)); lint.perch = V(hero.pos.x - Math.sin(a) * 1.0, hero.pos.y + 1.6, hero.pos.z - Math.cos(a) * 1.0); }
async function receive(mesh, lines, sound = 'item') { talker = null; hero.yaw = cam.yaw; frontShot(); lint.perch = V(hero.pos.x + Math.cos(hero.yaw) * 1.1 - Math.sin(hero.yaw) * 0.6, hero.pos.y + 1.75, hero.pos.z - Math.sin(hero.yaw) * 1.1 - Math.cos(hero.yaw) * 0.6); await wait(0.35); hero.hold(mesh); audio.sfx(sound); audio.duck(2); game.fx.emit(V(hero.pos.x, hero.pos.y + 2, hero.pos.z), { n: 26, color: [0xfff3c4, 0xffffff, 0xf2bd45], speed: 2.6, up: 2, size: 0.1, life: 1.1, gravity: 1.5 }); await wait(0.9); await ui.say('', lines); }

const HINTS = [`The Temple of Proof stands in the west woods`, 'The Signal Lighthouse stands on the east cape', 'The Citadel stands up the hill to the north'];
// Once the hero arrives, the goal says what to do there.
const TASKS = [() => 'Read the inscription, then strike the three crystals in order', () => (relay.on ? 'Run through the glowing rings before the signal fades' : 'Ring the bell, then carry the signal through the four rings'), () => (boss.state === 'done' ? 'The Monolith has fallen' : boss.active ? 'Dodge the slam, then strike while it is stunned' : 'Step onto the terrace and face the Monolith')];
const open_ = (i) => i < cv.quests.length && !save.sigils[i];
const here = () => [0, 1, 2].find((i) => { const [x, z, r] = [[R.inscription.position.x, R.inscription.position.z, 15], [R.bell.position.x, R.bell.position.z, relay.on ? 60 : 13], [0, -40, 19]][i]; return open_(i) && (sigils[i].m.visible || Math.hypot(hero.pos.x - x, hero.pos.z - z) < r); });
const task = (i) => (i !== here() ? HINTS[i] : sigils[i].m.visible ? `Take the sigil at the ${CHAPTERS[i].name.replace(/^The /, '')}` : TASKS[i]());
let told = ''; const tell = () => { const t = goal().t; if (t !== told) ui.objective(told = t); };
const CHAPTERS = cv.quests.map((q, i) => ({ q, i, place: [PLACES.temple, PLACES.lighthouse, PLACES.citadel][i], entry: [[-47.6, -14.4, -2.35], [26, 8, 1.6], [0, -29, PI]][i], name: ['Temple of Proof', 'Signal Lighthouse', 'The Citadel'][i] }));
function goal() {
  if (!save.sword) return { p: R.sage.position, t: 'Speak with the elder on the hill' };
  if (save.done) return { p: null, t: 'Quest complete. Explore, or read the journal' };
  if (have() === cv.quests.length) return { p: R.sanctum.position, t: 'Bring the sigils to the sanctum in the village' };
  const i = here() ?? [0, 1, 2].find(open_); return { p: [R.inscription.position, relay.on ? R.relays[relay.i]?.position || R.lighthouse.position : R.bell.position, V(0, 10, -40)][i], t: task(i), i };
}
function refresh() { ui.sigils(save.sigils); ui.gems(save.gems.length, cv.stack.length); tell(); R.sanctum.userData.locks.forEach((l, i) => { l.material.color.set(save.sigils[i] ? M.SIGILS[i].color : 0x56646b); l.material.emissive.set(save.sigils[i] ? M.SIGILS[i].color : 0); }); }

/* ---------- sigils ---------- */
const sigils = CHAPTERS.map((c, i) => {
  const [x, z] = [[-51.8, -17.8], [58.8, -2], [0, -45]][i], m = new THREE.Group(), s = M.sigil(i); s.position.copy(s.userData.offset); m.add(s); m.position.set(x, ground(x, z) + 1.3, z); m.visible = false; const b = beam(M.SIGILS[i].color); b.position.set(x, ground(x, z), z); b.visible = false; scene.add(m, b); return { m, b, x, z, y: m.position.y, i };
});
function reveal(i) { const s = sigils[i], k = `solved${i}`; s.m.visible = s.b.visible = true; if (!save.seen[k]) { save.seen[k] = 1; persist(); } }
async function takeSigil(i) {
  await scene_(async () => {
    const s = sigils[i], c = CHAPTERS[i]; s.m.visible = s.b.visible = false; save.sigils[i] = true; persist(); ui.sigils(save.sigils);
    const held = new THREE.Group(), g = M.sigil(i); g.position.copy(g.userData.offset); held.add(g);
    hero.maxHp += 2; hero.heal(99);
    await receive(held, [`You found the ${M.SIGILS[i].name}! It remembers ${first}'s years at ${c.q.company}.`, 'It also brought you one more heart.']);
    await ui.scroll(pages.job(c.q)); hero.hold(null); lint.perch = null;
    const n = have(); await ui.say('Lint', n === cv.quests.length ? ['That makes all three. The sanctum in the village should open now.'] : [`${n} of ${cv.quests.length}. ${HINTS[save.sigils.findIndex((v) => !v)]}. I'll lead the way.`, ...(save.glider ? [] : ['If you like high places, the miller by the windmill sews sailcloth.'])]);
  });
}

// A round burst of light, and a trail of sparks that arcs from one place to another.
const flash = (p, color, o = {}) => game.fx.emit(p, { n: 40, color: [color, 0xffffff], speed: 4.5, up: 2.2, size: 0.2, life: 1, gravity: 3, spread: 0.2, ball: true, glow: 1.8, ...o });
const stream = (a, b, color, s = 0.9) => tween(s, (k) => { const p = a.clone().lerp(b, k); p.y += Math.sin(k * PI) * 2.2; game.fx.emit(p, { n: 4, color: [color, 0xffffff], speed: 0.5, up: 0.2, size: 0.24, life: 0.7, gravity: 0.6, spread: 0.12, glow: 1.8 }); });

/* Temple of Proof: strike the quantifiers in the order of an argument. */
let proof = [], wrong = false;
function strikeCrystal(i) {
  if (save.sigils[0] || sigils[0].m.visible || wrong || proof.includes(i)) return;
  R.crystals[i].userData.lit(true); audio.sfx('chime', proof.length); game.rings.add(R.crystals[i].position, { color: 0x8ff0c4, to: 3, time: 0.5 }); proof.push(i);
  if (proof[proof.length - 1] !== proof.length - 1) { wrong = true; setTimeout(() => { audio.sfx('no'); proof = []; wrong = false; R.crystals.forEach((c) => c.userData.lit(false)); ui.toast('The argument does not hold'); }, 450); return; }
  if (proof.length < 3) return;
  setTimeout(() => reward(async () => {
    audio.sfx('solved'); await wait(0.5); shot(V(-46.5, ground(-46.5, -12.5) + 4.2, -12.5), V(-56, 6, -22)); await wait(0.8);
    // The three crystals prove it together, and the door gives way in a cloud of old dust.
    const step_ = V(-54.3, ground(-54.3, -20.3) + 0.5, -20.3), door = V(-54.6, step_.y + 2, -20.6);
    await Promise.all(R.crystals.map(async (c, i) => { await wait(i * 0.16); audio.sfx('chime', i); const p = c.position.clone().setY(c.position.y + 1.75); flash(p, 0x8ff0c4, { n: 18, speed: 3 }); await stream(p, door, 0x8ff0c4); }));
    flash(door, 0x8ff0c4, { n: 60, speed: 6 }); audio.sfx('door'); game.shake(0.3);
    await tween(1.4, (k) => { world.openTemple(k); if (k < 0.9) game.fx.emit(step_, { n: 2, color: [0xe6dcc2, 0xcfc4a6], speed: 1.8, up: 0.7, size: 0.5, life: 1, gravity: 0.3, spread: 1.1 }); }); reveal(0); audio.sfx('chime', 3); await wait(1.2);
  }), 500);
}

/* Signal Lighthouse: carry the signal through four relays before it fades. */
const relay = { on: false, i: 0, left: 0 }, WINDOW = 4.2;
function ringBell() {
  R.bell.userData.ring = 0.5; audio.sfx('bell'); game.rings.add(R.bell.position, { color: 0x4fc3ff, to: 5, time: 0.8 }); if (save.sigils[1] || sigils[1].m.visible) return;
  relay.on = true; relay.i = 0; relay.left = WINDOW; R.relays.forEach((r, i) => r.userData.state(i ? 0 : 1)); if (!save.seen.relay) { save.seen.relay = 1; persist(); ui.toast('Carry the signal through the four rings'); }
}
function updateRelay(dt, t) {
  R.relays.forEach((r, i) => { r.userData.ring.rotation.z = t * 0.8; if (relay.on && i === relay.i) r.userData.ring.scale.setScalar(1 + Math.sin(t * 8) * 0.06); else r.userData.ring.scale.setScalar(1); });
  if (!relay.on) return; if (!game.busy) relay.left -= dt; ui.bar('signal', relay.left / WINDOW);
  const r = R.relays[relay.i];
  if (Math.hypot(r.position.x - hero.pos.x, r.position.z - hero.pos.z) < 1.5) {
    r.userData.state(2); audio.sfx('chime', relay.i); game.fx.emit(V(hero.pos.x, hero.pos.y + 1, hero.pos.z), { n: 16, color: [0x9fe3ff, 0xffffff], speed: 4 }); relay.i++; relay.left = WINDOW;
    if (relay.i < 4) R.relays[relay.i].userData.state(1); else { relay.on = false; ui.bar('signal', null); lightUp(); }
  } else if (relay.left <= 0) { relay.on = false; ui.bar('signal', null); audio.sfx('no'); R.relays.forEach((x) => x.userData.state(0)); ui.toast('The signal timed out. Strike the bell to retry'); }
}
const lightUp = () => reward(async () => { audio.sfx('solved'); const a = V(48, ground(48, 12) + 5, 14); shot(a, V(65, 11, -2)); await wait(0.8);
  // The signal runs ring by ring to the lantern.
  const spots = [...R.relays.map((p) => p.position.clone().setY(p.position.y + 1.4)), R.lighthouse.position.clone().setY(R.lighthouse.position.y + 13.6)];
  for (let i = 0; i < 4; i++) { audio.sfx('chime', i); flash(spots[i], 0x4fc3ff, { n: 24, speed: 3 }); await stream(spots[i], spots[i + 1], 0x4fc3ff, i === 3 ? 0.7 : 0.32); }
  audio.sfx('bell'); world.lightLighthouse(); game.shake(0.2); flash(spots[4], 0xffd373, { n: 90, speed: 9, size: 0.42, life: 1.3 }); game.rings.add(spots[4], { color: 0xffe9a8, to: 9, time: 0.8, y: 0 }); await wait(1.3); reveal(1); audio.sfx('chime', 3); await wait(1.0); });

/* The Citadel */
game.onWake = () => { audio.mood('boss'); ui.bar('boss', boss.left / 4); if (!save.seen.boss) { save.seen.boss = 1; persist(); ui.card('The Monolith', 'One big block. Four services inside'); ui.toast('Dodge the slam, then strike while it is stunned'); } else ui.card(); };
game.onLeash = () => { audio.mood('field'); ui.bar('boss', null); };
game.onSlab = (n) => { save.slabs = n; persist(); ui.bar('boss', boss.left / 4); ui.toast(['First service extracted', 'Second service extracted', 'Third service extracted', 'The Monolith is no more'][n - 1], M.SERVICES[n - 1]); };
game.onBoss = () => { audio.mood('field'); ui.bar('boss', null); reward(async () => { audio.sfx('solved'); shot(V(0, ground(0, -34) + 8, tall() ? -21 : -27), V(0, 9, -47)); await wait(0.7);
  // Each service answers from its own pedestal, then the sigil appears.
  for (const [i, p] of R.pedestals.entries()) { const at = tall() ? V((i - 1.5) * 1.9, p.position.y + 3 + (i % 2) * 1.2, -45) : V(p.position.x, p.position.y + 2, p.position.z); // upright screens are too narrow for the pedestals
    flash(at, M.SERVICES[i]); audio.sfx('chime', i); await wait(0.28); }
  await wait(0.3); reveal(2); audio.sfx('chime', 3); await wait(1.3); }); };

const tween = (s, f) => new Promise((r) => { const t0 = performance.now(); const go = () => { const k = Math.min(1, (performance.now() - t0) / 1000 / s); f(smooth(0, 1, k)); k < 1 ? setTimeout(go, 16) : r(); }; go(); });

/* ---------- things to talk to, read and open ---------- */
const stand = (m) => m.position;
const npc = (m, name, lines) => ({ p: stand(m), r: 2.5, label: `Talk to ${name}`, run: async () => { face(m.position); talkShot(m.position); await ui.say(name[0].toUpperCase() + name.slice(1), typeof lines === 'function' ? lines() : lines); } });
const things = [
  { p: R.sage.position, r: 2.8, label: 'Talk to the elder', run: async () => {
    face(R.sage.position); talkShot(R.sage.position);
    if (save.sword) { await ui.say('The elder', [save.done ? `You have walked the whole road. If you liked it, ${first}'s postbox is in the village.` : `${goal().t}. If you lose the path, follow Lint. It floats ahead.`]); await ui.scroll(pages.about()); return; }
    await ui.say('The elder', [`Ah, a visitor. This island is the career of ${me.name}, ${me.tagline}.`, 'Let me read you how the story starts.']);
    await ui.scroll(pages.about());
    await ui.say('The elder', ['Three places shaped that road, and each one keeps a sigil. Bring all three to the sanctum in the village.', 'There are bugs about, and it is unwise to go out without tools. Take this.']);
    const s = M.sword(); s.scale.setScalar(1.15); s.position.y = 0; const g = new THREE.Group(); s.position.y = -0.35; g.add(s); save.sword = true; persist();
    await receive(g, ['You got the Debugger! ' + (touch ? 'Tap Swing' : 'Press Space or click') + ' to use it. Swing three times for a spin, or hold and let go for a bigger one.']); hero.hold(null); hero.equip(true);
    await ui.say('Lint', [touch ? 'Tap Target near a bug and I will hold on to it. Your shield stays up while I do.' : `Press ${caps.Q} near a bug and I will hold on to it. Your shield stays up while I do.`, `${HINTS[0]}. I'll float in that direction whenever you lose the path.`, touch ? 'Open the map to travel anywhere at once.' : 'Press M for the map if you would rather travel at once, or J for the journal.']);
  } },
  ...R.steles.map((m, i) => cv.edu[i] && ({ p: stand(m), r: 2.4, label: 'Read the stone', run: async () => { face(m.position); audio.sfx('chime', i); await ui.scroll(pages.edu(cv.edu[i])); if (!save.edu.includes(i)) { save.edu.push(i); persist(); ui.toast(`Learned: ${cv.edu[i].degree}`); } } })).filter(Boolean),
  { p: stand(R.inscription), r: 2.4, label: 'Read the inscription', run: async () => { face(R.inscription.position); await ui.say('Inscription', save.sigils[0] ? ['Quod erat demonstrandum.'] : ['Three crystals make one argument. Strike them in the order it is spoken:', '“For all of these, there exists one; therefore the door opens.”']); } },
  { p: stand(R.bell), r: 2.6, label: 'Ring the bell', run: async () => { ringBell(); }, quick: true },
  { p: stand(R.postbox), r: 2.3, label: 'Open the postbox', run: async () => { face(R.postbox.position); audio.sfx('ok'); await ui.scroll(pages.contact()); } },
  npc(R.villagers[0], 'the gardener', () => [save.done ? 'You opened the sanctum! The whole village saw the light.' : save.sigils[2] ? 'Four small services now, where one big block used to stomp about. My flowers are grateful.' : world.night ? 'Up late? The fireflies are worth it.' : 'Mind the hens. They look harmless, and they keep excellent logs.', save.gems.length < cv.stack.length ? `Somebody dropped ${cv.stack.length} gems around the island, one for each tool in ${first}'s stack. You have ${save.gems.length}.` : `All ${cv.stack.length} stack gems! They suit you.`]),
  npc(R.villagers[1], 'the carter', () => save.projects.includes('Pulse') ? ['So you found the gadget in my shed!', 'I park by ear now. The wall has stopped complaining.'] : ['I can never tell how far my cart is from the shed wall.', 'Then somebody hung a gadget in there that beeps faster the closer you get. Go on, walk in and listen.']),
  { p: R.villagers[2].position, r: 2.5, label: 'Talk to the miller', run: async () => {
    const m = R.villagers[2]; face(m.position); talkShot(m.position);
    if (!save.glider) {
      await ui.say('The miller', ['New sails for the mill, and one left over. You look light enough.']); const g = new THREE.Group(), s = M.glider(); s.scale.setScalar(0.75); s.position.y = -0.1; g.add(s); save.glider = true; persist();
      await receive(g, ['You got the Sailcloth! Run off any high place and it opens by itself. ' + (touch ? 'Roll' : 'Shift') + ' folds it.']); hero.hold(null); face(m.position); talkShot(m.position);
      await ui.say('The miller', ['The edge of the Citadel terrace is the best spot. From there you can reach the village without touching the ground.']);
    }
    if (save.projects.includes('v2c-any')) { await ui.say('The miller', ['You have seen what was in the chest, then. Now you know what the meter is for.', 'The wind is good today. Take the sailcloth somewhere high.']); return; }
    await ui.say('The miller', ['The wind turns the mill, the mill fills the meter, and the meter tells the wagons how much they may charge.', 'It is all in that chest behind me, if you would like to see how.']);
  } },
  ...R.chests.map((c) => ({ p: V(c.x, ground(c.x, c.z), c.z), r: 2.2, label: 'Open the chest', off: () => save.projects.includes(c.project.title), run: async () => {
    const f = V(c.x + Math.sin(c.rot) * 1.5, 0, c.z + Math.cos(c.rot) * 1.5); if (world.colliders) { hero.pos.x = f.x; hero.pos.z = f.z; } face(V(c.x, 0, c.z)); cam.yaw = c.rot; shot(V(c.x + Math.sin(c.rot + 0.7) * 4, ground(c.x, c.z) + 2.4, c.z + Math.cos(c.rot + 0.7) * 4), tall() ? V((c.x + f.x) / 2, ground(c.x, c.z) + 0.8, (c.z + f.z) / 2) : V(c.x, ground(c.x, c.z) + 0.8, c.z));
    await wait(0.5); audio.sfx('door'); await tween(0.8, (k) => { c.lid.rotation.x = -k * 1.9; c.glow(smooth(0.1, 0.7, k)); }); save.projects.push(c.project.title); persist();
    const h = M.projectItem(c.project.title); h.scale.setScalar(1.15); await receive(h, [`You found ${c.project.title}!`]); await ui.scroll(pages.project(c.project)); tween(0.8, (k) => c.glow(1 - k));
  } })),
  { p: V(0, 2.5, 14.6), r: 2.6, label: 'Enter the sanctum', run: sanctum },
];

// Fireworks over the sanctum, and a crowd to enjoy them.
let party = 0, nextBurst = 0;
function celebrate(dt) {
  if (ui.modal) return; party -= dt; nextBurst -= dt; world.cheer = party; if (party <= 0 || nextBurst > 0) return;
  nextBurst = calm ? 1.6 : 0.3 + Math.random() * 0.3; const c = [[0xff7a5c, 0xffd373], [0x6fe9d5, 0xffffff], [0xffd34d, 0xfff3c4], [0x8fb4ff, 0xffffff], [0xf58fb0, 0xffe3ec]][Math.random() * 5 | 0];
  game.fx.emit(V((Math.random() - 0.5) * (tall() ? 6 : 14), ground(0, 10) + 5.6 + Math.random() * 3.4, 11 + Math.random() * 4), { n: 84, color: c, speed: 7, up: 0.8, size: 0.3, life: 1.25, gravity: 2.6, spread: 0.05, ball: true, glow: 2.4 }); audio.sfx('burst');
}

async function sanctum() {
  let first_ = false;
  face(R.sanctum.position);
  if (!save.done && have() < cv.quests.length) { if (tall()) shot(V(2.2, 5.6, 22.5), V(0.3, 3.1, 12)); else shot(V(2.5, 5.4, 20), V(0, 4.6, 12)); await ui.say('', [`The door has three locks. ${have() ? `${have()} of them ${have() > 1 ? 'are' : 'is'} lit.` : 'None of them are lit.'}`, `${goal().t}.`]); return; }
  if (!save.done) {
    hero.place(0, 17.2, PI); world.gather(tall()); shot(V(0.4, 5.0, 24.2), V(0, tall() ? 4.6 : 6, 12)); audio.duck(6); await wait(0.6);
    const g = new THREE.Group(), parts = [0, 1, 2].map((i) => { const s = M.sigil(i); g.add(s); return s; }); g.position.set(0, 6.4, 16); g.scale.setScalar(1.7); scene.add(g); const h = halo(0xfff0b8, 0.1, 1); g.add(h);
    await tween(2.2, (k) => { parts.forEach((s, i) => { const a = PI / 2 + i * PI * 2 / 3 + (1 - k) * 5, d = (1 - k) * 2.6; s.position.set(Math.cos(a) * d, Math.sin(a) * d, 0); s.rotation.z = (1 - k) * 5; }); h.scale.setScalar(0.1 + k * 1.9); h.material.opacity = 0.75; });
    audio.sfx('item'); game.shake(0.3); game.fx.emit(g.position, { n: 60, color: [0xfff3c4, 0xf2bd45, 0xffffff], speed: 6, up: 3, size: 0.13, life: 1.4, gravity: 2 }); await wait(1.4);
    audio.sfx('door'); await tween(1.8, (k) => { world.openSanctum(k); g.position.z = 16 - k * 3.5; g.position.y = 6.4 - k * 2; g.scale.setScalar(1.7 - k * 1); }); await wait(0.5); scene.remove(g); save.done = true; persist(); first_ = true;
    party = 7; hero.hold(new THREE.Group()); audio.sfx('solved'); await wait(calm ? 1.5 : 3.4); hero.hold(null); face(R.sanctum.position);
  }
  await ui.say('', ['The sanctum holds a single page.']);
  const jobs = cv.quests.map((q) => el('li', {}, el('span', { textContent: q.company }), el('span', { textContent: q.time })));
  await ui.scroll([heading('The road so far'), el('ul', { className: 'roles' }, ...jobs), text(`You fixed ${save.bugs || 0} ${save.bugs === 1 ? 'bug' : 'bugs'}, opened ${save.projects.length} of ${cv.projects.length} chests and found ${save.gems.length} of ${cv.stack.length} stack gems.`), el('h3', { textContent: 'Continue the story' }), contacts()], 'Back to the island');
  if (first_) party = 6;
}

let near = null;
function act() { if (game.busy || !near || hero.state !== 'free') return false; const n = near; game.setLock(null); audio.sfx('ok'); if (n.quick) n.run(); else scene_(n.run); return true; }

/* ---------- menu ---------- */
const place = (name, x, z, yaw, extra = {}) => ({ name, x, z, tx: x, tz: z, yaw, ...extra });
async function openMenu(tab) {
  if (game.busy || ui.modal || hero.state === 'down') return; game.busy = true; keys.clear(); const g = goal();
  const ch = CHAPTERS.map((c) => ({ ...place(c.name, ...c.place, c.entry[2]), tx: c.entry[0], tz: c.entry[1], done: save.sigils[c.i], goal: g.i === c.i }));
  const extra = { village: { ...place('Village', 0, 10, PI), tx: 0, tz: 21, done: save.done, goal: g.p === R.sanctum.position }, home: { ...place("Elder's hill", 0, 52, PI), tx: 0.5, tz: 50, goal: !save.sword }, mill: { ...place('Windmill', -31, 31, -1.6), tx: -21, tz: 32 }, stones: { ...place('Milestones', 29, -27, 2.7), tx: 23.5, tz: -20.5 }, islet: { ...place('Islet', 65, 63, 0.8), tx: 47.4, tz: 47.6 }, grove: { ...place('Grove', -25, 5, -2.3), tx: -20, tz: 9 }, shed: { ...place('Shed', 16, 3, 1.6), tx: 11.5, tz: 3 } };
  for (const [k, t] of [['shed', 'Pulse'], ['stones', 'Versu'], ['islet', 'RetroSync'], ['mill', 'v2c-any']]) extra[k].done = save.projects.includes(t);
  extra.grove.done = save.edu.length >= Math.min(3, cv.edu.length);
  const forChest = { Pulse: extra.shed, Versu: extra.stones, RetroSync: extra.islet, 'v2c-any': extra.mill };
  let trip = null; // the hero is safe until the journey ends
  await ui.open(tab, {
    hero: { x: hero.pos.x, z: hero.pos.z, yaw: hero.yaw }, places: [...ch, ...Object.values(extra)], trees: world.trees, roofs: world.roofs, gems: gems.map((x) => ({ name: x.name, found: save.gems.includes(x.name) })),
    travel: (p) => { trip = (async () => { await fade(true); hero.hold(null); teleport(p.tx, p.tz, p.yaw); if (relay.on) relay.left = 0; await wait(0.15); await fade(false); audio.sfx('ok'); })(); },
    settings: prefs, sections: [
      { title: me.name, entries: [{ title: me.tagline, sub: 'About', found: save.sword, body: pages.about, place: extra.home }] },
      { title: 'Experience', entries: cv.jobs.map((j) => { const i = cv.quests.indexOf(j); return { title: j.company, sub: j.time, found: i < 0 || save.sigils[i], body: () => pages.job(j), place: ch[i] }; }) },
      { title: 'Education', entries: cv.edu.map((e, i) => ({ title: e.degree, sub: e.time, found: save.edu.includes(i) || i > 2, body: () => pages.edu(e), place: extra.grove })) },
      { title: 'Projects', entries: cv.projects.map((p, i) => ({ title: p.title, sub: 'Project', found: save.projects.includes(p.title), body: () => pages.project(p), place: forChest[p.title] || { ...extra.home, tx: R.chests[i].x, tz: R.chests[i].z + 1.5 } })) },
      { title: 'Gear', entries: [
        { title: 'The Debugger', sub: 'Sword and shield', found: save.sword, body: () => [heading('The Debugger'), text(touch ? 'Tap Swing for a cut, three times for a spin. Hold it and let go for a wide spin that hits twice as hard. Target raises the shield.' : `Space swings, three times for a spin. Hold it and let go for a wide spin that hits twice as hard. ${caps.Q} locks on and raises the shield.`)], place: extra.home },
        { title: 'Sailcloth', sub: 'From the miller', found: !!save.glider, body: () => [heading('Sailcloth'), text('Run off a high place and it opens by itself. It carries you as long as there is air below, and it folds when you land.')], place: extra.mill },
      ] },
      { title: 'Contact', entries: [{ title: `Write to ${first}`, sub: 'The postbox in the village', found: true, body: pages.contact }] },
    ],
  });
  await trip; game.busy = false;
}
for (const t of ['map', 'journal', 'settings']) $(`open-${t}`).onclick = () => openMenu(t);
/* ---------- settings ---------- */
const keep = () => store.set('quest-settings', JSON.stringify(prefs));
const timeLabel = () => { $('set-time').textContent = world.night ? 'Skip to morning' : 'Skip to night'; };
function skipTime() { world.skipTime(); timeLabel(); audio.sfx('chime', 1); }
$('set-time').onclick = () => { $('menu').close(); skipTime(); }; $('menu').addEventListener('toggle', timeLabel); timeLabel();
for (const [k, f] of Object.entries({
  sound: () => { audio.set(prefs.sound); store.set('quest-sound', prefs.sound ? 'on' : 'off'); }, music: () => audio.music(prefs.music / 100), camera: null, invert: null,
  detail: () => { quality.low = prefs.detail === 'auto' ? autoLow : prefs.detail === 'low'; post.detail(quality.low); dpr = Math.min(devicePixelRatio || 1, quality.low ? 1.5 : 1.75); resize(); },
})) {
  const e = $(`set-${k}`), on = e.type === 'checkbox'; if (on) e.checked = prefs[k]; else e.value = prefs[k];
  e.addEventListener('input', () => { prefs[k] = on ? e.checked : e.type === 'range' ? +e.value : e.value; keep(); f?.(); });
}

/* ---------- place names ---------- */
const byTitle = (t) => cv.projects.find((p) => p.title === t)?.title;
const AREAS = [['The Village', me.tagline, PLACES.village, 15], ['The Grove', 'Education', PLACES.grove, 9], ...CHAPTERS.map((c) => [c.name, `${c.q.company}, ${c.q.time}`, c.place, 12]), ['The Windmill', byTitle('v2c-any'), PLACES.windmill, 8], ['The Milestones', byTitle('Versu'), PLACES.milestones, 7], ['The Islet', byTitle('RetroSync'), PLACES.islet, 9]];
let area = null, areaAt = {};
function updateArea(t) {
  if (!game.busy) tell();
  if (area && Math.hypot(area[2][0] - hero.pos.x, area[2][1] - hero.pos.z) > area[3] + 5) area = null;
  const a = AREAS.find((v) => Math.hypot(v[2][0] - hero.pos.x, v[2][1] - hero.pos.z) < v[3]); if (!a || a === area || game.busy || boss.active) return;
  area = a; if (t - (areaAt[a[0]] ?? -99) > 75) ui.card(a[0], a[1]); areaAt[a[0]] = t;
}

/* ================= loop ================= */
let now = 0, prev = performance.now(), beepAt = 0;
// The system can take the graphics card away for a while. The game waits, and says so.
let lost = null;
$('view').addEventListener('webglcontextlost', () => {
  if (lost) return; keys.clear(); const b = el('button', { type: 'button', className: 'btn', textContent: 'Reload' }); b.onclick = () => location.reload();
  lost = el('div', { className: 'lost' }, el('p', { textContent: 'The picture dropped out. It usually comes back by itself, and your progress is saved.' }), b); lost.setAttribute('role', 'alert'); document.body.append(lost);
});
$('view').addEventListener('webglcontextrestored', () => { lost?.remove(); lost = null; });

function frame(ms) {
  requestAnimationFrame(frame); const gap = (ms - prev) / 1000; prev = ms; if (lost) return;
  // Slow machines take several short steps a frame, so the game keeps its pace.
  for (let left = clamp(gap, 0, 0.25); left > 0; left -= 0.05) step(Math.min(left, 0.05)); draw();
  // Trade resolution for smoothness, but only where that really helps: a
  // display running at 30 Hz gets its sharpness back.
  if (tune.done || !game.started || document.hidden || gap > 0.5) return;
  tune.sum += gap; if (++tune.n < 90 && (tune.sum < 3 || tune.n < 10)) return;
  const avg = tune.sum / tune.n; tune.n = tune.sum = 0;
  if (tune.was && avg > tune.was * 0.93) { dpr = tune.from; if (prefs.detail === 'auto') post.detail(quality.low); tune.done = true; resize(); return; }
  if (avg < 0.0215) { tune.was = 0; return; }
  if (dpr <= 0.8) { if (!post.low && prefs.detail === 'auto') { post.detail(true); resize(); } tune.done = true; return; }
  // Below about 22 frames a second there is no point in going down gently.
  const rush = avg > 0.045; if (rush && prefs.detail === 'auto') post.detail(true);
  tune.was = avg; tune.from = dpr; dpr = rush ? 0.8 : Math.max(0.8, dpr - 0.3); resize();
}
const draw = () => post.render(scene, camera, { focus: game.started && cam.cine ? camera.position.distanceTo(cam.look) : 0, hurt: clamp(hero.inv - 0.7) * (hero.hp ? 1 : 1.5) });
function step(real) {
  if (ui.modal && game.started && hero.state !== 'hold') real = Math.min(real, 0.05); const dt = game.freeze > 0 ? real * 0.06 : game.slow > 0 ? real * 0.3 : real; game.freeze -= real; game.slow -= real; now += dt; const t = now; U.uTime.value = t;
  gp = gamepad(real); const turn = keys.has('KeyC') - keys.has('KeyZ'); if (turn && game.started && !game.busy) look_(turn * 2.4 * real, 0); const mv = game.busy || !game.started ? { x: 0, z: 0, side: 0 } : moveVec();
  if (game.started && !game.busy && t - cam.touchedAt > 1.2 && hero.state === 'free' && !game.lock) cam.yaw -= mv.side * dt * 0.85; else if (game.started && hero.gliding && t - cam.touchedAt > 1.2) cam.yaw = dampAngle(cam.yaw, hero.mdir + PI, 1.1, dt); // ease round when strafing
  game.now = t; updateLock(t); updateCharge(dt); updateShots(dt); if (game.started) updateArea(t);
  hero.update(ui.modal && (hero.state === 'air' || hero.state === 'swim') ? 0 : dt, t, mv); const g = goal();
  audio.ambience(real, { shore: 1 - smooth(-1, 7, hero.pos.y) * 0.85, night: U.uNight.value, wind: hero.gliding ? 1 : smooth(9, 20, hero.pos.y) * 0.4, on: game.started }); lint.update(dt, t, g.p);
  if (game.landed?.distanceTo(hero.pos) > 2.5) game.landed = null;
  for (const b of game.bugs) b.update(dt, t); for (const h of game.hens) h.update(dt, t); game.hens = game.hens.filter((h) => !h.gone); boss.update(dt, t); for (const r of races) r.update(dt, t); if (game.started) updateRelay(dt, t);
  if (party > 0) celebrate(dt); world.speaker = ui.talking && ui.shown < ui.text.length ? talker : null; world.beckon = game.started && !save.sword;
  game.fx.update(dt); game.slash.update(dt); game.rings.update(dt); game.rubble.update(dt); world.update(dt, t, hero.pos, game.fx); ui.update(real);

  R.crystals.forEach((c, i) => { c.userData.crystal.rotation.y = t * 0.6 + i; c.userData.crystal.position.y = 1.75 + Math.sin(t * 1.6 + i) * 0.07; });
  for (const o of gems) {
    if (!o.m.visible) continue;
    if (o.got !== undefined) { // it leaps up, spins over the hero's head and bursts
      o.got += dt; const k = clamp(o.got / 0.95), up = 1 - (1 - clamp(k * 2.2)) ** 3; o.m.position.set(lerp(o.m.position.x, hero.pos.x, up), hero.pos.y + 0.75 + up * 1.5, lerp(o.m.position.z, hero.pos.z, up)); o.m.rotation.y += dt * 16 * (1.15 - k); o.m.scale.setScalar((1 + up * 0.55) * (1 - smooth(0.86, 1, k) * 0.9));
      if (k === 1) { o.m.visible = false; flash(o.m.position, M.gemColor(o.i), { n: 26, speed: 3.4, size: 0.17, life: 0.7 }); } continue;
    }
    o.m.rotation.y = t * 1.6 + o.i; o.m.position.y = ground(o.x, o.z) + 0.75 + Math.sin(t * 2 + o.i) * 0.1;
    if (game.started && !game.busy && Math.hypot(o.x - hero.pos.x, o.z - hero.pos.z) < 0.95) { o.got = 0; save.gems.push(o.name); persist(); ui.gems(save.gems.length, cv.stack.length); audio.sfx('gem'); ui.toast(save.gems.length === cv.stack.length ? 'The full stack! At full health your sword now throws light' : `${o.name} gem`, M.gemColor(o.i)); game.rings.add(hero.pos, { color: M.gemColor(o.i), to: 2.2, time: 0.45 }); game.fx.emit(o.m.position, { n: 14, color: [M.gemColor(o.i), 0xffffff], speed: 3, up: 3 }); }
  }
  for (const d of drops) { d.t += dt; d.m.rotation.y = t * 3; d.m.position.y += Math.cos(t * 4) * dt * 0.25; if (d.m.position.distanceTo(hero.pos) < 1.1) { hero.heal(2); audio.sfx('heart'); d.t = 99; } if (d.t > 14) scene.remove(d.m); } for (let i = drops.length; i--;) if (drops[i].t > 14) drops.splice(i, 1);
  for (const s of sigils) if (s.m.visible) { s.m.rotation.y = t * 1.3; s.m.position.y = s.y + Math.sin(t * 2) * 0.12; if (!game.busy && hero.state !== 'air' && Math.hypot(s.x - hero.pos.x, s.z - hero.pos.z) < 1.3) takeSigil(s.i); }

  // Pulse, for real: the shed beeps faster the closer you are to its wall.
  const pd = Math.hypot(hero.pos.x - 18, hero.pos.z - R.shed[1]); if (pd < 6.5 && !game.busy && game.started) { beepAt -= dt; if (beepAt < 0) { beepAt = pd < 1.3 ? 0.08 : pd * 0.14; audio.sfx('beep'); const c = pd < 2 ? 0xf05a4a : pd < 4 ? 0xf7cf4a : 0x59d36a; led.material.color.set(c); ledGlow.material.color.set(c); ledGlow.material.opacity = 0.9; } } ledGlow.material.opacity = damp(ledGlow.material.opacity, 0, 9, dt);

  near = null; if (game.started && !game.busy && hero.state === 'free') { let bd = 9; for (const o of things) { const d = Math.hypot(o.p.x - hero.pos.x, o.p.z - hero.pos.z); if (d < o.r && d < bd && !o.off?.()) { bd = d; near = o; } } } if (game.started) ui.prompt(near?.label || null);
  if (!game.busy) hero.lookAt = near?.p || null;
  updateCamera(real, t); U.uHero.value.copy(hero.pos); U.uCam.value.copy(game.started && (!cam.cine || Math.hypot(cam.look.x - hero.pos.x, cam.look.z - hero.pos.z) < 1.6) ? camera.position : V(hero.pos.x, hero.pos.y + 1.2, hero.pos.z + 0.01));
}
const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 1.5), seeThrough(new THREE.MeshBasicMaterial({ color: 0x59d36a }))), ledGlow = halo(0x59d36a, 3, 0); led.position.set(18.35, 4.4, 3); ledGlow.position.set(18.1, 4.4, 3); scene.add(led, ledGlow);

// Put back what a saved game had already changed.
const solved = (i) => { const now_ = !save.sigils[i] && !!save.seen[`solved${i}`]; if (now_) reveal(i); return now_ || save.sigils[i]; }; // its sigil may still be waiting
if (solved(0)) { world.openTemple(1); R.crystals.forEach((c) => c.userData.lit(true)); }
if (solved(1)) { world.lightLighthouse(); R.relays.forEach((r) => r.userData.state(2)); }
if (!save.sigils[2] && boss.state === 'done') reveal(2);
if (save.done) world.openSanctum(1);
R.chests.forEach((c) => { if (save.projects.includes(c.project.title)) c.lid.rotation.x = -1.9; });
ui.hearts(hero.hp, hero.maxHp); refresh();
// Prepare every shader now, hidden things included, so nothing hitches when it first appears.
renderer.setRenderTarget(post.main); renderer.compile(scene, camera); renderer.setRenderTarget(null);

/* ---------- title ---------- */
const start = $('start'); start.disabled = false; start.textContent = save.sword ? 'Continue the adventure' : 'Start the adventure'; $('restart').hidden = !save.sword;
$('restart').onclick = (e) => { const b = e.currentTarget; if (b.dataset.sure) { store.set(SAVE, '{}'); location.reload(); return; } b.dataset.sure = 1; b.textContent = 'Erase progress and start over?'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Start over'; }, 5000); };
start.onclick = async () => {
  start.disabled = true; audio.start(); await fade(true); $('title').hidden = true; $('hud').hidden = false; document.body.classList.remove('is-title'); game.started = true;
  if (save.sword) teleport(0, 21, PI); else { teleport(0.5, 51, PI); }
  await wait(0.2); await fade(false); game.busy = false; view.focus();
  if (!save.sword) await scene_(async () => { hero.yaw = PI; shot(V(2.4, hero.pos.y + 2.6, 57), V(-0.5, hero.pos.y + 0.9, 44)); lint.perch = V(-0.9, hero.pos.y + 1.7, 49.4); await wait(0.9); await ui.say('Lint', ["There you are. I'm Lint. I float ahead and point at things that need attention.", touch ? 'Move with the stick on the left, and drag anywhere else to look around.' : `Move with ${caps.W} ${caps.A} ${caps.S} ${caps.D} or the arrow keys, and drag the mouse to look around.`, 'The elder by the path has something for you.']); });
};
if (params.has('debug')) window.quest = { game, lint, save, draw, post, cam, step, teleport, world, things, sigils, reveal, strikeCrystal, ringBell, relay, openMenu, renderer, camera, ui, toggleLock, prefs, act: () => act() };
requestAnimationFrame((ms) => { prev = ms; frame(ms); });
