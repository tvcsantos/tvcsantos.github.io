// Turns the CV data into worlds. No rendering in here: a level is plain data.
//
// Units are tiles. x grows to the right, y grows upwards, and the usual floor
// is y = 0. Blocks sit three tiles above the floor they are hit from.

export const key = (x, y) => (y + 64) * 4096 + x;

export function years(time = '') {
  const found = (time.match(/\d{4}/g) || []).map(Number);
  const from = found[0] ?? null;
  const to = /present/i.test(time) ? new Date().getFullYear() : (found.at(-1) ?? from);
  return [from, to];
}

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();

class Builder {
  constructor(theme, tags = []) {
    this.theme = theme;
    this.x = 0;
    this.heights = [];
    this.tiles = new Map();
    this.solids = [];
    this.coins = [];
    this.enemies = [];
    this.signs = [];
    this.posts = [];
    this.decor = [];
    this.lifts = [];
    this.medals = 0;
    this.tags = [...tags];
    this.skills = [...tags];
    this.spawn = { x: 2.5, y: 0 };
  }

  ground(n, h = 0) {
    for (let i = 0; i < n; i++) this.heights[this.x + i] = h;
    this.x += n;
  }

  gap(n) {
    for (let i = 0; i < n; i++) this.heights[this.x + i] = null;
    this.x += n;
  }

  tile(x, y, kind, extra) {
    this.tiles.set(key(x, y), { x, y, kind, bump: 0, ...extra });
  }

  // b brick, ? coin, s skill, h hard, space nothing
  row(x, y, pattern) {
    [...pattern].forEach((c, i) => {
      if (c === 'b') this.tile(x + i, y, 'brick');
      if (c === '?') this.tile(x + i, y, 'coin');
      if (c === 'h') this.tile(x + i, y, 'hard');
      if (c === 's') this.skill(x + i, y);
    });
  }

  // The next tag from the CV, or a plain coin block once they are all placed.
  skill(x, y) {
    if (this.tags.length) this.tile(x, y, 'skill', { label: this.tags.shift() });
    else this.tile(x, y, 'coin');
  }

  power(x, y, item) { this.tile(x, y, 'power', { item }); }

  line(x, y, n) {
    for (let i = 0; i < n; i++) this.coins.push({ x: x + i + 0.5, y: y + 0.5 });
  }

  arc(x, y, n, rise = 1.6) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      this.coins.push({ x: x + i + 0.5, y: y + 0.5 + Math.sin(t * Math.PI) * rise });
    }
  }

  // Three per world, in places that take some effort. Later calls give coins.
  medal(x, y) {
    if (this.medals < 3) this.coins.push({ x, y, medal: this.medals++ });
    else this.coins.push({ x, y });
  }

  checkpoint(x, y = 0) { this.posts.push({ x, y }); }

  bug(x, y = 0, extra) { this.enemies.push({ kind: 'bug', x, y, ...extra }); }
  fly(x, y) { this.enemies.push({ kind: 'fly', x, y }); }

  aliased(x1, x2, y = 0) {
    const pair = `${this.x}:${x1}`;
    this.bug(x1, y, { pair });
    this.bug(x2, y, { pair });
  }

  crusher(x) { this.enemies.push({ kind: 'crusher', x, y: 6.2 }); }

  solid(kind, x, y, w, h, extra) {
    const s = { kind, x, y, w, h, ...extra };
    this.solids.push(s);
    return s;
  }

  // Two platforms, one value: push one down and the other goes up.
  lift(x1, x2, y, w = 2.6, range = 1.5) {
    const i = this.lifts.length;
    this.solid('lift', x1, y, w, 0.45, { oneWay: true, lift: i, end: 1 });
    this.solid('lift', x2, y, w, 0.45, { oneWay: true, lift: i, end: -1 });
    this.lifts.push({ off: 0, range });
  }

  // The year is what the HUD should read by the time you get here.
  sign(x, card, board, year = null) {
    this.signs.push({ x, y: 0, card, board, year, from: this.signs.length ? x - 2.5 : 0, to: x + 7 });
  }

  dress(kind, x, extra) { this.decor.push({ kind, x, ...extra }); }

  done(extra) {
    const { theme, heights, tiles, solids, coins, enemies, signs, posts, decor, lifts, skills, spawn, medals } = this;
    return { theme, heights, tiles, solids, coins, enemies, signs, posts, decor, lifts, skills, spawn, medals, width: this.x, ...extra };
  }
}

