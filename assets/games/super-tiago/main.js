// Super Tiago: the CV as a platform game. This file is the page around it:
// input, menus, the HUD and moving between worlds.
//
//   levels.js  CV data -> worlds        sim.js    rules and physics
//   view.js    scene, camera, effects   models.js shapes
//   themes.js  colours and scenery      exhibits.js  the project toys
//   nature.js  water, grass, wildlife   post.js   glow, blur and grading

import { buildWorlds, years } from './levels.js';
import { Sim } from './sim.js';
import { View } from './view.js';
import { Audio } from './audio.js';

const $ = (id) => document.getElementById(id);
const data = JSON.parse($('cv-data').textContent);
data.stack = data.stack.map((s) => s.item);
const worlds = buildWorlds(data);
const audio = new Audio();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;

const allSkills = [...new Set(worlds.flatMap((w) => [...w.skills, ...(w.room?.skills || [])]))];
const found = new Set();
const medals = new Set();
const medalTotal = worlds.reduce((n, w) => n + w.medals, 0);

// Progress stays in this browser, so that closing the tab costs nothing.
const SAVE = 'super-tiago';
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE));
    const ok = s && worlds[s.index] && [s.found, s.medals].every(Array.isArray) && [s.coins, s.time, s.power].every(Number.isFinite);
    return ok ? s : null;
  } catch { return null; }
}
function save() {
  const { index, sim, time } = game;
  const state = { index, power: sim.hero.power, coins: game.coins + sim.count, time, whole: game.whole, found: [...found], medals: [...medals] };
  try { localStorage.setItem(SAVE, JSON.stringify(state)); } catch { /* private mode */ }
}
function forget() {
  found.clear();
  medals.clear();
  try { localStorage.removeItem(SAVE); } catch { /* private mode */ }
}

export const game = {
  sim: null, view: null, index: 0, coins: 0, time: 0, parent: null, mode: 'title', busy: false, wantsMenu: false, freeze: 0,
  treats: 0, // rewards given so far, one per 50 coins
  whole: true, // no world skipped, so the time counts as a record
};

/* ---------- Input ---------- */

const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump', KeyZ: 'jump', KeyX: 'jump',
  ShiftLeft: 'run', ShiftRight: 'run', ArrowDown: 'down', KeyS: 'down',
};
const held = { left: new Set(), right: new Set(), jump: new Set(), run: new Set(), down: new Set() };
let pressed = false;
let ducked = false;

function press(action, source) {
  if (action === 'jump' && !held.jump.size) pressed = true;
  if (action === 'down' && !held.down.size) ducked = true;
  held[action].add(source);
}
const release = (action, source) => held[action].delete(source);
const releaseAll = () => { Object.values(held).forEach((s) => s.clear()); pressed = ducked = false; };

addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (game.mode === 'play' && !$('menu').open) {
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); openMenu(); return; }
    if (e.code === 'KeyM') { toggleSound(); return; }
    if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON' && document.activeElement?.tagName !== 'A') {
      $('card').querySelector('a')?.click();
      return;
    }
    const action = KEYS[e.code];
    const onControl = ['BUTTON', 'A'].includes(document.activeElement?.tagName);
    if (action && !(onControl && e.code === 'Space')) {
      e.preventDefault();
      if (!e.repeat) press(action, e.code);
    }
  } else if (game.mode === 'title' && e.code === 'Space' && document.activeElement === document.body) {
    e.preventDefault();
    if (!$('start').disabled) start();
  }
});
addEventListener('keyup', (e) => {
  if (KEYS[e.code]) release(KEYS[e.code], e.code);
  // macOS does not report keys that are let go while Cmd is down.
  if (e.key === 'Meta') releaseAll();
});
addEventListener('blur', releaseAll);

