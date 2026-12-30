// The rules of the game: movement, collisions, enemies, blocks. Everything is
// plain data with no rendering, so it can run (and be tested) without a page.
// Whatever happens is reported through `events`, which the view drains.

import { key } from './levels.js';

const HALF = 0.34;
const TALL = [0.95, 1.5, 1.5];
const STEP = 1 / 120;

const JUMP = 18.6;
const G_RISE = 38;
const G_CUT = 85;
const G_FALL = 58;
const FALL_MAX = 20;
const WALK = 7;
const RUN = 9;

const STAR_TIME = 9;
const POUND = 27;

export class Sim {
  constructor(level, power = 0) {
    const own = structuredClone(level);
    Object.assign(this, {
      level: own,
      heights: own.heights,
      tiles: own.tiles,
      solids: own.solids,
      coins: own.coins,
      enemies: own.enemies,
      signs: own.signs,
      posts: own.posts,
      lifts: own.lifts,
      width: own.width,
    });
    this.time = 0;
    this.state = 'play';
    this.timer = 0;
    this.items = [];
    this.events = [];
    this.skills = [];
    this.count = 0;
    this.sign = -1;
    this.checkpoint = { ...own.spawn };
    this.hero = {
      x: own.spawn.x, y: own.spawn.y, vx: 0, vy: 0, face: 1,
      power, star: 0, safe: 0, on: null, grounded: true,
      coyote: 0, buffer: 0, air: false, boost: false, stride: 0, flips: 0,
      pound: 0, combo: 0,
    };
    for (const s of this.solids) Object.assign(s, { x0: s.x, y0: s.y, dx: 0, dy: 0 });
    for (const e of this.enemies) {
      Object.assign(e, { x0: e.x, y0: e.y, dir: -1, alive: true, awake: false, vy: 0, mode: 'idle', timer: 0 });
      e.w = { crusher: 1.15, boss: 1.15 }[e.kind] || 0.45;
      e.h = { crusher: 2.4, boss: 2 }[e.kind] || 0.8;
      if (e.kind === 'boss') Object.assign(e, { hp: 3, safe: 0, size: 1 });
    }
  }

  // The highest thing to stand on below a point, for the hero's shadow.
  floorBelow(x, y) {
    let best = -Infinity;
    const ix = Math.floor(x);
    for (let iy = Math.floor(y + 0.05); iy > -6; iy--) {
      if (this.solidTile(ix, iy - 1)) { best = iy; break; }
    }
    for (const s of this.solids) {
      const top = s.y + s.h;
      if (x > s.x && x < s.x + s.w && top <= y + 0.1 && top > best) best = top;
    }
    return best;
  }

  get tall() { return TALL[this.hero.power]; }

  emit(type, extra) { this.events.push({ type, ...extra }); }

  solidTile(ix, iy) {
    if (ix < 0 || ix >= this.width) return true;
    const h = this.heights[ix];
    if (h != null && iy < h) return true;
    const t = this.tiles.get(key(ix, iy));
    return !!t && !t.gone;
  }

  step(dt, input) {
    const n = Math.max(1, Math.ceil(dt / STEP));
    if (input.jumpPressed) this.hero.buffer = 0.17;
    for (let i = 0; i < n; i++) this.tick(dt / n, input);
  }

  tick(h, input) {
    this.time += h;
    this.movePlatforms(h);
    const p = this.hero;
    p.safe = Math.max(0, p.safe - h);
    if (this.state === 'play') {
      if (p.star > 0 && (p.star -= h) <= 0) { p.star = 0; this.emit('starEnd'); }
      this.control(h, input);
      this.moveX(h);
      this.moveY(h, input);
      this.touch(input);
      this.moveEnemies(h);
      this.moveItems(h);
      if (p.y < -5) this.die(true);
    } else {
      this.timer += h;
      this[this.state]?.(h);
    }
    for (const t of this.tiles.values()) if (t.bump > 0) t.bump = Math.max(0, t.bump - h * 5);
  }

  /* ---------- Platforms ---------- */