/* ---------- Pieces of level, one list per theme ---------- */

const grass = [
  (b, x = b.x) => {
    b.ground(15);
    b.row(x + 3, 3, '?');
    b.row(x + 6, 3, 'b?b?b');
    b.row(x + 8, 7, '?');
    b.medal(x + 8.5, 9.4);
    b.bug(x + 11);
  },
  (b, x = b.x) => {
    b.gap(3);
    b.arc(x - 1, 1.4, 5);
    b.ground(6, 1);
    b.bug(x + 7, 1);
    b.ground(6, 2);
    b.line(x + 10, 3, 4);
    b.gap(4);
    b.arc(x + 14, 3, 6);
    b.medal(x + 17, 7.4);
    b.ground(5);
  },
  (b, x = b.x) => {
    b.ground(20);
    // Down this one is a room that is not on any map.
    b.solid('pipe', x + 3, 0, 2, 2, { warp: 'in' });
    b.bug(x + 7);
    b.bug(x + 9.5);
    b.solid('pipe', x + 12, 0, 2, 3, { warp: 'out' });
    b.row(x + 6, 3, 'b?b');
    b.row(x + 16, 3, '?b?');
    b.line(x + 6, 5, 3);
  },
];

const cave = [
  // A linked list: hop from node to node.
  (b, x = b.x) => {
    b.ground(3);
    b.gap(15);
    const nodes = [[4, 1], [8.2, 2.4], [12.4, 1.2]];
    nodes.forEach(([dx, y], i) => {
      b.solid('node', x + dx, y, 2.8, 0.7, { oneWay: true, next: nodes[i + 1] && { x: x + nodes[i + 1][0], y: nodes[i + 1][1] } });
      b.line(x + Math.round(dx), Math.ceil(y) + 2, 2);
    });
    b.medal(x + 11.4, 7.2);
    b.ground(4);
  },
  (b, x = b.x) => {
    b.ground(17);
    b.row(x + 3, 3, '?b?');
    b.aliased(x + 7, x + 12);
    b.row(x + 9, 3, 'b?b');
    b.row(x + 10, 7, '?');
    b.medal(x + 10.5, 9.4);
  },
  // Lifts that alias each other.
  (b, x = b.x) => {
    b.ground(3);
    b.gap(12);
    b.lift(x + 4.3, x + 9.8, 1);
    b.arc(x + 4, 4.5, 8, 1);
    b.medal(x + 11.1, 7.2);
    b.ground(3);
  },
  // Lecture hall.
  (b, x = b.x) => {
    b.ground(20);
    b.dress('blackboard', x + 7);
    b.solid('desk', x + 11, 0, 2, 1.1);
    b.solid('desk', x + 15, 0, 2, 1.1);
    b.line(x + 11, 2, 2);
    b.line(x + 15, 2, 2);
    b.row(x + 3, 3, '?');
    b.bug(x + 13.9);
    b.bug(x + 18);
  },
  (b, x = b.x) => {
    b.ground(4, 1);
    b.ground(4, 2);
    b.ground(5, 3);
    b.row(x + 9, 6, '?b?');
    b.bug(x + 11, 3);
    b.gap(3);
    b.arc(x + 12, 4, 5);
    b.ground(5, 1);
    b.ground(4);
  },
];