// Which button each finger is on. A thumb can slide between left and right.
const fingers = new Map();
function hold(id, b) {
  const was = fingers.get(id);
  if (was === b) return;
  if (was) {
    fingers.delete(id);
    release(was.dataset.key, `t${id}`);
    if (![...fingers.values()].includes(was)) was.classList.remove('held');
  }
  if (b) {
    fingers.set(id, b);
    b.classList.add('held');
    press(b.dataset.key, `t${id}`);
  }
}
const steers = (b) => ['left', 'right'].includes(b?.dataset.key);
$('touch').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  e.preventDefault();
  hold(e.pointerId, b);
});
$('touch').addEventListener('pointermove', (e) => {
  if (!steers(fingers.get(e.pointerId))) return;
  const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('#touch button');
  if (steers(b)) hold(e.pointerId, b);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) addEventListener(type, (e) => hold(e.pointerId));
$('touch').addEventListener('contextmenu', (e) => e.preventDefault());

let padJump = false;
let padMenu = false;
let padStep = 0;
function readPad() {
  const pad = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected);
  if (!pad) {
    // Unplugged, perhaps in the middle of a run.
    for (const k in held) release(k, 'pad');
    return;
  }
  // Start pauses and resumes; the second face button also closes the menu.
  const menu = pad.buttons[9]?.pressed || ($('menu').open && pad.buttons[1]?.pressed);
  if (menu && !padMenu) {
    if ($('menu').open) $('menu').close();
    else if (game.mode === 'title' && !$('start').disabled) start();
    else openMenu();
  }
  padMenu = menu;
  const x = pad.axes[0] || 0;
  const panel = $('menu').open ? $('menu') : game.mode === 'end' && !$('end').hidden && $('end');
  if (panel) {
    const y = pad.axes[1] || 0;
    const back = x < -0.6 || y < -0.6 || pad.buttons[12]?.pressed || pad.buttons[14]?.pressed;
    const on = x > 0.6 || y > 0.6 || pad.buttons[13]?.pressed || pad.buttons[15]?.pressed;
    const step = on - back;
    const items = [...panel.querySelectorAll('button, a[href]')];
    const at = items.indexOf(document.activeElement);
    if (step && step !== padStep) items.at((Math.max(at, step < 0 ? 0 : -1) + step) % items.length).focus({ focusVisible: true });
    padStep = step;
    if (pad.buttons[0]?.pressed && !padJump) items[at]?.click();
    padJump = true; // so that a button held while closing does not jump
    if (!pad.buttons[0]?.pressed && !pad.buttons[1]?.pressed) padJump = false;
    return;
  }
  const on = {
    left: x < -0.35 || pad.buttons[14]?.pressed,
    right: x > 0.35 || pad.buttons[15]?.pressed,
    jump: pad.buttons[0]?.pressed || pad.buttons[1]?.pressed,
  };
  on.down = (pad.axes[1] || 0) > 0.6 || pad.buttons[13]?.pressed;
  for (const k of ['left', 'right', 'down']) if (on[k]) press(k, 'pad'); else release(k, 'pad');
  if (on.jump && !padJump) press('jump', 'pad');
  if (!on.jump) release('jump', 'pad');
  if (game.mode === 'title' && on.jump && !padJump && !$('start').disabled) start();
  padJump = on.jump;
}

/* ---------- HUD ---------- */

const shown = {};
function text(id, value) {
  if (shown[id] === value) return;
  shown[id] = value;
  $(id).textContent = value;
}

function bump(el) {
  el.classList.remove('bumped');
  void el.offsetWidth;
  el.classList.add('bumped');
}

function hud() {
  const { sim } = game;
  const level = sim.level;
  text('coins', String(game.coins + sim.count));
  text('skills', `${found.size}/${allSkills.length}`);
  text('medals', `${[...medals].filter((m) => m.startsWith(`${level.number}:`)).length}/3`);
  text('where', `World ${level.number}`);
  text('year', yearAt(level, sim.hero.x));
}

// The year moves on as you walk from one sign to the next.
function yearAt(level, x) {
  const [from, to] = years(level.time);
  if (!from) return level.secret ? 'Secret' : 'Now';
  const stops = [[0, from], ...level.signs.filter((s) => s.year).map((s) => [s.x - 2.5, s.year]), [level.exit - 4, to]];
  let i = 0;
  while (i < stops.length - 2 && x >= stops[i + 1][0]) i++;
  const [[x0, y0], [x1, y1]] = [stops[i], stops[i + 1]];
  const t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
  return String(Math.floor(y0 + (y1 - y0) * t + 1e-6));
}

let toastTimer;
function toast(message, time = 2600) {
  $('toast').textContent = message;
  $('toast').classList.add('shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('shown'), time);
}

function el(tag, cls, content) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.textContent = content;
  return n;
}