  movePlatforms(h) {
    const p = this.hero;
    for (const l of this.lifts) {
      const end = p.on?.lift != null && this.lifts[p.on.lift] === l ? p.on.end : 0;
      const pull = end || -Math.sign(l.off) * 0.6;
      const before = l.off;
      l.off = Math.max(-l.range, Math.min(l.range, l.off + pull * 1.9 * h));
      if (!end && Math.sign(before) !== Math.sign(l.off)) l.off = 0;
    }
    for (const s of this.solids) {
      let { x, y } = s;
      if (s.move) {
        const w = (0.5 - 0.5 * Math.cos(this.time * s.move.speed + (s.move.phase || 0))) * s.move.range;
        if (s.move.axis === 'x') x = s.x0 + w; else y = s.y0 + w;
      } else if (s.lift != null) {
        y = s.y0 - this.lifts[s.lift].off * s.end;
      } else if (s.sag != null) {
        s.sag += ((p.on === s ? 0.4 : 0) - s.sag) * Math.min(1, h * 7);
        y = s.y0 - s.sag;
      } else continue;
      s.dx = x - s.x;
      s.dy = y - s.y;
      s.x = x;
      s.y = y;
      if (p.on === s && this.state === 'play') {
        p.x += s.dx;
        p.y = s.y + s.h;
      }
    }
  }

  /* ---------- Hero ---------- */

  control(h, input) {
    const p = this.hero;
    if (input.downPressed) {
      const s = p.on;
      if (p.grounded && s?.warp === 'in' && Math.abs(p.x - s.x - s.w / 2) < 0.75) {
        Object.assign(this, { state: 'sink', timer: 0 });
        Object.assign(p, { x: s.x + s.w / 2, vx: 0, vy: 0, star: 0 });
        this.emit('pipe');
        return;
      }
      if (!p.grounded && !p.pound) {
        p.pound = 0.2; // hang for a moment, then drop
        this.emit('windup');
      }
    }
    if (p.pound > 0) {
      p.pound = Math.max(-1, p.pound - h);
      if (p.pound === 0) p.pound = -1;
      Object.assign(p, { vx: 0, vy: 0, buffer: 0, boost: false });
      return;
    }
    if (p.pound < 0) {
      Object.assign(p, { vx: 0, buffer: 0 });
      return;
    }
    const want = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    p.stride = want && Math.abs(p.vx) > 5 && Math.sign(p.vx) === want ? p.stride + h : 0;
    const top = (p.stride > 0.8 || input.run ? RUN : WALK) * (p.star ? 1.12 : 1);
    if (want) {
      const turning = p.vx * want < 0;
      const accel = p.grounded ? (turning ? 70 : 34) : 30;
      p.vx += want * accel * h;
      if (Math.abs(p.vx) > top) p.vx = Math.sign(p.vx) * Math.max(top, Math.abs(p.vx) - 40 * h);
      p.face = want;
    } else {
      const slow = (p.grounded ? 42 : 12) * h;
      p.vx = Math.abs(p.vx) <= slow ? 0 : p.vx - Math.sign(p.vx) * slow;
    }

    p.coyote = p.grounded ? 0.09 : p.coyote - h;
    p.buffer -= h;
    if (p.grounded) Object.assign(p, { air: false, combo: 0 });
    if (p.buffer > 0) {
      if (p.coyote > 0) {
        this.launch(JUMP);
        this.emit('jump');
      } else if (p.power === 2 && !p.air) {
        p.air = true;
        p.flips++;
        this.launch(JUMP * 0.86);
        this.emit('jump', { double: true });
      }
    }
  }

  launch(v, boost = false) {
    Object.assign(this.hero, { vy: v, grounded: false, coyote: 0, buffer: 0, on: null, boost, pound: 0 });
  }

  overlaps(s, x = this.hero.x) { return x + HALF > s.x && x - HALF < s.x + s.w; }

  moveX(h) {
    const p = this.hero;
    const dir = Math.sign(p.vx);
    if (!dir) return;
    let x = p.x + p.vx * h;
    const top = Math.floor(p.y + this.tall - 0.02);
    const ix = Math.floor(x + dir * HALF);
    for (let iy = Math.floor(p.y + 0.02); iy <= top; iy++) {
      if (this.solidTile(ix, iy)) {
        x = dir > 0 ? ix - HALF - 1e-4 : ix + 1 + HALF + 1e-4;
        p.vx = 0;
        break;
      }
    }
    for (const s of this.solids) {
      if (s.oneWay || p.y >= s.y + s.h - 0.02 || p.y + this.tall <= s.y || !this.overlaps(s, x)) continue;
      x = dir > 0 ? s.x - HALF - 1e-4 : s.x + s.w + HALF + 1e-4;
      p.vx = 0;
      if (s.kind === 'exit' && dir > 0 && p.y < 0.6) this.enterPipe(s);
    }
    p.x = x;
  }