const sky = [
  // Speech bubbles.
  (b, x = b.x) => {
    b.ground(3);
    b.gap(14);
    b.solid('bubble', x + 4, 0.6, 3, 0.8, { oneWay: true, sag: 0, tint: 0 });
    b.solid('bubble', x + 8.6, 1.9, 3, 0.8, { oneWay: true, sag: 0, tint: 1 });
    b.solid('bubble', x + 13, 0.8, 3, 0.8, { oneWay: true, sag: 0, tint: 2 });
    b.skill(x + 5, 5);
    b.skill(x + 14, 5);
    b.line(x + 9, 4, 2);
    b.medal(x + 10.1, 7.2);
    b.ground(3);
  },
  (b, x = b.x) => {
    b.ground(16);
    b.row(x + 3, 3, 's');
    b.fly(x + 7, 1.4);
    b.row(x + 7, 3, 's');
    b.fly(x + 12, 2);
    b.medal(x + 9.5, 6.4);
    b.row(x + 11, 3, 's');
    b.line(x + 13, 1, 3);
  },
  // A ringing phone makes a good trampoline.
  (b, x = b.x) => {
    b.ground(9);
    b.solid('phone', x + 4, 0, 1.8, 0.8, { spring: 25 });
    b.row(x + 1, 3, 's');
    for (let i = 0; i < 4; i++) b.coins.push({ x: x + 4.9, y: 3.4 + i * 1.3 });
    b.solid('bubble', x + 8, 5.6, 3.4, 0.8, { oneWay: true, sag: 0, tint: 1 });
    b.row(x + 9, 9, 's');
    b.medal(x + 4.9, 10);
    b.gap(4);
    b.arc(x + 8, 1.4, 6);
    b.ground(7);
    b.bug(x + 17);
  },
  (b, x = b.x) => {
    b.ground(3);
    b.gap(12);
    b.solid('bubble', x + 3.4, 0.8, 3.2, 0.8, { oneWay: true, tint: 2, move: { axis: 'x', range: 7.6, speed: 0.75 } });
    b.skill(x + 8, 4);
    b.line(x + 11, 2, 3);
    b.ground(4);
  },
];

const road = [
  (b, x = b.x) => {
    b.ground(17);
    b.row(x + 3, 3, 's');
    b.bug(x + 8);
    b.row(x + 7, 3, 'bsb');
    b.bug(x + 13);
    b.row(x + 13, 3, 's');
    b.medal(x + 8.5, 7.6);
  },
  // Cars on workshop hoists.
  (b, x = b.x) => {
    b.ground(3);
    b.gap(13);
    b.solid('hoist', x + 3.8, -0.4, 3.4, 1.1, { oneWay: true, tint: 0, move: { axis: 'y', range: 2.2, speed: 1.1 } });
    b.solid('hoist', x + 11, -0.4, 3.4, 1.1, { oneWay: true, tint: 1, move: { axis: 'y', range: 2.2, speed: 1.1, phase: Math.PI } });
    b.skill(x + 9, 5);
    b.medal(x + 9.5, 7.6);
    b.line(x + 8, 3, 3);
    b.ground(3);
  },
  // Containers.
  (b, x = b.x) => {
    b.ground(19);
    b.solid('container', x + 3, 0, 3, 1.6, { tint: 0 });
    b.solid('container', x + 7, 0, 3, 1.6, { tint: 1 });
    b.solid('container', x + 7.4, 1.6, 3, 1.6, { tint: 2 });
    b.solid('container', x + 14, 0, 3, 1.6, { tint: 3 });
    b.skill(x + 4, 5);
    b.skill(x + 12, 3);
    b.bug(x + 12);
    b.line(x + 8, 4, 2);
    b.medal(x + 9, 7.4);
  },
  (b, x = b.x) => {
    b.ground(19);
    b.row(x + 2, 3, 's');
    b.crusher(x + 7);
    b.line(x + 6, 0, 2);
    b.row(x + 10, 3, 's');
    b.crusher(x + 14);
    b.line(x + 13, 0, 2);
    b.row(x + 17, 3, 's');
  },
  // Assembly line.
  (b, x = b.x) => {
    b.ground(3);
    b.gap(13);
    b.solid('carrier', x + 3.6, 0.2, 3.4, 1.1, { oneWay: true, tint: 2, move: { axis: 'x', range: 8.4, speed: 0.7 } });
    b.skill(x + 9, 5);
    b.arc(x + 11, 2.4, 4, 0.8);
    b.ground(3);
  },
];

/* ---------- Worlds ---------- */

function pipeExit(b) {
  const x = b.x;
  b.ground(16);
  b.row(x + 1, 0, 'h');
  b.row(x + 2, 0, 'hh');
  b.row(x + 2, 1, 'h');
  b.row(x + 3, 1, 'h');
  b.row(x + 3, 2, 'h');
  b.solid('exit', x + 9, 0, 9, 2.7);
  return x + 9;
}