function showCard(card) {
  const box = $('card');
  box.hidden = true;
  makeRoom();
  if (!card) return;
  const parts = [];
  if (card.eyebrow) parts.push(el('p', 'when', card.eyebrow));
  parts.push(el('h2', '', card.title));
  if (card.subtitle) parts.push(el('p', 'at', card.subtitle));
  if (card.body) parts.push(el('p', 'text', card.body));
  if (card.tags) {
    const list = el('ul', 'tags', '');
    list.append(...card.tags.map((t) => el('li', '', t)));
    parts.push(list);
  }
  if (card.award) parts.push(el('p', 'award', card.award));
  if (card.link) {
    const a = el('a', 'card-link', touch ? card.link.label : `${card.link.label} (Enter)`);
    Object.assign(a, { href: card.link.href, target: '_blank', rel: 'noopener noreferrer' });
    parts.push(a);
  }
  box.replaceChildren(...parts);
  box.scrollTop = 0;
  box.hidden = false;
  makeRoom();
}

// Keep the hero out from under the card, whichever way the screen is held.
function makeRoom() {
  const open = !$('card').hidden;
  game.view.aside = open && innerHeight <= 480;
  game.view.low = open && innerHeight > innerWidth;
}

/* ---------- Moving between worlds ---------- */

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

async function iris(open) {
  const i = $('iris');
  const [x, y] = game.view.heroOnScreen(game.sim);
  i.style.left = `${x}px`;
  i.style.top = `${y}px`;
  i.style.visibility = 'visible';
  const far = `${Math.hypot(innerWidth, innerHeight) * 2.1}px`;
  const [a, b] = open ? ['0px', far] : [far, '0px'];
  const frames = [{ width: a, height: a }, { width: b, height: b }];
  i.style.width = i.style.height = b;
  if (!calm) {
    const run = i.animate(frames, { duration: open ? 620 : 480, easing: open ? 'cubic-bezier(.5,0,.8,.4)' : 'cubic-bezier(.2,.6,.5,1)' });
    // A background tab may never finish the animation, so do not depend on it.
    await Promise.race([run.finished, wait(800)]);
  }
  if (open) i.style.visibility = 'hidden';
}