  moveY(h, input) {
    const p = this.hero;
    if (p.pound > 0) return;
    if (p.pound < 0) p.vy = -POUND;
    const g = p.vy > 0 ? (input.jump || p.boost ? G_RISE : G_CUT) : G_FALL;
    const before = p.y;
    let y = p.y + p.vy * h - 0.5 * g * h * h;
    const falling = p.vy;
    p.vy = Math.max(p.pound ? -POUND : -FALL_MAX, p.vy - g * h);
    const x0 = Math.floor(p.x - HALF + 0.02);
    const x1 = Math.floor(p.x + HALF - 0.02);
    const was = p.grounded;
    p.grounded = false;
    p.on = null;

    if (y <= before) {
      const iy = Math.floor(y);
      let top = -Infinity;
      let on = null;
      for (let ix = x0; ix <= x1; ix++) {
        if (before >= iy + 1 - 0.02 && this.solidTile(ix, iy)) top = iy + 1;
      }
      for (const s of this.solids) {
        const edge = s.y + s.h;
        if (edge > top && this.overlaps(s) && before >= edge - Math.max(0, s.dy) - 0.06 && y <= edge) {
          top = edge;
          on = s;
        }
      }
      if (top > -Infinity && y <= top) {
        y = top;
        p.y = y;
        if (on?.spring) {
          this.launch(on.spring, true);
          this.emit('spring', { solid: on });
          return;
        }
        p.vy = 0;
        p.grounded = true;
        p.on = on;
        if (p.pound) this.land(on, x0, x1, Math.round(y));
        else if (!was) this.emit('land', { speed: -falling });
      }
    } else {
      const iy = Math.floor(y + this.tall);
      let hit = null;
      for (let ix = x0; ix <= x1; ix++) {
        if (this.solidTile(ix, iy) && (!hit || Math.abs(ix + 0.5 - p.x) < Math.abs(hit.x + 0.5 - p.x))) hit = { x: ix };
      }
      if (hit) {
        // Clipping a corner slides past it instead of killing the jump.
        const off = p.x - (hit.x + 0.5);
        const side = Math.sign(off);
        const free = side && Math.abs(off) > 0.5 + HALF - 0.24 && !this.solidTile(hit.x + side, iy);
        if (free) p.x = hit.x + 0.5 + side * (0.5 + HALF + 0.001);
        else {
          y = iy - this.tall - 1e-4;
          p.vy = Math.min(0, p.vy);
          p.boost = false;
          this.hit(this.tiles.get(key(hit.x, iy)));
        }
      }
      for (const s of this.solids) {
        if (!s.oneWay && this.overlaps(s) && before + this.tall <= s.y + 0.02 && y + this.tall > s.y) {
          y = s.y - this.tall - 1e-4;
          p.vy = 0;
        }
      }
    }
    p.y = y;
  }

  // The end of a ground pound: whatever is underneath gets hit from above.
  land(on, x0, x1, y) {
    const p = this.hero;
    p.pound = 0;
    this.emit('pound', { x: p.x, y: p.y });
    if (!on) {
      for (let ix = x0; ix <= x1; ix++) {
        const t = this.tiles.get(key(ix, y - 1));
        if (t && !t.gone && !['used', 'hard'].includes(t.kind)) this.hit(t);
      }
    }
    for (const e of this.enemies) {
      if (e.alive && e.kind === 'bug' && Math.abs(e.x - p.x) < 2.3 && Math.abs(e.y - p.y) < 0.6) this.squash(e, 'pound');
    }
  }