const short = (degree) => {
  const word = degree.split(' ')[0];
  return /candidate/i.test(degree) ? word : word || degree;
};

function schoolWorld(data) {
  const b = new Builder('grass');
  const me = data.name;
  b.ground(12);
  b.sign(6, {
    eyebrow: data.tagline,
    title: me,
    body: clean(data.about.summary),
    tags: data.stack,
  }, { title: data.about.title, line: 'Start here' });

  const schools = [...data.education].reverse();
  const rewards = ['degree', 'cap'];
  schools.forEach((e, i) => {
    grass[i % grass.length](b);
    const x = b.x;
    b.ground(13);
    b.sign(x + 2, {
      eyebrow: e.time,
      title: e.degree,
      subtitle: e.university,
      body: clean(e.details),
      award: clean(e.award),
    }, { title: short(e.degree), line: String(years(e.time)[0] ?? '') }, years(e.time)[0]);
    b.power(x + 8, 3, rewards[i] || 'star');
    b.dress('campus', x + 8);
  });

  // The last degree hands out a star, so give it something to run through.
  const x = b.x;
  b.ground(24);
  for (let i = 0; i < 6; i++) b.bug(x + 6 + i * 2.6);
  b.line(x + 4, 1, 16);
  const exit = pipeExit(b);
  // The third medal is in the secret room.
  b.medals = 3;

  const all = data.education.flatMap((e) => years(e.time)).filter(Boolean);
  return b.done({
    exit,
    title: 'Student',
    subtitle: schools[0]?.university || '',
    time: all.length ? `${Math.min(...all)} — ${Math.max(...all)}` : '',
  });
}

const JOB_THEMES = [['cave', cave], ['sky', sky], ['road', road]];

function jobWorld(job, index, last) {
  const [theme, pieces] = JOB_THEMES[index % JOB_THEMES.length];
  const b = new Builder(theme, job.tags || []);
  const roles = job.roles ? [...job.roles].reverse() : [{ title: job.role, time: job.time }];

  b.ground(14);
  // The description covers the whole job, so with several roles it goes under
  // the company rather than under whichever title came first.
  const several = roles.length > 1;
  b.sign(5.5, {
    eyebrow: job.time,
    title: several ? job.company : roles[0].title,
    subtitle: several ? `${roles.map((r) => r.title).join(', then ')}` : job.company,
    body: clean(job.details),
  }, { title: job.company, line: job.time }, years(job.time)[0]);
  b.power(10, 3, 'coffee');

  // Keep adding pieces until every tag has a block; never fewer than one round.
  const plan = [];
  const trial = new Builder(theme, job.tags || []);
  for (let i = 0; i < pieces.length || (trial.tags.length && i < 40); i++) {
    const piece = pieces[i % pieces.length];
    piece(trial);
    plan.push(piece);
  }

  const every = Math.ceil(plan.length / roles.length);
  plan.forEach((piece, i) => {
    const role = i && i % every === 0 && roles[i / every];
    if (role) promotion(b, role, job);
    else if (i && i % 3 === 0) {
      b.checkpoint(b.x + 1);
      b.ground(3);
    }
    piece(b);
  });
  if (last) boss(b);
  const exit = pipeExit(b);
  return b.done({ exit, title: roles.at(-1).title, subtitle: job.company, time: job.time });
}

// The last job ends with the biggest bug of all.
function boss(b) {
  const x = b.x;
  b.ground(24);
  b.checkpoint(x + 2);
  b.power(x + 5, 3, 'coffee');
  b.row(x + 9, 3, 'bb');
  b.row(x + 18, 3, 'bb');
  b.enemies.push({ kind: 'boss', x: x + 17, y: 0, from: x + 7, to: x + 23 });
}