const FACE = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="22" r="14" fill="#eeb48f"/>
  <path d="M5 21C3 7 13 3 21 4c10 0 16 7 14 17-2-5-5-8-9-9-6 3-13 2-17 2-2 2-3 4-4 7z" fill="#2c221f"/>
  <g fill="none" stroke="#1b1a20" stroke-width="1.6"><rect x="10" y="19" width="8.5" height="5.6" rx="1"/><rect x="21.5" y="19" width="8.5" height="5.6" rx="1"/><path d="M18.5 21h3"/></g>
  <circle cx="14.5" cy="22" r="1.3"/><circle cx="25.5" cy="22" r="1.3"/>
  <path d="M14 29c2-2 4-2 6-1 2-1 4-1 6 1-2 .8-4 .8-6 0-2 .8-4 .8-6 0z" fill="#2c221f"/><circle cx="20" cy="34" r="1.7" fill="#2c221f"/></svg>`;

let mapAt = 0;
function intro(level) {
  const lines = [];
  if (!level.secret) {
    // The road so far, with the hero walking on to the next stop.
    const map = el('div', 'map', '');
    const at = (i) => `${(i / (worlds.length - 1)) * 100}%`;
    worlds.forEach((w, i) => {
      const n = el('span', i <= level.number - 1 ? 'node reached' : 'node', String(w.number));
      n.style.left = at(i);
      const won = [0, 1, 2].filter((k) => medals.has(`${w.number}:${k}`)).length;
      if (won) {
        const row = el('span', 'won', '');
        row.append(...Array.from({ length: won }, () => el('i', 'star', '')));
        n.append(row);
      }
      map.append(n);
    });
    const face = el('span', 'face', '');
    face.innerHTML = FACE;
    face.style.left = at(mapAt);
    map.append(face);
    mapAt = level.number - 1;
    lines.push(map);
    requestAnimationFrame(() => requestAnimationFrame(() => { face.style.left = at(mapAt); }));
  }
  lines.push(el('p', 'num', level.secret ? 'Secret room' : `World ${level.number}`), el('p', 'what', level.title));
  if (level.subtitle && !level.secret) lines.push(el('p', 'line', level.subtitle));
  if (level.time) lines.push(el('p', 'line', level.time));
  $('intro').replaceChildren(...lines);
  $('intro').classList.add('shown');
}

function enter(sim) {
  game.sim = sim;
  game.view.load(sim);
  audio.music(sim.level.theme);
  showCard(null);
  sim.sign = -1;
  hud();
}

// Close the iris, show where we are going, swap the world, open again.
async function change(level, make) {
  if (game.busy) return;
  game.busy = true;
  $('end').hidden = true;
  document.body.classList.remove('on-end');
  await iris(false);
  game.coins += game.sim.count;
  game.sim.count = 0;
  intro(level);
  await wait(200);
  enter(make());
  save();
  await wait(calm || level.secret ? 1000 : 1800);
  $('intro').classList.remove('shown');
  game.mode = 'play';
  await iris(true);
  settle();
}

// A transition is over. Open the menu if someone asked for it meanwhile.
function settle() {
  game.busy = false;
  if (game.wantsMenu) openMenu();
}

function goTo(index, power) {
  return change(worlds[index], () => {
    game.index = index;
    game.parent = null;
    return new Sim(worlds[index], power);
  });
}

function intoSecret() {
  const parent = game.sim;
  return change(parent.level.room, () => {
    game.parent = parent;
    return new Sim(parent.level.room, parent.hero.power);
  });
}

async function outOfSecret() {
  const { parent, sim } = game;
  if (game.busy) return;
  game.busy = true;
  await iris(false);
  game.coins += sim.count;
  parent.hero.power = sim.hero.power;
  game.parent = null;
  parent.comeUp();
  enter(parent);
  save();
  await iris(true);
  settle();
}

// Every 50 coins buy something: a coffee, or a star for someone fully grown.
const PRICE = 50;
function treat(sim) {
  const due = Math.floor((game.coins + sim.count) / PRICE);
  if (due <= game.treats || sim.state !== 'play') return;
  game.treats = due;
  game.bought = `${due * PRICE} coins buy `;
  sim.gain(sim.hero.power < 2 ? 'coffee' : 'star');
}

const BEST = 'super-tiago-best';
function record(seconds) {
  let best = NaN;
  try { best = Number(localStorage.getItem(BEST) || NaN); } catch { /* private mode */ }
  if (!game.whole) return best ? `, best ${minutes(best)}` : '';
  if (best <= seconds) return `, best ${minutes(best)}`;
  try { localStorage.setItem(BEST, String(seconds)); } catch { /* private mode */ }
  return best ? ', a new best' : '';
}
const minutes = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

// A knock you can feel, on phones and gamepads that have it.
function buzz(ms, strength = 0.5) {
  if (calm) return;
  if (touch) navigator.vibrate?.(ms);
  const pad = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected);
  pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms * 2, strongMagnitude: strength, weakMagnitude: strength })?.catch?.(() => {});
}
const KNOCKS = { pound: [30, 0.6], slam: [35, 0.6], hurt: [70, 0.8], die: [120, 0.9], wound: [50, 0.8], bossDown: [160, 1], squash: [12, 0.3], medal: [25, 0.3] };

const POWER = {
  degree: () => 'Bigger with a BSc. You can take a hit now',
  cap: () => 'Double jump unlocked. Jump again in mid-air',
  star: () => 'Nothing can stop you. Run!',
  coffee: (e) => (e.power > e.before ? 'Coffee. One size up' : 'Coffee. Already at full power'),
};

async function onEvent(e, sim) {
  if (sim !== game.sim) return;
  if (KNOCKS[e.type]) buzz(...KNOCKS[e.type]);
  if (e.type === 'coin' || e.type === 'blockCoin' || e.type === 'cartridge') bump($('coins').parentNode);
  if (e.type === 'skill') {
    found.add(e.label);
    bump($('skill-chip'));
    save();
  }
  if (e.type === 'gain') {
    toast(game.bought ? `${game.bought}${e.item === 'star' ? 'a star. Run!' : 'a coffee. One size up'}` : POWER[e.item](e), 3200);
    game.bought = '';
    game.freeze = 0.22;
  }
  if (e.type === 'squash') game.freeze = 0.045;
  if (e.type === 'sign' && game.mode !== 'title') showCard(sim.signs[e.index]?.card);
  if (e.type === 'medal') {
    medals.add(`${sim.level.number}:${e.medal}`);
    bump($('medal-chip'));
    toast(`Medal ${medals.size} of ${medalTotal}`);
    save();
    game.freeze = 0.12;
  }
  if (e.type === 'checkpoint') toast('Checkpoint', 1400);
  if (e.type === 'boss') toast('A big one. Three good stomps should do it', 3600);
  if (e.type === 'wound') game.freeze = 0.12;
  if (e.type === 'bossDown') {
    game.freeze = 0.3;
    toast('Bug fixed', 2600);
  }
  if (e.type === 'pound') game.freeze = 0.03;
  if (e.type === 'warp') intoSecret();
  if (e.type === 'exit' && sim.level.secret) outOfSecret();
  else if (e.type === 'exit') goTo(Math.min(game.index + 1, worlds.length - 1), sim.hero.power);
  if (e.type === 'respawn' && !game.busy) {
    game.busy = true;
    await iris(false);
    sim.respawn();
    game.view.snap(sim);
    await iris(true);
    settle();
  }
  if (e.type === 'finish') {
    audio.play('finish');
    await wait(1100);
    if (sim !== game.sim || game.busy) return; // left through the menu
    game.mode = 'end';
    document.body.classList.add('on-end');
    const t = Math.round(game.time);
    $('score').textContent = `${game.coins + sim.count} coins, ${found.size} of ${allSkills.length} skills, ${medals.size} of ${medalTotal} medals. Time ${minutes(t)}${record(t)}`;
    $('praise').hidden = found.size < allSkills.length || medals.size < medalTotal;
    showCard(null);
    $('end').hidden = false;
    $('end').querySelector('a')?.focus({ preventScroll: true });
  }
}

/* ---------- Menus ---------- */

function toggleSound() {
  const on = audio.toggle();
  drawSound();
  return on;
}
function drawSound() {
  for (const b of document.querySelectorAll('.sound')) {
    b.textContent = audio.on ? 'Sound on' : 'Sound off';
    b.setAttribute('aria-pressed', String(audio.on));
  }
}

function openMenu() {
  game.wantsMenu = game.busy;
  if (!['play', 'end'].includes(game.mode) || game.busy) return;
  releaseAll();
  $('worlds').replaceChildren(...worlds.map((w, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const won = [0, 1, 2].map((k) => (medals.has(`${w.number}:${k}`) ? '★' : '☆')).join('');
    const stars = el('span', 'stars', won);
    stars.setAttribute('aria-label', `${won.split('★').length - 1} of 3 medals`);
    b.append(el('span', '', String(w.number)), el('span', '', w.title), stars, el('small', '', w.time ? `${w.subtitle}, ${w.time}` : ''));
    if (i === game.index) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => {
      $('menu').close();
      if (i !== game.index) game.whole = false;
      // Skipping ahead should not mean arriving without the double jump.
      goTo(i, i ? 2 : 0);
    });
    li.append(b);
    return li;
  }));
  $('found').replaceChildren(...allSkills.map((s) => el('li', found.has(s) ? 'got' : '', s)));
  audio.pause(true);
  $('menu').showModal();
}

$('menu').addEventListener('close', () => {
  audio.pause(false);
  document.activeElement?.blur();
  $('game').focus({ preventScroll: true });
});
$('menu').addEventListener('click', (e) => { if (e.target === $('menu')) $('menu').close(); });
$('open-menu').addEventListener('click', openMenu);
$('resume').addEventListener('click', () => $('menu').close());
for (const b of document.querySelectorAll('.sound')) {
  b.addEventListener('click', () => { toggleSound(); if (game.mode === 'play' && !$('menu').open) b.blur(); });
}
drawSound();

const saved = load();

function start(fresh) {
  if (game.mode !== 'title') return;
  audio.wake();
  audio.restart();
  document.body.classList.add('started');
  $('hud').hidden = false;
  $('game').focus({ preventScroll: true });
  game.sim.sign = -1; // so the first card opens now
  game.mode = 'play';
  game.view.title = false;
  if (saved && fresh !== true) {
    saved.found.forEach((s) => allSkills.includes(s) && found.add(s));
    saved.medals.forEach((m) => medals.add(m));
    Object.assign(game, { coins: saved.coins, time: saved.time, whole: saved.whole === true, treats: Math.floor(saved.coins / PRICE) });
    if (saved.index) {
      mapAt = saved.index;
      goTo(saved.index, saved.power);
      return;
    }
  } else forget();
  toast(touch ? 'Hit the { } blocks to collect skills' : 'Arrows move, Space jumps, Down pounds. Hit the { } blocks to collect skills', 5200);
}
$('start').addEventListener('click', () => start());
$('fresh').addEventListener('click', () => start(true));

$('again').addEventListener('click', () => {
  forget();
  Object.assign(game, { time: 0, treats: 0, whole: true });
  mapAt = 0;
  game.coins = -game.sim.count;
  goTo(0, 0);
});

document.addEventListener('visibilitychange', () => audio.pause(document.hidden || $('menu').open));
// Starting with a gamepad does not unlock audio, so the next tap or key does.
for (const type of ['pointerup', 'keydown']) {
  document.addEventListener(type, () => { if (game.mode !== 'title' && !$('menu').open) audio.wake(); });
}

/* ---------- Loop ---------- */

const still = { left: false, right: false, jump: false, jumpPressed: false, downPressed: false };
let clock = 0;

export function frame(dt) {
  clock += dt;
  const { sim, view } = game;
  const playing = game.mode === 'play' && !game.busy;
  if (!playing) pressed = ducked = false;
  const input = playing
    ? { left: held.left.size > 0, right: held.right.size > 0, jump: held.jump.size > 0, run: held.run.size > 0, jumpPressed: pressed, downPressed: ducked }
    : still;
  if (game.mode === 'play') game.time += dt;
  // A jump pressed during a short freeze counts as soon as it ends.
  if (game.freeze > 0) game.freeze -= dt;
  else {
    sim.step(dt, input);
    pressed = ducked = false;
    if (playing) treat(sim);
  }
  view.update(sim, dt, clock);
  if (game.mode !== 'title') hud();
}

let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  readPad();
  if ($('menu').open || document.hidden) return;
  frame(Math.min(raw, 0.05));
  if (raw < 0.25) adapt(raw);
}

// When frames are slow, draw fewer pixels, then drop the glow and blur. If that does not help, something
// else sets the pace (battery saver, a busy browser), so take it back and stop.
let settled = false;
let spent = 0;
let counted = 0;
let before = null;
function adapt(raw) {
  if (settled || game.busy || game.mode !== 'play') return;
  // A trial is short, and skips the hiccup of the change itself.
  if (++counted > 0) spent += raw;
  if (counted < (before ? 45 : 120)) return;
  const average = spent / counted;
  spent = counted = 0;
  const { view } = game;
  if (before && average > before.average * 0.87) {
    settled = true;
    view.plain = before.plain;
    view.setRatio(before.ratio);
  } else if (average > 0.022 && !view.plain) {
    before = { average, ratio: view.ratio, plain: view.plain };
    counted = -8;
    if (view.ratio > 1) view.setRatio(Math.max(1, view.ratio - 0.4));
    else view.plain = true;
  } else before = null;
}

async function boot() {
  $('logo').replaceChildren(...[...$('logo').textContent].map((c, i, all) => {
    const s = el('span', '', c);
    const mid = (all.length - 1) / 2;
    s.style.color = ['#f0594a', '#ffc83d', '#2ec4b6', '#5b8cff', '#ff8a3d'][i % 5];
    s.style.setProperty('--y', `${Math.abs(i - mid) ** 2 * 0.018}em`);
    s.style.setProperty('--r', `${(i - mid) * 3.2}deg`);
    return s;
  }));
  try {
    await Promise.race([document.fonts.load('40px "Lilita One"'), wait(2500)]);
    game.view = new View($('game'), audio, { calm, small: touch });
    game.view.onEvent = onEvent;
    enter(new Sim(worlds[0], 0));
    frame(0.016);
  } catch (err) {
    console.error(err);
    $('start').hidden = true;
    document.querySelector('.failure').classList.add('shown');
    return;
  }
  // Resizing clears the canvas, and nothing else redraws it while paused.
  addEventListener('resize', () => {
    const { view, sim } = game;
    makeRoom();
    view.resize();
    view.follow(sim, 0, true);
    view.draw();
  });
  const progress = saved && (saved.index || saved.found.length || saved.medals.length);
  $('start').textContent = progress ? `Continue in world ${saved.index + 1}` : 'Play';
  $('fresh').hidden = !progress;
  $('start').disabled = false;
  requestAnimationFrame((t) => { last = t; loop(t); });
}

boot();
