// Career quest: a creature-collecting-RPG take on the CV. Content comes from the
// #cv-data JSON that _layouts/game.html renders from _data/data.yml.
import * as T from './lib/three.min.js';
import { createWorld, BLOCKED } from './world.js';
import { createBattle } from './battle.js';
import { person, badge, HERO } from './models.js';
import { createPost } from './post.js';
import { createMotes } from './motes.js';
import { createFx } from './fx.js';
import { createLife } from './life.js';
import { createMirror } from './mirror.js';
import { createSky } from './sky.js';
import { U } from './materials.js';
import { creature } from './creatures.js';
import { ui, wait, el, arrows, isCalm } from './ui.js';
import { sound } from './sound.js';

const $ = id => document.getElementById(id);
const cv = JSON.parse($('cv-data').textContent);
const canvas = $('game');
const DIRS = { up: [0, 1, Math.PI], down: [0, -1, 0], left: [-1, 0, -Math.PI / 2], right: [1, 0, Math.PI / 2] };
const KEYS = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
const WALK = 4.6, RUN = 8;

/* ---------- Progress ---------- */
const SAVE = 'career-quest';
const store = { seen: [], caught: [], sound: true };
try { Object.assign(store, JSON.parse(localStorage.getItem(SAVE)) || {}); } catch (e) { /* start fresh */ }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(store)); } catch (e) { /* storage unavailable */ } };

boot().catch(err => {
  console.error(err);
  document.body.classList.add('failed');
});