  hit(t) {
    if (!t) return this.emit('bonk');
    t.bump = 1;
    const at = { x: t.x + 0.5, y: t.y + 0.5, tile: t };
    if (t.kind === 'coin') {
      t.kind = 'used';
      this.count++;
      this.emit('blockCoin', at);
    } else if (t.kind === 'skill') {
      t.kind = 'used';
      this.count++;
      this.skills.push(t.label);
      this.emit('skill', { ...at, label: t.label });
    } else if (t.kind === 'power') {
      t.kind = 'used';
      this.items.push({ item: t.item, x: t.x + 0.5, y: t.y + 0.5, y0: t.y, age: 0 });
      this.emit('item', at);
    } else if (t.kind === 'switch') {
      this.emit('switch', { ...at, action: t.action });
    } else if (t.kind === 'brick' && this.hero.power > 0) {
      t.gone = true;
      this.emit('break', at);
    } else this.emit('bonk', at);
  }

  touch() {
    const p = this.hero;
    const mid = p.y + this.tall / 2;
    for (const c of this.coins) {
      if (c.taken || Math.abs(c.x - p.x) > 0.75 || Math.abs(c.y - mid) > this.tall / 2 + 0.4) continue;
      c.taken = true;
      this.count++;
      this.emit(c.medal != null ? 'medal' : c.cartridge ? 'cartridge' : 'coin', { x: c.x, y: c.y, slot: c.slot, medal: c.medal });
    }

    let near = -1;
    this.signs.forEach((s, i) => {
      if (p.x > s.from && p.x < s.to) near = i;
      if (p.x > s.x && !s.passed) {
        s.passed = true;
        if (s.x > this.checkpoint.x) this.checkpoint = { x: s.x, y: s.y };
      }
    });
    for (const c of this.posts) {
      if (c.up || p.x < c.x || Math.abs(p.y - c.y) > 6) continue;
      c.up = true;
      this.checkpoint = { x: c.x, y: c.y };
      this.emit('checkpoint', { x: c.x, y: c.y });
    }
    if (near !== this.sign) {
      this.sign = near;
      this.emit('sign', { index: near });
    }

    if (this.level.flag && p.x > this.level.flag - 0.25) {
      Object.assign(p, { x: this.level.flag - 0.25, vx: 0, vy: 0, star: 0, face: 1, on: null, grounded: false, pound: 0 });
      this.state = 'slide';
      this.timer = 0;
      this.emit('flag', { height: p.y });
    }
    const pipe = this.level.exit;
    if (pipe && p.x > pipe + 2) this.enterPipe({ x: pipe }, true);
  }

  /* ---------- Enemies and items ---------- */