// The room under the first world: the main stack, one block each.
function secretRoom(data) {
  const b = new Builder('cave', data.stack);
  const low = Math.ceil(data.stack.length / 2);
  const x = 7;
  b.ground(x + low * 3 + 14);
  b.sign(4, {
    eyebrow: 'You found a secret',
    title: 'The toolbox',
    body: 'What I reach for most often. Hit every block to take it with you.',
  }, { title: 'Toolbox', line: 'Secret room' });
  for (let i = 0; i < low; i++) b.row(x + i * 3, 3, i < low - 1 ? 'sbb' : 's');
  for (let i = 0; i < data.stack.length - low; i++) b.row(x + 1 + i * 3, 7, 's');
  b.line(x, 5, low * 3 - 2);
  b.coins.push({ x: x + low * 3 + 3.5, y: 6.2, medal: 2 });
  b.solid('exit', b.x - 9, 0, 9, 2.7);
  return b.done({ exit: b.x - 9, title: 'The toolbox', subtitle: 'Secret room', time: '', secret: true });
}

function promotion(b, role, job) {
  const x = b.x;
  b.ground(26);
  b.sign(x + 3, {
    eyebrow: role.time,
    title: role.title,
    subtitle: job.company,
    body: `Promoted to ${role.title}.`,
  }, { title: 'Level up', line: String(years(role.time)[0] ?? '') }, years(role.time)[0]);
  b.power(x + 8, 3, 'star');
  for (let i = 0; i < 4; i++) b.bug(x + 14 + i * 2.8);
  b.line(x + 11, 1, 12);
}

// A project gets a hands-on exhibit if there is one with its name.
const EXHIBITS = {
  Pulse(b, x) {
    b.dress('pulse', x + 13);
    b.solid('garage', x + 13, 0, 3, 2.4);
    b.line(x + 13, 3, 3);
    b.medal(x + 14.5, 6.6);
    return 19;
  },
  Versu(b, x) {
    b.dress('versu', x + 10);
    b.medal(x + 10.5, 7.4);
    ['fix', 'feat', 'feat!'].forEach((label, i) => {
      b.tile(x + 7 + i * 3, 3, 'switch', { label, action: `versu:${i}` });
    });
    return 18;
  },
  RetroSync(b, x) {
    b.dress('retrosync', x + 11);
    [[6, 1.2], [8, 2.8], [10, 1.2], [12, 2.8], [14, 1.2], [16, 2.8]].forEach(([dx, y], slot) => {
      b.coins.push({ x: x + dx + 0.5, y, cartridge: true, slot });
    });
    return 20;
  },
  'v2c-any'(b, x) {
    b.dress('charger', x + 8);
    b.medal(x + 12.9, 5.6);
    b.tile(x + 8, 3, 'switch', { label: 'kW', action: 'charger' });
    b.solid('ev', x + 11, 0, 3.8, 1.35, {});
    return 19;
  },
};

function projectWorld(data) {
  const b = new Builder('garden');
  b.ground(4);
  data.projects.assignments.forEach((p, i) => {
    const x = b.x;
    const exhibit = EXHIBITS[p.title] || ((bb, xx) => {
      bb.dress('cabinet', xx + 10);
      bb.row(xx + 7, 3, '? ?');
      return 16;
    });
    b.sign(x + 3, {
      eyebrow: data.projects.title,
      title: p.title,
      body: clean(p.tagline),
      link: { href: p.link, label: `Open ${p.title}` },
    }, { title: p.title, line: '' });
    b.ground(exhibit(b, x));
    if (i < data.projects.assignments.length - 1) {
      const g = b.x;
      b.gap(3);
      b.arc(g - 1, 1.4, 5);
      b.ground(6, i % 2);
      b.bug(g + 6, i % 2);
      if (i % 2) b.gap(2);
    }
  });

  const x = b.x;
  b.ground(38);
  for (let i = 0; i < 5; i++) for (let j = 0; j <= i; j++) b.tile(x + 5 + i, j, 'hard');
  b.dress('castle', x + 25);
  return b.done({
    flag: x + 15,
    door: x + 25,
    initials: data.name.split(' ').map((w) => w[0]).join(''),
    title: data.projects.title,
    subtitle: 'and a flag to reach',
    time: '',
  });
}

export function buildWorlds(data) {
  const jobs = [...data.experiences].reverse();
  const worlds = [
    schoolWorld(data),
    ...jobs.map((job, i) => jobWorld(job, i, i === jobs.length - 1)),
    projectWorld(data),
  ];
  worlds.forEach((w, i) => { w.number = i + 1; });
  if (worlds[0].solids.some((s) => s.warp === 'in')) worlds[0].room = { ...secretRoom(data), number: 1 };
  return worlds;
}