async function boot() {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const post = createPost(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  await document.fonts.load('600 32px "Fredoka"').catch(() => {});

  /* ---------- Scene ---------- */
  const world = createWorld(cv);
  const motes = createMotes(), fx = createFx(), life = createLife(world, fx);
  const battle = createBattle(), mirror = createMirror(renderer, -0.2);
  const scene = new T.Scene();
  scene.fog = new T.Fog('#cfeaf0', 30, 64);
  scene.background = new T.Color('#cfeaf0');
  const dome = createSky();
  scene.add(dome.mesh, world.group, motes.points, fx.points, life.group);
  const sky = new T.HemisphereLight('#ffffff', '#6f9a63', 1.6);
  const sun = new T.DirectionalLight('#ffffff', 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3.5;
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 70 });
  scene.add(sky, sun, sun.target);
  const camera = new T.PerspectiveCamera(32, 1, 0.5, 120);

  const DAY = [
    { at: 0, sky: '#ffe3cf', ground: '#8fa876', sun: '#ffd3a0', fog: '#ffe6cf', tint: '#fff7ee', top: '#62b2ee', level: 3.0, amb: 1.75, x: 10, y: 8 },
    { at: 0.3, sky: '#dff1ff', ground: '#93b87c', sun: '#fff3dc', fog: '#d2ecf4', tint: '#ffffff', top: '#3f9fe8', level: 3.3, amb: 1.75, x: 6, y: 13 },
    { at: 0.62, sky: '#fbeadc', ground: '#96a87a', sun: '#ffdca6', fog: '#ffe2bd', tint: '#fff6e8', top: '#5fa0e0', level: 3.2, amb: 1.6, x: -8, y: 9 },
    { at: 1, sky: '#8f9be0', ground: '#59647f', sun: '#ffa673', fog: '#a99bc9', tint: '#f3efff', top: '#5a62b4', level: 1.7, amb: 1.45, x: -12, y: 5 },
  ].map(k => { for (const c of ['sky', 'ground', 'sun', 'fog', 'tint', 'top']) k[c] = new T.Color(k[c]); return k; });
  function setDaylight(v, focus) {
    let i = 0;
    while (i < DAY.length - 2 && DAY[i + 1].at <= v) i++;
    const a = DAY[i], b = DAY[i + 1], t = Math.min(1, Math.max(0, (v - a.at) / (b.at - a.at)));
    const mix = (p, q) => p + (q - p) * t;
    sky.color.lerpColors(a.sky, b.sky, t);
    sky.groundColor.lerpColors(a.ground, b.ground, t);
    scene.fog.color.lerpColors(a.fog, b.fog, t);
    scene.background.copy(scene.fog.color);
    dome.haze.copy(scene.fog.color);
    dome.top.lerpColors(a.top, b.top, t);
    dome.mesh.position.set(focus.x, 0, focus.z);
    post.final.uTint.value.lerpColors(a.tint, b.tint, t);
    sky.intensity = mix(a.amb, b.amb);
    sun.color.lerpColors(a.sun, b.sun, t);
    sun.intensity = mix(a.level, b.level);
    // Snapped so shadow edges do not crawl as the light follows the player
    const x = Math.round(focus.x), z = Math.round(focus.z);
    sun.position.set(x + mix(a.x, b.x), mix(a.y, b.y) + 6, z + 9);
    sun.target.position.set(x, 0, z);
    U.night.value = v;
    U.sun.value.subVectors(sun.position, sun.target.position).normalize();
    U.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity / 3);
    U.skyColor.value.copy(sky.color).lerp(scene.fog.color, 0.35);
    post.final.uGlow.value = 0.3 + 0.5 * v;
  }

  /* ---------- Player ---------- */
  const hero = person(HERO);
  scene.add(hero);
  const me = { x: 0, r: 0, fromX: 0, fromR: 0, t: 1, dir: 'up', path: [], goal: null, phase: 0, moving: false };
  const held = [];
  let running = false, buddy = null, chapter = null, mode = 'title', inBattle = false;

  function place(x, r, dir = 'up') {
    Object.assign(me, { x, r, fromX: x, fromR: r, t: 1, dir, path: [], goal: null });
    if (buddy) Object.assign(buddy, { x, r: r - 1, fromX: x, fromR: r - 1 });
  }
  const seen = id => store.seen.includes(id);
  const stops = world.items.filter(i => !['npc', 'sign'].includes(i.kind));
  const badges = world.list.filter(c => c.kind !== 'home');
  const hasBadge = c => stops.filter(s => s.chapter === c).every(s => seen(s.id));
  const nextStop = () => stops.find(s => !seen(s.id));
  place(...world.spawn);

  function setBuddy(name) {
    if (buddy) scene.remove(buddy.mesh);
    const mesh = creature(name).build();
    mesh.scale.setScalar(0.62);
    scene.add(mesh);
    // On the tile the player just left, or one behind if they have not moved yet
    const x = me.fromX, r = x === me.x && me.fromR === me.r ? me.r - 1 : me.fromR;
    buddy = { mesh, x, r, fromX: x, fromR: r };
  }
  for (const s of world.spots) s.done = store.caught.includes(s.name);
  store.caught = store.caught.filter(n => world.spots.some(s => s.name === n));
  if (store.caught.length) setBuddy(store.caught[store.caught.length - 1]);

  const busy = () => mode !== 'play' || ui.talking || evolving || inBattle || $('menu').open;

  function step(dir) {
    me.dir = dir;
    const [dx, dr] = DIRS[dir], x = me.x + dx, r = me.r + dr;
    if (world.kindAt(x, r) === BLOCKED) return false;
    if (buddy) Object.assign(buddy, { fromX: buddy.x, fromR: buddy.r, x: me.x, r: me.r });
    Object.assign(me, { fromX: me.x, fromR: me.r, x, r, t: 0 });
    return true;
  }
  const toward = (x, r) => (r > me.r ? 'up' : r < me.r ? 'down' : x > me.x ? 'right' : 'left');
  const facing = () => { const [dx, dr] = DIRS[me.dir]; return world.itemAt(me.x + dx, me.r + dr); };

  function walkTo(item) {
    const path = world.route([me.x, me.r], item.stands);
    if (path) { me.path = path; me.goal = item; if (!path.length && me.t === 1) arrive(); }
  }
  function arrive() {
    const item = me.goal;
    me.goal = null;
    if (!item) return;
    const [a, b, c, d] = item.area;
    me.dir = toward(Math.min(b, Math.max(a, me.x)), Math.min(d, Math.max(c, me.r)));
    interact(item);
  }
  function landed() {
    const c = world.chapterAt(me.r);
    if (c !== chapter) {
      chapter = c;
      ui.banner(c.name, c.sub);
      sound.play('zone');
    }
    const spot = world.spots.find(s => !s.done && s.x === me.x && s.r === me.r);
    if (spot) { me.path = []; me.goal = null; encounter(spot); }
  }

  /* ---------- Story ---------- */
  const sentences = text => text.trim().replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z])/);

  const HINTS = {
    home: ['Off to see the world? Head north. Every stop along the road is a chapter of the CV.', 'And if the grass rustles, step in. Part of the stack is hiding in there!'],
    campus: ['Each of these stands holds a degree. The big door is where the research and teaching happened.', 'The red bridge up north is the way into industry.'],
    contact: ['Shh, agents on the line! Low latency is taken very seriously around here.'],
    tower: ['Up in this tower, a backend engineer once evolved. I saw it with my own eyes!'],
    projects: ['These are the side quests. Take a look at each stand to see what it does.'],
    hall: ['You made it to the end of the road! For now, anyway. Go in and say hello.'],
  };

  const STORY = {
    async home() {
      await ui.say(sentences(cv.about.summary), { speaker: cv.name });
      if (!seen('place:Home')) await ui.say('Tiago packed a bag of commit orbs and set off north!');
    },
    async study({ study, chapter: c }) {
      await ui.say(`${study.degree}, ${study.time}.`, { speaker: c.name });
      if (study.details) await ui.say(`${study.details}.`, { speaker: c.name });
      if (study.award) await ui.say(`Awarded: ${study.award.replace(' | ', ', ')}.`, { speaker: c.name });
    },
    async job({ chapter: c }) {
      const { job } = c, at = { speaker: job.company };
      const roles = job.roles ? [...job.roles].reverse() : [{ title: job.role, time: job.time }];
      await ui.say(`${roles[0].title}, ${roles[0].time}.`, at);
      for (let i = 1; i < roles.length; i++) {
        await ui.say(`What? ${roles[i - 1].title} is evolving!`);
        await evolve();
        cheering = true;
        await ui.say(`${roles[i - 1].title} evolved into ${roles[i].title}! ${roles[i].time}.`);
        cheering = false;
      }
      await ui.say(sentences(job.details), at);
      if (job.tags) await ui.say({ text: 'Moves used here:', tags: job.tags }, at);
    },
    async project({ project }) {
      await ui.say(project.tagline, { speaker: project.title });
      if (project.link) {
        await ui.choose(`Open ${project.title} in a new tab?`, [
          { label: 'Open it', href: project.link }, { label: 'Keep walking' },
        ], { speaker: project.title });
      }
    },
    async contact() {
      const left = badges.filter(b => b.kind !== 'contact' && !hasBadge(b)).length;
      await ui.say(left
        ? `The guest book is open. There ${left === 1 ? 'is 1 badge' : `are ${left} badges`} still out there, but you are welcome anyway.`
        : 'Every badge collected! That is the whole career so far. Thanks for walking it.');
      const links = [
        { label: 'Email', hint: cv.email, href: `mailto:${cv.email}` },
        { label: 'LinkedIn', hint: cv.linkedin, href: `https://linkedin.com/in/${cv.linkedin}` },
        { label: 'GitHub', hint: cv.github, href: `https://github.com/${cv.github}` },
        { label: 'One-page CV', hint: 'PDF', href: cv.pdf },
        { label: 'Done', value: 'done' },
      ];
      while (await ui.choose('How would you like to get in touch?', links, { speaker: cv.name }) !== 'done');
    },
    async sign({ chapter: c, next }) {
      await ui.say([`North: ${next.name}. ${next.sub}.`, `South: ${c.name}. ${c.sub}.`], { speaker: 'Signpost' });
    },
    async npc({ chapter: c }) {
      await ui.say(HINTS[c.style || c.kind] || HINTS.home);
    },
  };

  async function interact(item) {
    if (busy()) return;
    held.length = 0;
    sound.play('ok');
    const had = hasBadge(item.chapter);
    scene_ = item;
    await STORY[item.kind](item);
    if (stops.includes(item) && !seen(item.id)) {
      store.seen.push(item.id);
      save();
      if (item.chapter.kind !== 'home' && !had && hasBadge(item.chapter)) {
        sound.play('win');
        cheering = true;
        refreshHud();
        showPrize(badges.indexOf(item.chapter));
        confetti();
        await ui.say({ text: `Tiago earned the ${item.chapter.name} badge!` });
        cheering = false;
        scene.remove(prize.mesh);
        prize.mesh.children.forEach(m => m.geometry.dispose());
        prize = null;
      }
    }
    ui.close();
    scene_ = null;
    refreshHud();
    canvas.focus();
  }

  // `scene_` is what the camera is framing during dialogue
  let scene_ = null, cheering = false, evolving = 0, prize = null, parade = null;
  // The badge just earned, held up over Tiago's head
  function showPrize(i) {
    prize = { mesh: badge(COLORS[i % COLORS.length]), age: 0, next: 0.9, last: badges.every(hasBadge) };
    scene.add(prize.mesh);
    $('badges').children[i].classList.add('fresh');
  }
  // The whole Stackdex, circling Tiago above the grass
  function showParade() {
    parade = { age: 0, meshes: world.spots.map(s => creature(s.name).build()) };
    parade.meshes.forEach(m => { m.scale.setScalar(0.001); scene.add(m); });
    if (buddy) buddy.mesh.visible = false;
  }
  const PARTY = ['#ff6f7d', '#ffd35a', '#5fd0b8', '#5b9bd5', '#b58cff', '#ffffff'];
  function confetti() {
    for (let i = 0; i < 3; i++) setTimeout(() => fx.burst({ at: tip.set(hero.position.x + (i - 1) * 0.9, 1.3, hero.position.z + 0.3), count: 34, colors: PARTY, speed: 2.1, up: 5, gravity: 5.5, drag: 1.4, life: [1.3, 2.3], size: [0.09, 0.16], shape: 'chip' }), i * 180);
  }
  async function evolve() {
    ui.close();
    sound.play('win');
    evolving = 1;
    document.body.classList.add('evolving');
    await wait(isCalm() ? 300 : 1700);
    evolving = 0;
    document.body.classList.remove('evolving');
    hero.scale.setScalar(1);
    fx.burst({ at: tip.copy(hero.position).setY(0.9), count: 60, colors: ['#fff3b0', '#ffd35a', '#ffffff'], speed: 3.6, up: 2.4, gravity: 2, drag: 2, life: [0.6, 1.2], size: [0.14, 0.3], shape: 'star', glow: 1.8 });
  }

  async function encounter(spot) {
    held.length = 0;
    inBattle = 'intro';
    sound.play('wild');
    await curtain(true, 'stripes');
    inBattle = true;
    document.body.classList.add('battling');
    const usedAt = cv.experiences.filter(e => (e.tags || []).some(t => t.toLowerCase() === spot.name.toLowerCase())).map(e => e.company);
    const fight = battle.run(spot.name, usedAt);
    curtain(false, 'stripes');
    const result = await fight;
    await curtain(true);
    if (result === 'caught') {
      spot.done = true;
      spot.mesh.scale.y = 1;
      if (!store.caught.includes(spot.name)) store.caught.push(spot.name);
      save();
      setBuddy(spot.name);
    }
    inBattle = false;
    document.body.classList.remove('battling');
    refreshHud();
    await curtain(false);
    if (result === 'caught' && store.caught.length === world.spots.length) {
      sound.play('win');
      showParade();
      cheering = true;
      scene_ = { box: { min: { x: me.x }, max: { x: me.x } } };
      confetti();
      await ui.say(`The Stackdex is complete! All ${world.spots.length} of Tiago's core technologies, caught.`);
      ui.close();
      cheering = false;
      scene_ = null;
      for (const m of parade.meshes) { scene.remove(m); m.children.forEach(k => k.geometry.dispose()); }
      parade = null;
      if (buddy) buddy.mesh.visible = true;
    }
    canvas.focus();
  }

  async function curtain(closed, style = '') {
    const c = $('curtain');
    c.className = style;
    void c.offsetWidth;
    c.classList.toggle('closed', !closed);
    void c.offsetWidth;
    c.classList.add('animate');
    c.classList.toggle('closed', closed);
    await wait(isCalm() ? 60 : 480);
  }

  /* ---------- HUD and menu ---------- */
  const COLORS = ['#5b9bd5', '#e8804f', '#5fb8a8', '#d9a93a', '#a474d6', '#d65c78', '#6dae52'];
  function gem(i, earned) {
    const span = el('span', { className: 'gem' + (earned ? ' earned' : '') });
    span.style.setProperty('--gem', COLORS[i % COLORS.length]);
    return span;
  }
  function refreshHud() {
    $('badges').replaceChildren(...badges.map((b, i) => gem(i, hasBadge(b))));
    $('badges').setAttribute('aria-label', `${badges.filter(hasBadge).length} of ${badges.length} badges`);
    $('dex-count').textContent = `${store.caught.length}/${world.spots.length}`;
    const n = nextStop();
    $('next').hidden = !n;
    if (n) $('next-name').textContent = n.label;
  }

  let thumbs = null;
  function makeThumbs() {
    const r2 = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    r2.setSize(160, 160, false);
    const clouds = U.clouds.value;
    U.clouds.value = 0;
    const s = new T.Scene(), cam = new T.PerspectiveCamera(28, 1, 0.1, 20);
    const light = new T.DirectionalLight('#ffffff', 2);
    light.position.set(3, 5, 4);
    s.add(new T.HemisphereLight('#ffffff', '#a9a0b8', 1.7), light);
    cam.position.set(1, 1.5, 3.7);
    cam.lookAt(0, 0.68, 0);
    thumbs = {};
    for (const { name } of world.spots) {
      const m = creature(name).build();
      s.add(m);
      r2.render(s, cam);
      thumbs[name] = r2.domElement.toDataURL();
      s.remove(m);
    }
    U.clouds.value = clouds;
    r2.dispose();
    r2.forceContextLoss();
  }

  function openMenu() {
    if (busy()) return;
    held.length = 0;
    me.path = []; me.goal = null;
    if (!thumbs) makeThumbs();
    $('travel').replaceChildren(...world.list.map(c => {
      const i = badges.indexOf(c);
      const b = el('button', { type: 'button' }, i < 0 ? el('span', { className: 'gem none' }) : gem(i, hasBadge(c)),
        el('span', { textContent: c.name }), el('small', { textContent: c.sub }));
      b.addEventListener('click', () => { $('menu').close(); travel(c); });
      return b;
    }));
    $('dex').replaceChildren(...world.spots.map(s => {
      const got = store.caught.includes(s.name), info = creature(s.name);
      return el('li', { className: got ? 'got' : '', title: got ? `${info.kind}. ${info.entry}` : 'Still in the tall grass' },
        el('img', { src: thumbs[s.name], alt: '', width: 72, height: 72 }), el('span', { textContent: got ? s.name : '???' }));
    }));
    $('menu').showModal();
  }
  async function travel(c) {
    mode = 'travel';
    await curtain(true);
    place(17, c.r0 + (c.kind === 'home' ? 3 : 1));
    chapter = null;
    snap = true;
    landed();
    await curtain(false);
    mode = 'play';
    canvas.focus();
  }
  $('menu-btn').addEventListener('click', openMenu);
  $('menu-close').addEventListener('click', () => $('menu').close());
  $('menu').addEventListener('click', e => { if (e.target === $('menu')) $('menu').close(); });
  $('menu').addEventListener('close', () => { $('reset').textContent = 'Start over'; });
  $('reset').addEventListener('click', () => {
    if ($('reset').textContent === 'Start over') { $('reset').textContent = 'Erase progress?'; return; }
    store.seen = []; store.caught = [];
    save();
    location.reload();
  });
  const setSound = on => {
    sound.set(on);
    document.querySelectorAll('.sound').forEach(n => { n.textContent = `Sound: ${on ? 'on' : 'off'}`; n.setAttribute('aria-pressed', on); });
  };
  if (!store.sound) setSound(false);
  for (const b of document.querySelectorAll('.sound')) b.addEventListener('click', () => {
    setSound(!sound.on);
    sound.play('ok');
    store.sound = sound.on;
    save();
  });
  $('next').addEventListener('click', () => { if (!busy()) { walkTo(nextStop()); canvas.focus(); } });
  arrows($('travel'));

  /* ---------- Input ---------- */
  document.addEventListener('keydown', e => {
    if (mode === 'title' || $('menu').open || e.metaKey || e.ctrlKey || e.altKey) return;
    const onControl = e.target.closest && e.target.closest('button, a');
    running = e.shiftKey;
    const dir = KEYS[e.code];
    if (dir && !ui.talking) {
      e.preventDefault();
      if (onControl) canvas.focus();
      if (!held.includes(dir)) held.unshift(dir);
      me.path = []; me.goal = null;
      // Step right away: a quick tap can be released before the next frame
      if (!e.repeat && !busy() && me.t === 1) step(dir);
      return;
    }
    const act = e.key === 'Enter' || e.key === ' ' || e.code === 'KeyZ' || e.code === 'KeyE';
    if (act) {
      if (onControl) { if (e.key.length === 1 && e.key !== ' ' && !e.repeat) onControl.click(); return; }
      e.preventDefault();
      if (e.repeat) return;
      if (ui.talking) { ui.advance(); return; }
      if (!busy() && me.t === 1 && facing()) { me.path = []; interact(facing()); }
    } else if ((e.key === 'Escape' || e.code === 'KeyM') && !e.repeat) { e.preventDefault(); openMenu(); }
    else if (e.code === 'KeyN' && !e.repeat && !busy() && nextStop()) walkTo(nextStop());
  });
  document.addEventListener('keyup', e => {
    running = e.shiftKey;
    const i = held.indexOf(KEYS[e.code]);
    if (i >= 0) held.splice(i, 1);
  });
  window.addEventListener('blur', () => { held.length = 0; });

  const ray = new T.Raycaster(), mouse = new T.Vector2(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function pick(e) {
    mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    ray.setFromCamera(mouse, camera);
    let best = null, dist = Infinity;
    for (const item of world.items) {
      if (ray.ray.intersectBox(item.box, hit)) {
        const d = hit.distanceTo(camera.position);
        if (d < dist) { dist = d; best = item; }
      }
    }
    if (best) return { item: best };
    return ray.ray.intersectPlane(floor, hit) ? { tile: [Math.round(hit.x), Math.round(-hit.z)] } : {};
  }
  canvas.addEventListener('pointerdown', e => {
    if (ui.talking) { ui.advance(); return; }
    if (busy()) return;
    const { item, tile } = pick(e);
    if (item) walkTo(item);
    else if (tile && world.kindAt(...tile) !== BLOCKED) {
      const path = world.route([me.x, me.r], [tile]);
      if (path) { me.path = path; me.goal = null; }
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') canvas.style.cursor = !busy() && pick(e).item ? 'pointer' : '';
  });
  $('dialog').addEventListener('click', e => { if (!e.target.closest('button, a')) ui.advance(); });

  /* ---------- Loop ---------- */
  let fitW = 0, fitH = 0;
  // Checked every frame: Safari settles on its size late, and not always with a resize event
  function fit() {
    if (innerWidth === fitW && innerHeight === fitH) return;
    fitW = innerWidth; fitH = innerHeight;
    post.resize();
    camera.aspect = fitW / fitH;
    camera.updateProjectionMatrix();
    battle.resize(fitW, fitH);
  }
  fit();

  let lastStride = 0, odd = false;
  const view = new T.Vector3(), focus = new T.Vector3(), want = new T.Vector3(), tip = new T.Vector3();
  let snap = true, last = performance.now(), time = 0, evening = false;
  const turn = (from, to, k) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;

  function movePlayer(dt) {
    const free = !busy();
    const speed = running || me.path.length > 3 ? RUN : WALK;
    let budget = dt * speed;
    me.moving = false;
    while (budget > 0) {
      if (me.t < 1) {
        const use = Math.min(budget, 1 - me.t);
        me.t += use; budget -= use; me.moving = true;
        if (me.t > 0.9999) { me.t = 1; landed(); }
        continue;
      }
      if (!free || busy()) break;
      if (me.path.length) {
        const [x, r] = me.path.shift();
        if (!step(toward(x, r))) { me.path = []; me.goal = null; break; }
        if (!me.path.length && me.goal) me.pending = true;
      } else if (me.pending) { me.pending = false; arrive(); break; }
      else if (held.length) { if (!step(held[0])) break; }
      else break;
    }
    me.phase += dt * speed * 3;
  }

  function frame(now) {
    fit();
    post.measure(now - last);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    U.time.value = isCalm() ? 0 : time;
    if (inBattle) sound.scene('battle');
    if (inBattle === true) {
      U.night.value = U.clouds.value = 0;
      U.sun.value.set(-0.48, 0.73, 0.48);
      U.sunColor.value.set('#fff0d2');
      U.skyColor.value.set('#a8dcf4');
      post.final.uTint.value.set(1, 1, 1);
      post.final.uGlow.value = 0.3;
      battle.update(dt, canvas.height);
      post.render(battle.scene, battle.camera, { blur: 1, focus: battle.focus() });
      $('prompt').hidden = true;
      requestAnimationFrame(frame);
      return;
    }

    movePlayer(dt);
    const ease = 1 - Math.exp(-dt * 14);
    const x = me.fromX + (me.x - me.fromX) * me.t, r = me.fromR + (me.r - me.fromR) * me.t;
    hero.position.set(x, 0, -r);
    hero.rotation.y = evolving ? hero.rotation.y + dt * 16 : turn(hero.rotation.y, cheering ? 0 : DIRS[me.dir][2], ease);
    if (evolving) hero.scale.setScalar(isCalm() ? 1 : 1 + Math.abs(Math.sin(time * 9)) * 0.45);
    if (cheering && !isCalm()) hero.userData.cheer(time);
    else { hero.position.y = 0; hero.userData.walk(me.phase, me.moving ? 1 : 0); }
    if (!isCalm()) hero.userData.idle(time);
    if (parade) {
      parade.age += dt;
      const calm = isCalm(), n = parade.meshes.length;
      parade.meshes.forEach((m, i) => {
        // One pops in after another
        const t = calm ? 1 : Math.min(1, Math.max(0, parade.age * 1.6 - i * 0.16)), pop = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
        const a = i / n * Math.PI * 2 + (calm ? 0 : time * 0.5);
        m.position.set(hero.position.x + Math.sin(a) * (camera.aspect < 0.8 ? 1.55 : 2.05), 0.85 - Math.cos(a) * 0.5 + (calm ? 0 : Math.abs(Math.sin(time * 4 + i * 1.3)) * 0.22), hero.position.z + Math.cos(a) * 1.75);
        m.rotation.y = Math.sin(a) * 0.5;
        m.scale.setScalar(Math.max(0.001, (camera.aspect < 0.8 ? 0.48 : 0.58) * pop));
        if (t > 0 && !m.userData.shown) {
          m.userData.shown = true;
          fx.burst({ at: tip.copy(m.position), count: 9, colors: ['#ffffff', '#fff3b0', '#9fe8ff'], speed: 1.4, up: 1, gravity: 1, drag: 2, life: [0.4, 0.8], size: [0.12, 0.24], shape: 'star', glow: 1.8 });
        }
      });
    }
    if (prize) {
      prize.age += dt;
      const t = isCalm() ? 1 : Math.min(1, prize.age / 0.7), pop = 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
      prize.mesh.position.set(hero.position.x, 1.2 + 0.85 * pop + (isCalm() ? 0 : Math.sin(time * 2.4) * 0.04), hero.position.z + 0.1);
      prize.mesh.scale.setScalar(Math.max(0.001, 1.25 * pop));
      prize.mesh.rotation.y = isCalm() ? 0 : (1 - t) ** 2 * 12 + Math.sin(time * 1.7) * 0.5;
      if (Math.random() < dt * 9) fx.burst({ at: tip.copy(prize.mesh.position), count: 1, colors: ['#ffffff', '#fff3b0'], speed: 0.3, up: 0.3, gravity: 0, spread: 0.9, life: [0.4, 0.8], size: [0.1, 0.2], shape: 'star', glow: 1.8 });
      // Every badge collected: fireworks over the plaza
      if (prize.last && !isCalm() && prize.age > prize.next) {
        prize.next = prize.age + 0.32 + Math.random() * 0.3;
        const hue = PARTY[Math.floor(Math.random() * PARTY.length)], side = Math.random() < 0.5 ? -1 : 1;
        fx.burst({ at: tip.set(hero.position.x + side * (1.4 + Math.random() * (camera.aspect < 0.8 ? 1.2 : 5)), 2.2 + Math.random() * 2.4, hero.position.z + 0.4 + Math.random()), count: 42, colors: [hue, hue, '#ffffff'], speed: 4.4, round: true, gravity: 1.3, drag: 2.2, life: [0.9, 1.5], size: [0.16, 0.3], shape: 'star', glow: 2 });
      }
    }
    if (evolving) {
      const a = time * 14, y = (time * 1.6) % 2.2;
      fx.burst({ at: tip.set(hero.position.x + Math.cos(a) * 0.8, y, hero.position.z + Math.sin(a) * 0.8), count: 2, colors: ['#fff3b0', '#9fe8ff', '#ffffff'], speed: 0.2, up: 0.8, gravity: -1, life: [0.4, 0.9], size: [0.12, 0.26], shape: 'star', glow: 1.8 });
    }
    // Dust on the road, clippings in the long grass
    const stride = Math.floor(me.phase / Math.PI);
    if (me.moving && stride !== lastStride) {
      const grass = world.kindAt(me.x, me.r) === 2;
      fx.burst({ at: tip.set(x, 0.1, -r), count: grass ? 6 : 3, colors: grass ? ['#7fc653', '#a4de5c', '#3f8f42'] : ['#f3e2bd', '#e3c795'], speed: grass ? 1.3 : 0.5, up: grass ? 2.4 : 0.6, gravity: grass ? 6 : 0.2, life: [0.35, 0.7], size: grass ? [0.07, 0.13] : [0.16, 0.3], shape: grass ? 'chip' : 'soft', alpha: grass ? 1 : 0.45, grow: grass ? 0 : 1 });
    }
    lastStride = stride;
    U.feet.value[0].set(x, -r);
    if (buddy) {
      const bx = buddy.fromX + (buddy.x - buddy.fromX) * me.t, br = buddy.fromR + (buddy.r - buddy.fromR) * me.t;
      const dx = x - bx, dz = r - br;
      buddy.mesh.position.set(bx, me.moving && !isCalm() ? Math.abs(Math.sin(me.phase)) * 0.14 : 0, -br);
      U.feet.value[1].set(bx, -br);
      if (dx || dz) buddy.mesh.rotation.y = turn(buddy.mesh.rotation.y, Math.atan2(dx, -dz), ease);
    }
    world.tick(time, isCalm(), hero.position, ease, scene_);

    const narrow = camera.aspect < 0.8, wide = camera.aspect > 1.9;
    if (mode === 'title') {
      // Slow drift over the map behind the title, turning back before the Contact
      // sign ends up behind the text
      const t = isCalm() ? 0.36 : 0.5 - Math.cos(time * 0.035 + 0.9) * 0.5;
      want.set(17.5, 0, -(12 + t * (world.H - 50)));
    } else want.set(Math.min(21, Math.max(14, x)), 0, -r - 0.8);
    if (narrow) want.x = mode === 'title' ? 17.5 : x;
    // Three framings: overview, close-up while talking, low glide on the title.
    // Each is [height, distance back, look-at height].
    const tight = parade && fitH < 400; // the whole circle has to fit above the panel
    const zoom = tight ? 1.4 : narrow ? 1.3 : wide ? 1.08 : 1.18;
    const talking = scene_ && (ui.talking || evolving) && !prize?.last && mode === 'play';
    const shot = mode === 'title' ? [4.3, 12.5, 3.1] : talking ? [6.1 * zoom, 8.4 * zoom, 0.1] : [12.4 * zoom, 13.6 * zoom, 0.6];
    if (talking) {
      const { min, max } = scene_.box;
      want.set(x * 0.65 + (min.x + max.x) * 0.175, 0, -r + (tight ? 1.5 : 0.5));
      if (narrow) want.x = x;
    }
    if (snap) { focus.copy(want); view.set(...shot); snap = false; } else {
      focus.lerp(want, 1 - Math.exp(-dt * (talking ? 3.2 : 7)));
      view.lerp(tip.set(...shot), isCalm() ? 1 : 1 - Math.exp(-dt * 3.2));
    }
    camera.position.set(focus.x, view.x, focus.z + view.y);
    camera.lookAt(focus.x, view.z, focus.z);
    U.clouds.value = 1;
    setDaylight(Math.min(1, Math.max(0, (-focus.z - 8) / (world.H - 32))), focus);
    if (mode === 'title') evening = false;
    else if (Math.abs(U.night.value - 0.78) > 0.03) evening = U.night.value > 0.78;
    if (!inBattle) sound.scene(evening ? 'dusk' : 'day');
    motes.update(focus, U.night.value, isCalm());
    life.update(dt, time, focus, U.night.value, isCalm());
    fx.update(dt, canvas.height);
    world.light(focus, U.night.value);
    const river = post.rich && world.water.some(w => Math.abs(w.position.z - focus.z) < 26);
    U.mirrored.value = river ? 1 : 0;
    renderer.shadowMap.autoUpdate = false;
    if (river) { world.detail(camera.position.z, true); mirror.render(scene, camera, post.size); }
    world.detail(camera.position.z, false);
    renderer.shadowMap.autoUpdate = (odd = !odd); // every other frame is plenty
    tip.set(hero.position.x, 0.7, hero.position.z);
    post.render(scene, camera, { focus: mode === 'title' ? 19 : tip.distanceTo(camera.position) });
    renderer.shadowMap.autoUpdate = true;

    const near = !busy() && !me.moving && !me.path.length ? facing() : null;
    $('prompt').hidden = !near;
    if (near) {
      near.box.getCenter(tip);
      tip.y = Math.min(near.box.max.y, 2.2) + 0.3;
      tip.z = near.box.max.z;
      tip.project(camera);
      $('prompt').style.transform = `translate(-50%, -100%) translate(${((tip.x + 1) / 2) * innerWidth}px, ${((1 - tip.y) / 2) * innerHeight}px)`;
      $('prompt-text').textContent = ['home', 'job', 'contact'].includes(near.kind) ? 'Go in' : near.label;
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Title ---------- */
  refreshHud();
  const fresh = !store.seen.length && !store.caught.length;
  $('start').textContent = fresh ? 'Start walking' : 'Continue';
  $('start').disabled = false;
  $('start').addEventListener('click', async () => {
    await curtain(true);
    mode = 'play';
    document.body.classList.add('playing');
    snap = true;
    canvas.focus();
    const lastSeen = stops.filter(s => seen(s.id)).pop();
    if (lastSeen) place(17, lastSeen.chapter.r0 + (lastSeen.chapter.kind === 'home' ? 3 : 1));
    landed();
    await curtain(false);
  });
  $('start').focus({ preventScroll: true });
  requestAnimationFrame(frame);
}