  moveEnemies(h) {
    const p = this.hero;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (!e.awake) {
        if (Math.abs(e.x - p.x) > 17) continue;
        e.awake = true;
      }
      e.timer += h;
      if (e.kind === 'bug') this.walkBug(e, h);
      else if (e.kind === 'boss') this.rage(e, h);
      else if (e.kind === 'fly') {
        e.x = e.x0 + Math.sin(e.timer * 1.3) * 1.4;
        e.dir = Math.cos(e.timer * 1.3) >= 0 ? 1 : -1;
        e.y = e.y0 + Math.sin(e.timer * 2.6) * 0.5;
      } else this.crush(e, h);
      this.meet(e);
      if (this.state !== 'play') return;
    }
  }

  walkBug(e, h) {
    const x = e.x + e.dir * 1.7 * h;
    const ix = Math.floor(x + e.dir * e.w);
    const wall = this.solidTile(ix, e.y) || this.heights[ix] !== e.y
      || this.solids.some((s) => !s.oneWay && x + e.w > s.x && x - e.w < s.x + s.w && s.y < e.y + e.h && s.y + s.h > e.y);
    if (wall) e.dir = -e.dir; else e.x = x;
  }

  // The boss walks at you, then leaps. Each hit makes it smaller and quicker.
  rage(e, h) {
    const p = this.hero;
    e.safe = Math.max(0, e.safe - h);
    if (e.mode === 'idle') {
      if (Math.abs(p.x - e.x) > 11) return;
      Object.assign(e, { mode: 'walk', timer: 0 });
      this.emit('boss', { enemy: e });
    }
    const quick = 1 + (3 - e.hp) * 0.28;
    if (e.mode === 'walk') {
      e.dir = Math.sign(p.x - e.x) || e.dir;
      e.x += e.dir * 1.9 * quick * h;
      if (e.timer > 1.7 / quick) Object.assign(e, { mode: 'crouch', timer: 0 });
    } else if (e.mode === 'crouch') {
      if (e.timer > 0.45) Object.assign(e, { mode: 'leap', vy: 15, timer: 0, vx: Math.max(-5, Math.min(5, (p.x - e.x) * 1.1)) });
    } else if (e.mode === 'leap') {
      e.vy -= 36 * h;
      e.y += e.vy * h;
      e.x += e.vx * h;
      if (e.y <= e.y0) {
        Object.assign(e, { y: e.y0, mode: 'rest', timer: 0 });
        this.emit('slam', { x: e.x });
      }
    } else if (e.timer > 0.6) Object.assign(e, { mode: 'walk', timer: 0 });
    e.x = Math.max(e.from, Math.min(e.to, e.x));
  }

  wound(e, how) {
    if (e.safe > 0) return;
    e.hp--;
    e.safe = 1.1;
    e.size = 0.55 + e.hp * 0.15;
    e.w = 1.15 * e.size;
    e.h = 2 * e.size;
    if (e.hp > 0) this.emit('wound', { enemy: e, how });
    else {
      e.alive = false;
      this.count += 20;
      this.emit('bossDown', { enemy: e });
    }
  }

  crush(e, h) {
    const p = this.hero;
    if (e.mode === 'idle') {
      if (Math.abs(p.x - e.x) < 2.6 && p.y < e.y) Object.assign(e, { mode: 'shake', timer: 0 });
    } else if (e.mode === 'shake') {
      if (e.timer > 0.4) Object.assign(e, { mode: 'fall', vy: 0 });
    } else if (e.mode === 'fall') {
      e.vy -= 60 * h;
      e.y += e.vy * h;
      if (e.y <= 0) {
        Object.assign(e, { y: 0, mode: 'rest', timer: 0 });
        this.emit('slam', { x: e.x });
      }
    } else if (e.mode === 'rest') {
      if (e.timer > 1.1) e.mode = 'rise';
    } else {
      e.y = Math.min(e.y0, e.y + 2.4 * h);
      if (e.y === e.y0) Object.assign(e, { mode: 'idle', timer: 0 });
    }
  }

  meet(e) {
    const p = this.hero;
    if (Math.abs(p.x - e.x) > HALF + e.w || p.y > e.y + e.h || p.y + this.tall < e.y + 0.05) return;
    if (p.star > 0) return e.kind === 'boss' ? this.wound(e, 'star') : this.squash(e, 'star');
    const above = p.vy < 0 && p.y > e.y + e.h * ({ crusher: 0.75, boss: 0.45 }[e.kind] || 0.3);
    if (above) {
      const pounding = p.pound < 0;
      if (pounding && e.kind !== 'crusher' && e.kind !== 'boss') return this.squash(e, 'pound');
      p.pound = 0;
      this.launch(e.kind === 'boss' ? 17 : 12.5, e.kind === 'boss');
      p.air = false;
      if (e.kind === 'boss') {
        if (e.safe > 0) this.emit('spring', {});
        else this.wound(e, 'stomp');
      } else if (e.kind === 'crusher') this.emit('spring', {});
      else this.squash(e, 'stomp');
      return;
    }
    if (e.kind === 'boss' && e.safe > 0) return;
    this.hurt();
  }

  // Stomping several without touching the ground pays more each time.
  squash(e, how) {
    const p = this.hero;
    e.alive = false;
    p.combo = Math.min(8, p.combo + 1);
    const coins = p.combo;
    this.count += coins;
    this.emit('squash', { enemy: e, how, combo: p.combo, coins });
    if (e.pair) {
      const twin = this.enemies.find((o) => o.alive && o.pair === e.pair);
      if (twin) {
        twin.alive = false;
        this.emit('squash', { enemy: twin, how: 'alias' });
      }
    }
  }

  hurt() {
    const p = this.hero;
    if (p.safe > 0) return;
    if (p.power > 0) {
      p.power--;
      p.safe = 1.8;
      this.emit('hurt');
    } else this.die();
  }

  // Power-ups pop out of the block, then come to you.
  moveItems(h) {
    const p = this.hero;
    for (const it of this.items) {
      it.age += h;
      if (it.age < 0.9) it.y = it.y0 + 0.5 + Math.min(1, it.age / 0.45) * 1.1;
      else {
        const k = Math.min(1, h * (3 + (it.age - 0.9) * 14));
        it.x += (p.x - it.x) * k;
        it.y += (p.y + this.tall * 0.6 - it.y) * k;
        if (Math.hypot(p.x - it.x, p.y + this.tall * 0.6 - it.y) < 0.6) {
          it.done = true;
          this.gain(it.item);
        }
      }
    }
    this.items = this.items.filter((it) => !it.done);
  }

  gain(item) {
    const p = this.hero;
    const before = p.power;
    if (item === 'star') p.star = STAR_TIME;
    if (item === 'degree') p.power = Math.max(p.power, 1);
    if (item === 'cap') p.power = 2;
    if (item === 'coffee') p.power = Math.min(2, p.power + 1);
    this.emit('gain', { item, before, power: p.power });
  }

  /* ---------- Endings ---------- */

  die(fell = false) {
    this.state = 'dead';
    this.timer = 0;
    this.hero.vy = fell ? 0 : 15;
    this.hero.vx = 0;
    this.hero.star = 0;
    this.hero.pound = 0;
    this.emit('die', { fell });
  }

  dead(h) {
    const p = this.hero;
    p.vy -= 45 * h;
    if (this.timer > 0.25) p.y += p.vy * h;
    if (this.timer > 1 && !this.over) { this.over = true; this.emit('respawn'); }
  }

  respawn() {
    const p = this.hero;
    Object.assign(p, { ...this.checkpoint, vx: 0, vy: 0, star: 0, safe: 1.5, grounded: true, on: null, face: 1, pound: 0 });
    this.over = false;
    this.state = 'play';
    // Enemies nearby go back home, so nobody is standing on the checkpoint.
    for (const e of this.enemies) {
      if (e.kind === 'boss' && e.alive) Object.assign(e, { hp: 3, size: 1, w: 1.15, h: 2, safe: 0 });
      if (e.alive) Object.assign(e, { x: e.x0, y: e.y0, awake: false, mode: 'idle', timer: 0, dir: -1 });
    }
  }

  enterPipe(s, skip) {
    this.state = 'pipe';
    this.timer = skip ? 1 : 0;
    Object.assign(this.hero, { vx: 0, vy: 0, star: 0, face: 1, grounded: true });
    this.emit('pipe');
  }

  pipe(h) {
    this.hero.x += 2.2 * h;
    this.hero.y = Math.max(this.hero.y, Math.min(0.3, this.timer * 1.5)); // step up over the rim, into the tube
    if (this.timer > 0.9 && !this.over) { this.over = true; this.emit('exit'); }
  }

  // Down a pipe to the secret room, and back up out of the next one.
  sink(h) {
    this.hero.y -= 2.6 * h;
    if (this.timer > 0.8 && !this.over) { this.over = true; this.emit('warp'); }
  }

  comeUp() {
    const s = this.solids.find((o) => o.warp === 'out');
    this.over = false;
    this.state = 'climb';
    this.timer = 0;
    this.top = s.y + s.h;
    Object.assign(this.hero, { x: s.x + s.w / 2, y: this.top - 2, vx: 0, vy: 0, on: null, grounded: true, face: 1 });
  }

  climb(h) {
    const p = this.hero;
    p.y = Math.min(this.top, p.y + 2.6 * h);
    if (p.y === this.top) this.state = 'play';
  }

  slide(h) {
    const p = this.hero;
    p.y = Math.max(0.5, p.y - 6 * h); // the pole stands on a block
    if (p.y === 0.5 && this.timer > 0.8) {
      this.state = 'walk';
      this.timer = 0;
      p.grounded = true;
    }
  }

  walk(h) {
    const p = this.hero;
    p.vx = 4;
    p.x += p.vx * h;
    if (p.x > this.level.flag + 0.7) p.y = Math.max(0, p.y - 5 * h);
    if (p.x >= this.level.door) {
      p.vx = 0;
      this.state = 'finished';
      this.emit('finish');
    }
  }
}
