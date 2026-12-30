// The hero, the wildlife and the Monolith.
import * as THREE from './lib/three.min.js';
import { clamp, damp, dampAngle, angleDiff, lerp, smooth, toon, halo } from './gfx.js';
import { ground, height, deck } from './terrain.js';
import { walk } from './world.js';
import * as M from './models.js';

const PI = Math.PI, V = () => new THREE.Vector3();
// The Monolith's moods: how open the eyes are, how far the brows drop, how open the mouth is, how red the eyes glow.
const MOODS = { sleep: [0.12, 0, 0, 0], hop: [1, 0.18, 0, 0], wind: [0.7, 0.5, 0.5, 1], leap: [0.8, 0.5, 1, 1], stun: [0.42, -0.35, 0.8, 0], done: [1, 0, 0, 0] }, RAGE = new THREE.Color(0xff4a2a);
const WATER = -0.62; // the ground is this deep where wading turns into swimming

/* ================= hero ================= */
export class Hero {
  constructor(game) {
    this.g = game; Object.assign(this, M.hero());
    this.pos = this.root.position; this.yaw = PI; this.vel = V(); this.speed = 0; this.phase = 0;
    this.state = 'free'; this.t = 0; this.combo = 0; this.inv = 0; this.grace = 0; this.hp = this.maxHp = 8; // half hearts
    this.mdir = PI; this.vy = 0; this.charge = 0; this.folded = false; this.rip = 0; this.blink = 2; this.sq = this.sqv = this.bank = this.rest = 0; this.was = PI;
    this.safe = V(); this.held = null; this.push = V();
    this.sail = M.glider(); this.sail.position.set(0, 1.2, 0.3); this.sail.visible = false; this.root.add(this.sail); this.rays = M.rays(); this.root.add(this.rays);
    game.scene.add(this.root); this.#scarf();
  }

  place(x, z, yaw = this.yaw) { if (this.state === 'air' || this.state === 'swim') this.state = 'free'; this.gliding = false; this.vy = 0; this.charge = 0; this.pos.set(x, ground(x, z), z); this.yaw = this.mdir = yaw; this.root.rotation.y = yaw; this.safe.copy(this.pos); this.push.set(0, 0, 0); this.speed = 0; this.nodes?.forEach((n, i) => { n.p.copy(this.pos).add(new THREE.Vector3(0, 1 - i * 0.02, 0)); n.o.copy(n.p); }); }

  equip(on = true) { this.armed = on; this.blade.visible = this.guard.visible = on; document.body.classList.toggle('unarmed', !on); }

  attack() {
    if (!this.armed || !(this.state === 'free' || (this.state === 'attack' && this.t > 0.2))) return;
    this.combo = this.state === 'attack' || this.sinceSwing < 0.35 ? (this.combo + 1) % 3 : 0;
    this.state = 'attack'; this.t = 0; this.struck = false;
    const aim = this.g.lock?.pos || this.g.nearestTarget(this.pos, 3.4, this.yaw);
    if (aim) this.yaw = Math.atan2(aim.x - this.pos.x, aim.z - this.pos.z);
    this.mdir = this.yaw; this.g.audio.sfx('swing');
  }

  // Let go of a held swing: a wide spin that hits twice as hard.
  release() {
    if (this.charge >= 0.6 && this.state === 'free' && !this.g.busy) { this.state = 'attack'; this.t = 0; this.combo = 3; this.struck = false; this.g.audio.sfx('swing'); this.g.audio.sfx('spin'); }
    this.charge = 0;
  }

  roll() {
    if (this.state === 'air' && this.g.canGlide) { this.folded = !this.folded; if (!this.folded) this.vy = Math.min(this.vy, 0); return; }
    if (this.state === 'swim') { if (this.t > 0.9) { this.t = 0; this.stroke = 0.45; this.g.audio.sfx('splash', 0.4); this.g.rings.add(V().copy(this.pos).setY(0), { color: 0xffffff, to: 1.8, time: 0.5, y: 0.08 }); } return; }
    if (this.state !== 'free') return; this.state = 'roll'; this.t = 0; this.charge = 0; this.mdir = this.yaw; this.g.audio.sfx('roll'); this.g.fx.emit(this.pos, { n: 8, color: 0xe9dcb8, speed: 2, up: 1, life: 0.4 });
  }

  // The shield is up whenever a target is locked and the sword is at rest.
  get guarding() { return !!this.g.lock && this.state === 'free' && this.armed && !this.charge; }

  hurt(half, from, heavy = false) {
    if (this.inv > 0 || this.grace > 0 || this.state === 'roll' || this.state === 'hold' || this.state === 'down' || this.g.busy) return;
    if (this.guarding && !heavy && Math.abs(angleDiff(this.yaw, Math.atan2(from.x - this.pos.x, from.z - this.pos.z))) < 1.2) {
      const a = V().subVectors(from, this.pos).setY(0).normalize(); this.inv = 0.3; this.push.copy(a).multiplyScalar(-4); this.g.audio.sfx('clank'); this.g.fx.emit(a.multiplyScalar(0.45).add(this.pos).setY(this.pos.y + 0.8), { n: 8, color: [0xffe9a0, 0xffffff], speed: 4, life: 0.25 }); return true;
    }
    this.gliding = false; this.charge = 0; this.hp = Math.max(0, this.hp - half); this.inv = 1.3; this.g.ui.hearts(this.hp, this.maxHp); this.g.audio.sfx('hurt'); this.g.shake(0.25);
    const d = V().subVectors(this.pos, from).setY(0).normalize(); this.push.copy(d.multiplyScalar(9));
    this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.8), { n: 10, color: [0xffffff, 0xf0705a], speed: 3 });
    if (this.hp <= 0) { this.state = 'down'; this.t = 0; this.g.onDown(); } return false;
  }

  heal(half) { this.hp = Math.min(this.maxHp, this.hp + half); this.g.ui.hearts(this.hp, this.maxHp); }

  hold(mesh) { this.state = mesh ? 'hold' : 'free'; this.t = 0; if (this.held) this.root.remove(this.held); this.held = mesh; if (mesh) this.root.add(mesh); this.rays.visible = !!mesh && (mesh.isMesh || mesh.children.length > 0); }

  update(dt, t, move) {
    this.t += dt; this.inv -= dt; if (!this.g.busy) this.grace -= dt; this.sinceSwing = this.state === 'attack' ? 0 : (this.sinceSwing || 0) + dt;
    const { body, head, armR, armL, legR, legL, blade } = this;
    let dx = 0, dz = 0, target = 0, rate = 0;
    const mag = Math.min(1, Math.hypot(move.x, move.z)), want = Math.atan2(move.x, move.z), p = this.pos, lock = this.g.lock;
    if (this.state === 'free') {
      if (mag > 0.08) { target = 6.3 * mag * (this.charge > 0.12 ? 0.5 : lock ? 0.78 : 1); if (lock) this.mdir = want; else this.mdir = this.yaw = dampAngle(this.yaw, want, 14, dt); }
      if (lock) this.yaw = dampAngle(this.yaw, Math.atan2(lock.pos.x - p.x, lock.pos.z - p.z), 12, dt);
    } else if (this.state === 'attack' && !this.g.busy) {
      const lunge = this.t < 0.14 && this.combo < 3 ? 4.5 : 0; dx += Math.sin(this.yaw) * lunge * dt; dz += Math.cos(this.yaw) * lunge * dt;
    } else if (this.state === 'roll') {
      const s = 10.5 * (1 - this.t * 0.7); dx += Math.sin(this.mdir) * s * dt; dz += Math.cos(this.mdir) * s * dt;
      if (this.t > 0.46) { this.state = 'free'; this.speed = 6; this.sqv = -1.2; }
    } else if (this.state === 'swim') {
      this.stroke = Math.max(0, (this.stroke || 0) - dt); if (mag > 0.08) { this.mdir = this.yaw = dampAngle(this.yaw, want, 5, dt); target = 3.5 * mag; } if (this.stroke) target = 7.5; rate = 5;
    } else if (this.state === 'air') {
      const gl = this.gliding; if (mag > 0.08) { this.yaw = dampAngle(this.yaw, want, gl ? 2.6 : 5, dt); this.mdir = dampAngle(this.mdir, this.yaw, gl ? 3.4 : 4, dt); }
      target = gl ? 8.6 : Math.max(mag * 5.5, this.speed * 0.99); rate = 2.5;
    }
    this.speed = damp(this.speed, target, rate || (target > this.speed ? 12 : 16), dt);
    dx += Math.sin(this.mdir) * this.speed * dt + this.push.x * dt; dz += Math.cos(this.mdir) * this.speed * dt + this.push.z * dt;
    this.push.multiplyScalar(Math.exp(-7 * dt));
    // Far from the island the current, or the wind, pushes back harder than anyone can swim or glide.
    const far = Math.hypot(p.x, p.z) - 107.5; if (far > 0 && (this.state === 'swim' || this.state === 'air')) { const k = Math.min(1, far / 4) * 10 * dt / (far + 107.5); dx -= p.x * k; dz -= p.z * k; if (far > 1) this.g.onEdge(); }
    if (dt > 0) this.#travel(dx, dz, dt);
    const gy = ground(p.x, p.z, p.y);
    this.root.rotation.y = dampAngle(this.root.rotation.y, this.yaw, 24, dt);
    if (this.state === 'free' && this.speed > 1 && gy > 0.4 && height(p.x, p.z) > 0.4) this.safe.copy(p);

    /* pose */
    const run = this.state === 'air' || this.state === 'swim' ? 0 : clamp(this.speed / 6.3), off = this.mdir - this.yaw, fwd = lock ? Math.cos(off) : 1, side = lock ? Math.sin(off) : 0; const last = this.phase; this.phase += this.speed * dt * 1.95;
    if (run > 0.4 && Math.floor(last / PI) !== Math.floor(this.phase / PI)) { const on = this.g.surface(p); this.g.audio.sfx('step', on); if (on === 'water') this.g.rings.add(V().copy(p).setY(0), { color: 0xffffff, to: 0.9, time: 0.5, y: 0.06 }); else this.g.fx.emit(this.pos, { n: 2, color: { sand: 0xf4e2b0, path: 0xe9d2a4, stone: 0xd9d4c8, wood: 0xc9a071 }[on] || 0xcfe0a0, speed: 0.8, up: 0.9, size: 0.09, life: 0.35, gravity: 3 }); }
    const s = Math.sin(this.phase), idle = Math.sin(t * 2.2) * (1 - run);
    let bodyY = Math.abs(Math.cos(this.phase)) * 0.07 * run + idle * 0.014, lean = run * 0.16 * fwd, twist = s * 0.12 * run, bx = 0, bz = 0;
    let aR = [-s * 0.95 * run + idle * 0.03 - 0.15 * run, 0, -0.18], aL = [s * 0.95 * run - idle * 0.03 - 0.3 * run, 0, 0.18];
    let lz = side * s * 0.5 * run, lR = s * 0.95 * run * (Math.abs(fwd) < 0.3 ? 0.35 : fwd), lL = -lR, bladeX = this.armed ? 1.95 : 1.75, hx = -lean * 0.7 + idle * 0.02, hy = 0;
    if (this.guarding) { aL = [-1.25, 0.95, 0.25]; twist += 0.18; }
    if (this.charge > 0.12) { const c = Math.min(1, this.charge / 0.6); twist = -0.75 * c; aR = [-0.5, 0, -0.9 * c - 0.2]; aL = [-0.7, 0, 0.2]; bladeX = 2.7; lean = 0.18; bodyY -= 0.05 * c; }
    if (this.state === 'swim') {
      const k = this.phase += dt * (1.2 + this.speed * 1.1), c = Math.sin(k), q = clamp(this.speed / 3); bodyY = 0.1 + 0.3 * q + Math.sin(t * 2) * 0.03; lean = 1.15 * q + 0.05; hx = -0.95 * q;
      aR = [lerp(-0.9, -2.5 + c * 0.75, q), 0, -0.6 - (1 + c) * 0.45]; aL = [aR[0], 0, -aR[2]]; lR = Math.sin(k * 2) * 0.45 + 0.2; lL = -Math.sin(k * 2) * 0.45 + 0.2;
    } else if (this.state === 'air') {
      if (this.gliding) { const b = angleDiff(this.mdir, this.yaw); aR = [-PI + 0.12, 0, -0.42]; aL = [-PI + 0.12, 0, 0.42]; lean = 0.32; lR = 0.35 + Math.sin(t * 3) * 0.12; lL = 0.55 - Math.sin(t * 3) * 0.12; hx = -0.35; bz = 0; this.sail.rotation.z = damp(this.sail.rotation.z, -b * 0.5, 6, dt); }
      else { lean = 0.12; lR = -0.75; lL = 0.45; aR = [-1.1, 0, -0.9]; aL = [-1.1, 0, 0.9]; }
    } else if (this.state === 'attack') {
      const big = this.combo === 3, spin = this.combo >= 2, len = big ? 0.55 : spin ? 0.42 : 0.3, k = clamp(this.t / len), e = 1 - Math.pow(1 - k, 3), dir = this.combo === 1 ? -1 : 1;
      twist = big ? -e * PI * 4 : spin ? -e * PI * 2 : dir * lerp(0.95, -0.95, e); aR = [-1.5, dir * lerp(0.5, -0.6, e), -0.1]; aL = [-0.5, 0, 0.7]; bladeX = 2.95; lean = 0.12; lR = -0.45; lL = 0.5;
      if (!this.struck && this.t > 0.05) { this.struck = true; this.g.slash.play(this.pos, this.yaw, dir > 0 ? -1 : 1, spin, big ? 1.55 : 1); this.g.strike(spin, big); if (big) { this.g.rings.add(this.pos, { color: 0xbff4ff, to: 3.4, time: 0.35, y: 0.6 }); this.g.shake(0.15); } }
      if (k >= 1) this.state = 'free';
    } else if (this.state === 'roll') {
      const a = smooth(0, 0.44, this.t) * PI * 2; bodyY = 0.42 - 0.55 * Math.cos(a); bz = -0.55 * Math.sin(a); lean = a; lR = lL = -1.3; aR = [-1.2, 0, -0.3]; aL = [-1.2, 0, 0.3]; hx = 0.6;
    } else if (this.state === 'hold') {
      const k = smooth(0, 0.35, this.t); aR = [-PI * k, 0, -0.62 * k]; aL = [-PI * k, 0, 0.62 * k]; hx = -0.16 * k; blade.visible = this.guard.visible = false; lean = 0;
      if (this.held) { this.held.position.y = 1.35 + k * 0.72 + Math.sin(t * 2.4) * 0.03; this.held.rotation.y = Math.sin(this.t * 1.5) * 0.55; const r = this.rays, g = smooth(0.1, 0.6, this.t); r.position.set(0, this.held.position.y + 0.3, -0.7); r.scale.setScalar(1.2 + g * 2.6); r.material.opacity = g * 0.62; r.material.rotation = t * 0.22; }
    } else if (this.state === 'down') { const k = smooth(0, 0.6, this.t); lean = -k * PI / 2; bodyY = k * 0.2; aR = [-0.4, 0, -1.2 * k]; aL = [-0.4, 0, 1.2 * k]; }
    const away = this.state === 'swim' || (this.state === 'air' && this.gliding); this.sail.visible = this.state === 'air' && this.gliding; this.sail.scale.setScalar(this.sail.visible ? damp(this.sail.scale.x, 1, 14, dt) : 0.2);
    if (this.state !== 'hold') blade.visible = this.guard.visible = !!this.armed && !away;
    const q = this.state === 'attack' || this.state === 'roll' ? 60 : 18, D = (o, a, b, c) => { o.rotation.x = damp(o.rotation.x, a, q, dt); o.rotation.y = damp(o.rotation.y, b, q, dt); o.rotation.z = damp(o.rotation.z, c, q, dt); };
    if (this.state === 'roll' || this.state === 'attack') { body.rotation.x = lean; body.rotation.y = twist; body.position.set(bx, bodyY, bz); }
    else { body.rotation.x = damp(angleDiff(0, body.rotation.x), lean, 16, dt); body.rotation.y = damp(angleDiff(0, body.rotation.y), twist, 16, dt); body.position.set(0, damp(body.position.y, bodyY, 26, dt), damp(body.position.z, 0, 26, dt)); }
    // Weight: knees give on landing, the body leans into a turn, and after a while of standing still the hero looks about.
    const h = Math.min(dt, 0.04); this.sqv += (-this.sq * 260 - this.sqv * 17) * h; this.sq = clamp(this.sq + this.sqv * h, -0.24, 0.16); body.scale.set(1 - this.sq * 0.55, 1 + this.sq, 1 - this.sq * 0.55);
    const turn = dt > 0 ? angleDiff(this.was, this.yaw) / dt : 0; this.was = this.yaw; this.bank = damp(this.bank, this.state === 'free' && !lock ? clamp(turn * 0.045, -0.2, 0.2) * run : 0, 9, dt); body.rotation.z = -this.bank;
    this.rest = this.state === 'free' && run < 0.05 && !this.g.busy && !lock && !this.charge ? this.rest + dt : 0; if (this.rest > 3) hy = clamp(Math.sin((this.rest - 3) * 0.75) * 2.4, -1, 1) * 0.62;
    const look = this.lookAt ? clamp(angleDiff(this.yaw, Math.atan2(this.lookAt.x - this.pos.x, this.lookAt.z - this.pos.z)), -1, 1) : 0;
    D(armR, ...aR); D(armL, ...aL); D(legR, lR, 0, lz); D(legL, lL, 0, lz); D(head, hx, look * 0.7 + hy - twist * 0.5, 0);
    blade.rotation.x = damp(blade.rotation.x, bladeX, 40, dt);
    this.blink -= dt; if (this.blink < 0) this.blink = 1.8 + Math.random() * 3.5; this.lids.visible = this.blink < 0.11 || this.state === 'down';
    // The blade lights up while a swing is held, and pulses once it is ready.
    const glow = this.blade.userData.glow, power = Math.min(1, Math.max(0, this.charge - 0.12) / 0.48);
    glow.visible = power > 0; if (power) glow.scale.set(...(power < 1 ? [0.4 + power * 0.5, 1, 0.4 + power * 0.5] : [1.25 + Math.sin(t * 16) * 0.25, 1.04, 1.25 + Math.sin(t * 16) * 0.25]));
    const blink = this.inv > 0 && this.inv < 1.25 ? this.inv : this.grace > 0 && !this.g.busy ? this.grace : 0;
    this.root.visible = !(blink && Math.floor(blink * 14) % 2 && this.state !== 'down'); this.scarf.visible = this.root.visible;
    this.#blowScarf(dt, t);
  }

  // Moves over land, off ledges, through the air and in the sea.
  #travel(dx, dz, dt) {
    const p = this.pos, W = this.g.world, air = this.state === 'air', g0 = ground(p.x, p.z, p.y), arena = this.g.boss.active, onDeck = deck(p.x, p.z) > -50 && p.y > deck(p.x, p.z) - 0.9;
    const ok = (mx, mz) => {
      const x = p.x + mx, z = p.z + mz, l = Math.hypot(mx, mz); if (l < 1e-6) return false;
      if (Math.hypot(x, z) > 112) return false;
      const h = ground(x, z, p.y); if (air) return h < p.y + 0.55;
      const ux = mx / l * 0.35, uz = mz / l * 0.35, h2 = ground(x + ux, z + uz, p.y);
      if ((h2 - g0) / (0.35 + l) > 1.15) return false;
      if (h < g0 - 0.8 && z < -52) return false; // no way back up from behind the citadel
      if (arena && ground(x + ux * 3, z + uz * 3, p.y) < g0 - 1.7) return false;
      const rim = arena && Math.abs(x) > 6 ? Math.hypot(x, z + 45) : 0; if (rim > 15.8 && rim > Math.hypot(p.x, p.z + 45)) return false; // nobody slips off the terrace mid-fight; the ramp stays open
      return !(onDeck && deck(x, z) < -50 && height(x, z) < 0.1); // the bridge has rails
    };
    // Running off a ledge turns into a jump.
    if (this.state === 'free' && this.speed > 3.6 && !arena && !this.g.lock && !this.g.busy && p.z > -52) {
      const ux = Math.sin(this.mdir), uz = Math.cos(this.mdir), a = ground(p.x + ux * 1.3, p.z + uz * 1.3, p.y);
      if (a < g0 - 1.55 && ground(p.x + ux * 2.6, p.z + uz * 2.6, p.y) < g0 - 2.2) { this.#leap(3.8); return; }
    }
    if (ok(dx, dz)) { p.x += dx; p.z += dz; } else { if (ok(dx, 0)) p.x += dx; if (ok(0, dz)) p.z += dz; }
    W.resolve(p, 0.33, air ? p.y : undefined);
    const gy = ground(p.x, p.z, p.y);
    if (air) {
      const open = p.y - Math.max(gy, 0);
      if (!this.gliding && this.g.canGlide && !this.folded && this.vy < -0.5 && open > 2.2) { this.gliding = true; this.g.audio.sfx('sail'); if (!this.g.save.seen.glide) { this.g.save.seen.glide = 1; this.g.ui.toast(this.g.touch ? 'Tap Roll to fold the sailcloth' : 'Press Shift to fold the sailcloth'); } }
      if (this.gliding && this.folded) this.gliding = false;
      this.vy = this.gliding ? damp(this.vy, -1.55, 4, dt) : Math.max(-22, this.vy - 18 * dt); p.y += this.vy * dt;
      if (gy < WATER && p.y < WATER) this.#dive();
      else if (p.y <= gy) {
        p.y = gy; const v = this.vy; this.vy = 0; this.gliding = false; this.state = 'free'; this.sqv = -clamp(Math.abs(v) * 0.3, 1, 3.6); this.g.audio.sfx('thud'); this.g.fx.emit(p, { n: 10, color: 0xe9dcb8, speed: 2.4, up: 1.2, life: 0.45 });
        if (v < -11) this.roll();
      }
      return;
    }
    if (this.state === 'swim') {
      p.y = damp(p.y, WATER + Math.sin(this.g.now * 1.8) * 0.04, 7, dt); this.rip -= dt * (0.5 + this.speed * 0.4);
      if (this.rip < 0) { this.rip = 0.6; this.g.rings.add(V().copy(p).setY(0), { color: 0xffffff, to: 1.5, time: 0.9, y: 0.07 }); }
      if (gy > WATER + 0.08) { this.state = 'free'; this.g.audio.sfx('splash', 0.3); }
      return;
    }
    // Out of hearts in the air or the sea: come down, or float.
    if (this.state === 'down') { p.y = Math.max(p.y - 9 * dt, Math.max(gy, WATER + 0.25)); return; }
    if (gy < WATER && height(p.x, p.z) < WATER) { this.#dive(); return; }
    if (p.y - gy > 0.95 && (this.state === 'free' || this.state === 'roll')) { this.#leap(0); return; }
    p.y = damp(p.y, gy, 22, dt);
    // Too steep to stand on: slide down.
    if (!onDeck) { const e = 0.3, gx = (height(p.x + e, p.z) - height(p.x - e, p.z)) / (2 * e), gz = (height(p.x, p.z + e) - height(p.x, p.z - e)) / (2 * e), m = Math.hypot(gx, gz); if (m > 1.5 && this.state !== 'hold') { const k = Math.min(6, m * 2.4) * dt / m; p.x -= gx * k; p.z -= gz * k; W.resolve(p, 0.33); } }
  }

  #leap(vy) { this.state = 'air'; this.t = 0; this.vy = vy; this.gliding = false; this.folded = false; this.charge = 0; if (vy) { this.g.audio.sfx('swing'); this.sqv = 1.6; } }

  #dive() {
    const hard = this.state === 'air'; this.state = 'swim'; this.t = 1; this.gliding = false; this.charge = 0; this.vy = 0; this.g.audio.sfx('splash', hard ? 1 : 0.4); const at = V().copy(this.pos).setY(0);
    this.g.rings.add(at, { color: 0xffffff, to: hard ? 3 : 1.6, time: 0.8, y: 0.08 }); this.g.fx.emit(at, { n: hard ? 34 : 10, color: [0xffffff, 0xbfeaf2], speed: hard ? 3 : 1.6, up: hard ? 5 : 2, life: 0.7, size: 0.11 });
  }

  #scarf() {
    this.nodes = Array.from({ length: 9 }, () => ({ p: V(), o: V() }));
    const g = new THREE.BufferGeometry(), idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
    for (let i = 0; i < 8; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.scarf = new THREE.Mesh(g, toon({ color: M.CORAL, side: THREE.DoubleSide, rim: 0 })); this.scarf.castShadow = true; this.scarf.frustumCulled = false; this.g.scene.add(this.scarf);
  }

  #blowScarf(dt, t) {
    this.body.updateWorldMatrix(true, false);
    const N = this.nodes, seg = 0.135, back = V().set(-Math.sin(this.root.rotation.y), 0, -Math.cos(this.root.rotation.y));
    const a = V().set(0.06, 0.97, -0.17).applyMatrix4(this.body.matrixWorld);
    const h = Math.min(dt, 0.033), wind = V().set(0.8, 0, 0.45).multiplyScalar(1.2 + Math.sin(t * 1.7) * 0.7), pull = this.state === 'air' ? 2.6 : lerp(0.6, 2.4, clamp(this.speed / 6));
    // Scaled by the frame's length, so the cloth flies the same on a 30 Hz and a 240 Hz screen.
    const keep = h > 0 ? 0.93 ** (h * 60) * Math.min(2, h / (this.clothH || h)) : 0; if (h > 0) this.clothH = h;
    N.forEach((n, i) => {
      if (!i) { n.p.copy(a); return; }
      const v = V().subVectors(n.p, n.o).multiplyScalar(keep); n.o.copy(n.p); n.p.add(v);
      n.p.x += (wind.x + back.x * 4 + Math.sin(t * 7 + i) * 0.8) * h * h * pull; n.p.z += (wind.z + back.z * 4 + Math.cos(t * 6 + i) * 0.8) * h * h * pull; n.p.y -= 7 * h * h;
    });
    for (let k = 0; k < 4; k++) for (let i = 1; i < N.length; i++) {
      const p = N[i - 1].p, q = N[i].p, d = V().subVectors(q, p), l = d.length() || 1e-3, e = (l - seg) / l;
      if (i === 1) q.addScaledVector(d, -e); else { q.addScaledVector(d, -e * 0.5); p.addScaledVector(d, e * 0.5); }
      // Keep the cloth outside the hero's back.
      const ox = q.x - this.pos.x, oz = q.z - this.pos.z, r = Math.hypot(ox, oz); if (r < 0.3 && q.y < this.pos.y + 1) { q.x += back.x * (0.3 - r); q.z += back.z * (0.3 - r); }
      q.y = Math.max(q.y, this.pos.y + 0.08);
    }
    const P = this.scarf.geometry.attributes.position, Q = this.scarf.geometry.attributes.normal, side = V().set(back.z, 0, -back.x);
    N.forEach((n, i) => { const w = 0.055 + i * 0.008; for (const s of [0, 1]) { const k = s ? w : -w; P.setXYZ(i * 2 + s, n.p.x + side.x * k, n.p.y + k * 0.75, n.p.z + side.z * k); Q.setXYZ(i * 2 + s, back.x * 0.6, 0.7, back.z * 0.6); } });
    P.needsUpdate = Q.needsUpdate = true;
  }
}

/* ================= Lint, the guide ================= */
export class Lint {
  constructor(game) { this.g = game; Object.assign(this, M.lint()); this.pos = this.root.position; this.side = 1; this.last = V(); game.scene.add(this.root); }

  update(dt, t, goal) {
    const h = this.g.hero, to = V();
    if (this.perch) to.copy(this.perch); else if (this.g.lock) to.copy(this.g.lock.pos).setY(this.g.lock.pos.y + (this.g.lock.tall || 1.35));
    else {
      const d = goal ? V().set(goal.x - h.pos.x, 0, goal.z - h.pos.z) : V(), far = d.length(); if (far > 0.1) d.divideScalar(far);
      to.copy(h.pos).addScaledVector(d, far > 6 ? 1.7 : 0.7); to.y = h.pos.y + 1.65; to.x += Math.sin(t * 0.9) * 0.25; to.z += Math.cos(t * 1.1) * 0.25;
      // When the way leads back past the camera, it keeps to one side instead of hiding the hero.
      const c = this.g.camera.position, cx = c.x - h.pos.x, cz = c.z - h.pos.z, cl = Math.hypot(cx, cz) || 1, ox = to.x - h.pos.x, oz = to.z - h.pos.z;
      const toward = (ox * cx + oz * cz) / cl, aside = (ox * cz - oz * cx) / cl; if (Math.abs(aside) > 0.45) this.side = Math.sign(aside);
      const move = Math.max(0, 1.15 - aside * this.side) * this.side * smooth(-0.1, 0.5, toward); to.x += cz / cl * move; to.z -= cx / cl * move;
    }
    to.y += Math.sin(t * 2.6) * 0.1;
    // Carried along with the hero, so a run does not leave it behind.
    const mx = h.pos.x - this.last.x, my = h.pos.y - this.last.y, mz = h.pos.z - this.last.z; this.last.copy(h.pos);
    if (!this.perch && !this.g.lock && mx * mx + mz * mz < 1) { this.pos.x += mx * 0.9; this.pos.y += my * 0.9; this.pos.z += mz * 0.9; }
    this.pos.lerp(to, 1 - Math.exp(-(this.perch ? 5 : 3.2) * dt)); this.root.quaternion.copy(this.g.camera.quaternion);
    this.wings.forEach((w, i) => { w.scale.x = 0.55 * (0.5 + 0.5 * Math.abs(Math.sin(t * 22 + i))); });
    this.glow.scale.setScalar(1.05 + Math.sin(t * 4) * 0.12);
    if (Math.random() < dt * 7) this.g.fx.emit(this.pos, { n: 1, color: 0xb8fff2, speed: 0.2, up: -0.1, size: 0.05, life: 0.9, gravity: 0.4, spread: 0.08 });
  }
}

/* ================= bugs ================= */
export class Bug {
  constructor(game, x, z, i, color = [0x7a3fa0, 0x2f7f8c, 0xb0482f][i % 3]) {
    this.g = game; Object.assign(this, M.bug(color)); this.home = V().set(x, ground(x, z), z); this.i = i;
    this.pos = this.root.position; this.r = 0.55; this.vel = V(); this.root.rotation.order = 'YXZ'; game.scene.add(this.root); this.spawn();
  }

  spawn() { this.pos.copy(this.home); this.hp = this.hpMax || 2; this.dead = 0; this.flash = 0; this.push = V(); this.yaw = this.to = this.i; this.root.visible = true; this.root.scale.setScalar(1); this.root.rotation.set(0, this.yaw, 0); this.wander = 0; this.lunge = 0; this.cool = 0; this.sq = this.sqv = this.hop = 0; this.alert = false; }

  hit(from, dmg = 1) {
    if (this.dead || this.hidden) return; this.g.landed = null; this.hp -= dmg; this.flash = 0.16; const d = V().subVectors(this.pos, from).setY(0).normalize(); this.push.copy(d.multiplyScalar(11)); this.sqv = -5;
    this.g.audio.sfx('hit'); this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.5), { n: 9, color: [0xffffff, 0xf7d76a], speed: 4, life: 0.35 }); this.g.hitStop(0.05);
    if (this.hp <= 0) { this.dead = 0.001; this.g.onBug(this); }
  }

  update(dt, t) {
    if (this.dead) {
      // Knocked over backwards, it lands on its shell, kicks its legs in the air and pops.
      this.dead += dt; const k = this.dead / 0.72;
      if (k < 1) {
        const over = smooth(0, 0.42, k), pop = smooth(0.86, 1, k); walk(this.pos, this.push.x * dt, this.push.z * dt, 0.45, this.g.world); this.push.multiplyScalar(Math.exp(-5 * dt));
        this.pos.y = ground(this.pos.x, this.pos.z) + Math.sin(clamp(k / 0.42) * PI) * 0.75 + over * 0.52; this.root.rotation.x = -over * PI; this.root.rotation.z = Math.sin(this.dead * 26) * 0.16 * over;
        this.root.scale.setScalar((1 + pop * 0.25) * (1 - smooth(0.93, 1, k) * 0.9)); this.shell.rotation.x = 0; this.shell.scale.setScalar(1); this.shell.material.emissive.setScalar(this.dead < 0.12 ? 0.32 : pop * 0.4);
        this.legs.forEach((l, i) => { l.rotation.y = Math.sin(this.dead * 38 + i * 2.1) * 0.75; });
      } else if (this.root.visible) { this.root.visible = false; this.root.rotation.set(0, this.yaw, 0); this.pos.y = ground(this.pos.x, this.pos.z); this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.4), { n: 22, color: [0xb56bd6, 0xffffff, 0x9ff5e6], speed: 3.4, up: 3, size: 0.15, life: 0.6 }); this.g.rings.add(this.pos, { color: 0xe6c8ff, to: 1.5, time: 0.35, y: 0.3 }); this.g.drop(this.pos); }
      if (this.dead > (this.back || 45) && !this.twin && this.home.distanceTo(this.g.hero.pos) > 32) this.spawn();
      return;
    }
    const h = this.g.hero, d = V().subVectors(h.pos, this.pos); d.y = 0; const dist = d.length();
    if (dist > 55) { this.root.visible = false; return; } this.root.visible = true; if (this.special?.(dt, t, dist, d)) return;
    this.flash -= dt; this.cool -= dt; let sp = 0;
    const chase = !this.g.busy && !this.g.landed && h.armed && dist < 8.5 && this.home.distanceTo(this.pos) < 15 && h.state !== 'down';
    if (chase && !this.alert) { this.hop = 0.34; this.g.audio.sfx('blip'); } this.alert = chase; this.hop = Math.max(0, this.hop - dt);
    if (chase) {
      this.yaw = dampAngle(this.yaw, Math.atan2(d.x, d.z), 5, dt); sp = 2.5;
      if (dist < 2.6 && this.cool < 0) { this.lunge = 0.5; this.cool = 1.7; }
      if (this.lunge > 0) { this.lunge -= dt; sp = this.lunge > 0.28 ? 0 : 7.5; }
      if (this.hop) sp = 0; // startled: a jump on the spot before it comes for the hero
      if (dist < 0.95 && this.push.length() < 2 && Math.abs(h.pos.y - this.pos.y) < 1) { h.hurt(1, this.pos); this.push.copy(d.normalize().multiplyScalar(-6)); }
    } else {
      // Turns back as soon as it strays, so it never drifts to where people arrive.
      const out = this.home.distanceTo(this.pos), back = Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z); this.wander -= dt;
      if (out > 5) { this.to = back; this.go = true; } else if (this.wander < 0) { this.wander = 1.5 + Math.random() * 2.5; this.to = out > 4 ? back : Math.random() * 6.28; this.go = Math.random() < 0.6; }
      this.yaw = dampAngle(this.yaw, this.to, 3, dt); sp = this.go ? 1.1 : 0;
    }
    walk(this.pos, (Math.sin(this.yaw) * sp + this.push.x) * dt, (Math.cos(this.yaw) * sp + this.push.z) * dt, 0.45, this.g.world); this.push.multiplyScalar(Math.exp(-7 * dt)); this.#apart(dt);
    this.pos.y = ground(this.pos.x, this.pos.z) + (this.lunge > 0 && this.lunge < 0.28 ? 0.25 : 0) + Math.sin(this.hop / 0.34 * PI) * 0.45; this.root.rotation.y = this.yaw;
    const s = Math.min(dt, 0.04); this.sqv += (-this.sq * 300 - this.sqv * 14) * s; this.sq = clamp(this.sq + this.sqv * s, -0.35, 0.25); this.shell.scale.set(1 - this.sq * 0.6, 1 + this.sq, 1 - this.sq * 0.6);
    this.shell.position.y = Math.abs(Math.sin(t * (4 + sp * 3) + this.i)) * 0.05; this.shell.rotation.x = this.lunge > 0.28 ? -0.28 : 0;
    this.legs.forEach((l, i) => { l.rotation.y = Math.sin(t * (6 + sp * 5) + i * 2.1) * 0.5 * Math.min(1, sp + 0.15); });
    this.shell.material.emissive.setScalar(this.flash > 0 ? 0.32 : 0);
  }

  // Shoulder to shoulder, never one inside the other.
  #apart(dt) {
    for (const o of this.g.bugs) {
      if (o === this || o.dead || o.hidden) continue; const x = this.pos.x - o.pos.x, z = this.pos.z - o.pos.z, d = Math.hypot(x, z); if (d > 1.15) continue;
      const a = d > 0.01 ? Math.atan2(x, z) : Math.random() * 6.28, s = (1.15 - d) * (1 - Math.exp(-12 * dt)); walk(this.pos, Math.sin(a) * s, Math.cos(a) * s, 0.45, this.g.world);
    }
  }
}

// Never there while you look at it. It comes back behind you, and that is the
// moment to turn round and swing.
export class Heisenbug extends Bug {
  constructor(game, x, z) { super(game, x, z, 1, 0x5f7fe8); this.name = 'Heisenbug'; this.shell.material.transparent = true; this.seen = 0; }

  special(dt, t, dist, d) {
    const h = this.g.hero, m = this.shell.material, near = dist < 8.5 && h.armed && !this.g.busy;
    if (this.hidden) {
      this.hidden -= dt; m.opacity = damp(m.opacity, 0, 12, dt); this.root.visible = m.opacity > 0.03;
      if (this.hidden <= 0) {
        this.hidden = 0; this.seen = 0; this.cool = 0.75; const a = h.yaw + PI + (Math.random() - 0.5) * 0.9, x = h.pos.x + Math.sin(a) * 2.9, z = h.pos.z + Math.cos(a) * 2.9, y = ground(x, z);
        if (near && y > 0.4 && Math.abs(y - h.pos.y) < 1.4) this.pos.set(x, y, z); else this.pos.copy(this.home);
        this.g.world.resolve(this.pos, 0.45); this.g.audio.sfx('chime', 2); this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.4), { n: 12, color: [0x9fb4ff, 0xffffff], speed: 2.4 });
      }
      return true;
    }
    m.opacity = damp(m.opacity, 1, 10, dt);
    if (near && Math.abs(angleDiff(h.yaw, Math.atan2(-d.x, -d.z))) < 0.8) this.seen += dt;
    if (this.seen > 1.05 && this.flash < 0) { this.hidden = 0.9; this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.4), { n: 14, color: [0x9fb4ff, 0xffffff], speed: 3 }); this.g.audio.sfx('swing'); if (this.g.lock === this) this.g.setLock(null); }
    return false;
  }
}

// Two bugs that restart each other: both have to go within a few seconds.
export function racePair(game, x, z) {
  const pair = [0, 1].map((i) => { const b = new Bug(game, x + i * 1.6, z + i * 0.8, i, i ? 0xe0862f : 0x2fa06a); b.name = 'Race condition'; b.r = 0.55; b.hp = b.hpMax = 1; return b; });
  pair[0].twin = pair[1]; pair[1].twin = pair[0];
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8, depthWrite: false })); game.scene.add(wire);
  return { bugs: pair, update(dt, t) {
    const [a, b] = pair, up = [a, b].filter((v) => !v.dead); wire.visible = up.length === 2 && a.root.visible;
    if (wire.visible) { wire.position.copy(a.pos).add(b.pos).multiplyScalar(0.5); wire.position.y += 0.5; wire.lookAt(b.pos.x, b.pos.y + 0.5, b.pos.z); wire.scale.set(1, 1, a.pos.distanceTo(b.pos)); wire.material.opacity = 0.5 + Math.sin(t * 14) * 0.3; }
    if (up.length === 1) { const d = up[0].twin; if (d.dead > 4.5) { d.home.copy(up[0].pos); d.spawn(); d.home.set(x, ground(x, z), z); game.audio.sfx('no'); game.fx.emit(V().copy(d.pos).setY(d.pos.y + 0.4), { n: 16, color: [0xffe08a, 0xffffff], speed: 3 }); game.onRace(false); } }
    if (!up.length) { if (!this.won) { this.won = true; game.onRace(true); } if (Math.min(a.dead, b.dead) > 60 && a.home.distanceTo(game.hero.pos) > 32) { a.spawn(); b.spawn(); this.won = false; } }
  } };
}

/* ================= hens ================= */
export class Hen {
  constructor(game, x, z, flock = false) { this.g = game; this.root = M.hen(); this.pos = this.root.position; this.pos.set(x, ground(x, z), z); this.home = V().copy(this.pos); this.r = 0.4; this.yaw = Math.random() * 6; this.wait = Math.random() * 3; this.panic = 0; this.flock = flock; this.life = 8; game.scene.add(this.root); }

  hit(from) { if (this.flock) return; this.panic = 2.2; this.yaw = Math.atan2(this.pos.x - from.x, this.pos.z - from.z); this.g.audio.sfx('cluck'); this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.4), { n: 7, color: 0xffffff, speed: 1.6, up: 2, gravity: 2, life: 1 }); this.g.onHen(); }

  update(dt, t) {
    const h = this.g.hero.pos;
    if (this.flock) {
      this.life -= dt; const d = V().subVectors(h, this.pos); const a = Math.atan2(d.x, d.z); this.yaw = dampAngle(this.yaw, a, 2.4, dt);
      this.pos.x += Math.sin(this.yaw) * 7.5 * dt; this.pos.z += Math.cos(this.yaw) * 7.5 * dt; this.pos.y = damp(this.pos.y, h.y + 0.5 + Math.sin(t * 9 + this.wait * 9) * 0.35, 3, dt);
      this.root.rotation.set(0.2, this.yaw, Math.sin(t * 24 + this.wait) * 0.35); this.#flap(1, t); if (d.length() < 0.8) this.g.hero.hurt(1, this.pos);
      if (this.life < 0) { this.g.scene.remove(this.root); this.gone = true; } return;
    }
    if (h.distanceTo(this.pos) > 50) return;
    let sp = 0; this.panic -= dt; this.wait -= dt;
    if (this.panic > 0) { sp = 5; this.yaw += Math.sin(t * 9) * dt * 6; if (Math.random() < dt * 8) this.g.fx.emit(this.pos, { n: 1, color: 0xffffff, speed: 1, up: 2, gravity: 2, life: 0.8 }); }
    else { if (this.wait < 0) { this.wait = 1 + Math.random() * 3; this.go = Math.random() < 0.5; this.to = this.home.distanceTo(this.pos) > 4 ? Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z) : Math.random() * 6.28; } this.yaw = dampAngle(this.yaw, this.to ?? this.yaw, 4, dt); sp = this.go ? 0.9 : 0; }
    walk(this.pos, Math.sin(this.yaw) * sp * dt, Math.cos(this.yaw) * sp * dt, 0.25, this.g.world);
    this.pos.y = ground(this.pos.x, this.pos.z) + (sp ? Math.abs(Math.sin(t * sp * 7)) * 0.07 : 0);
    this.root.rotation.set(!sp && Math.sin(t * 1.3 + this.home.x) > 0.55 ? 0.6 + Math.sin(t * 14) * 0.2 : 0, this.yaw, this.panic > 0 ? Math.sin(t * 28) * 0.2 : 0); this.#flap(this.panic > 0 ? 1 : 0, t);
  }

  #flap(k, t) { this.root.children.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * k * (1.45 + Math.sin(t * 34 + this.home.x) * 0.75); w.scale.set(1, 1 + k * 1.1, 1 + k * 0.25); }); }
}

/* ================= the Monolith =================
   A stack of slabs that hops after the hero and slams. Each slam leaves it
   stuck for a moment; a hit then knocks the bottom slab out, which settles on a
   pedestal and runs as a service of its own. */
export class Monolith {
  constructor(game, gone) {
    this.g = game; this.home = V().set(0, ground(0, -45), -45); this.root = new THREE.Group(); this.pos = this.root.position; this.pos.copy(this.home); this.r = 1.75;
    this.slabs = [0, 1, 2, 3].map((i) => { const m = M.slab(i, i === 3); this.root.add(m); return m; }); this.services = []; this.state = 'sleep'; this.t = 0; this.yaw = 0; this.y = 0; this.flash = 0;
    this.tall = 4.4; this.name = 'The Monolith'; this.head = this.slabs[3].userData.face; this.mood = [1, 0, 0.35, 1]; this.stars = M.daze(); game.scene.add(this.stars);
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 64).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: 0xff5a40, transparent: true, depthWrite: false, side: THREE.DoubleSide })); this.mark.visible = false; game.scene.add(this.mark);
    game.scene.add(this.root); this.col = { x: 0, z: 0, r: 1.35 }; game.world.colliders.push(this.col);
    this.#stack(true); for (let i = 0; i < gone; i++) this.#release(true);
    if (!this.slabs.length) this.#finish(true);
  }

  #stack(now) { let y = 0; for (const s of this.slabs) { s.userData.y = y + 0.46; if (now) s.position.set(0, s.userData.y, 0); y += 0.94; } }

  #release(now) {
    const s = this.slabs.shift(), i = this.services.length, p = this.g.world.refs.pedestals[i], to = V().copy(p.position).setY(p.position.y + 1.95);
    this.g.scene.attach(s); s.userData.from = V().copy(s.position); s.userData.to = to; s.userData.k = now ? 1 : 0; this.services.push(s); this.#stack(now);
    s.add(halo(M.SERVICES[i], 5, 0.5)); return s;
  }

  // What it is about to do shows on its face: eyes shut asleep, brows down and red before a slam, slack and seeing stars when it can be hurt.
  #face(dt, t) {
    const f = this.head, st = this.state, to = MOODS[st] || MOODS.hop, m = this.mood; for (let i = 0; i < 4; i++) m[i] = damp(m[i], to[i], 16, dt); const dizzy = st === 'stun';
    f.lamp.color.setHex(0xffe08a).lerp(RAGE, m[3]); f.eyes.forEach((e, i) => { const s = i ? 1 : -1; e.scale.y = m[0]; e.rotation.z = dizzy ? Math.sin(t * 9 + i * 2) * 0.35 : 0; const b = f.brows[i]; b.rotation.z = s * m[1]; b.position.y = 0.28 - Math.abs(m[1]) * 0.12 + (dizzy ? 0.1 + Math.sin(t * 7 + i) * 0.02 : 0); });
    f.mouth.scale.set(1 - m[2] * 0.45, 1 + m[2] * 1.9, 1); const on = dizzy && this.slabs.length > 0; this.stars.visible = on;
    if (on) { const k = smooth(0, 0.25, this.t) * smooth(0, 0.3, 2.8 / (1 + this.services.length * 0.16) - this.t); this.stars.position.copy(this.pos).y += this.slabs.length * 0.94 + 0.45; this.stars.children.forEach((c, i) => { const a = t * 3.2 + i * PI / 2; c.position.set(Math.cos(a) * 1.25, Math.sin(t * 5 + i * 1.7) * 0.1, Math.sin(a) * 1.25); c.rotation.y = t * 4 + i; c.scale.setScalar(Math.max(k, 0.001)); }); }
  }

  #finish(now) { this.state = 'done'; this.col.off = true; this.root.visible = false; if (!now) this.g.onBoss(); }

  get active() { return this.state !== 'sleep' && this.state !== 'done'; }
  get left() { return this.slabs.length; }

  hit() {
    if (this.state === 'done') return;
    if (this.state !== 'stun') { this.g.audio.sfx('clank'); this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 1), { n: 6, color: 0xffe9a0, speed: 5, life: 0.25 }); if (this.state === 'sleep') this.wake(); return; }
    this.flash = 0.25; this.g.hitStop(0.1); this.g.shake(0.35); this.g.audio.sfx('crack'); this.#release();
    this.g.fx.emit(V().copy(this.pos).setY(this.pos.y + 0.5), { n: 30, color: [0x7d7c86, 0x8d8c94, M.SERVICES[this.services.length - 1]], speed: 6, up: 5, size: 0.2, life: 0.8 }); this.g.onSlab(this.services.length);
    const last = !this.slabs.length, floor = V().copy(this.pos).setY(ground(this.pos.x, this.pos.z)); this.g.rubble.burst(floor, last ? { n: 40, speed: 7, up: 9, size: 0.42, out: 0.7 } : { n: 9, speed: 5, up: 6, out: 1 });
    if (last) this.#burst(floor);
    if (!this.slabs.length) { this.state = 'done'; this.col.off = true; setTimeout(() => this.#finish(false), 2000); } else { this.state = 'hop'; this.t = -1.2; this.hops = 0; }
  }

  // The last blow: time stretches while the block flies apart in the colours of its services.
  #burst(floor) {
    this.g.slowMo(1.1); this.g.shake(0.7); this.g.audio.sfx('slam'); this.g.audio.sfx('burst'); const c = floor.clone().setY(floor.y + 1.1); this.g.rubble.split(floor);
    for (const color of M.SERVICES) this.g.fx.emit(c, { n: 34, color: [color, 0xffffff], speed: 9, up: 1.5, size: 0.24, life: 1.1, gravity: 3, spread: 0.3, ball: true, glow: 1.8 });
    this.g.rings.add(floor, { color: 0xffd98a, to: 9, time: 0.7 }); this.g.rings.add(floor, { color: 0xffffff, to: 6, time: 0.5 });
  }

  wake() { if (this.state !== 'sleep') return; this.state = 'hop'; this.t = -0.8; this.hops = 0; this.g.audio.sfx('rumble'); this.g.shake(0.4); this.g.onWake(); }

  update(dt, t) {
    this.services.forEach((s, i) => {
      const u = s.userData; u.k = Math.min(1, u.k + dt / 1.1); const k = u.k < 1 ? 1 - Math.pow(1 - u.k, 2) : 1;
      s.position.lerpVectors(u.from, u.to, k); s.position.y += Math.sin(k * PI) * 5 + (k === 1 ? Math.sin(t * 2 + i) * 0.1 : 0); s.scale.setScalar(lerp(1, 0.42, k)); s.rotation.y += dt * (k < 1 ? 9 : 0.8);
    });
    this.mark.visible = this.state === 'leap'; this.#face(dt, t); if (this.state === 'done') return; this.tall = this.slabs.length * 0.94 + 0.6;
    const h = this.g.hero, d = V().subVectors(h.pos, this.pos).setY(0), dist = d.length(); this.t += dt; this.flash -= dt; const pace = 1 + this.services.length * 0.16;
    const leash = Math.hypot(h.pos.x, h.pos.z + 45);
    if (this.state !== 'sleep' && !this.g.busy && dist > 0.6) this.yaw = dampAngle(this.yaw, Math.atan2(d.x, d.z), this.state === 'stun' ? 2.5 : 5, dt); // it always turns its face to the hero
    if (this.state !== 'sleep' && (leash > 17.5 || h.state === 'down')) { this.state = 'sleep'; this.root.scale.setScalar(1); this.root.rotation.z = 0; this.g.onLeash(); }
    if (this.state === 'sleep') { this.pos.lerp(this.home, 1 - Math.exp(-2 * dt)); this.y = damp(this.y, 0, 5, dt); this.yaw = dampAngle(this.yaw, 0, 2, dt); if (leash < 11 && !this.g.busy && h.armed) this.wake(); }
    else if (this.g.busy) { this.t -= dt; }
    else if (this.state === 'hop') {
      const len = 0.62 / pace, k = clamp(this.t / len);
      if (this.t > 0) { this.y = Math.sin(k * PI) * 0.75; const sp = Math.min(4.6 * pace, dist / 0.3); if (dist > 1.6) { this.pos.x += d.x / dist * sp * dt; this.pos.z += d.z / dist * sp * dt; }
        // It never follows the hero off the terrace.
        const out = Math.hypot(this.pos.x, this.pos.z + 45); if (out > 12) { this.pos.x *= 12 / out; this.pos.z = -45 + (this.pos.z + 45) * 12 / out; } }
      if (k >= 1) { this.t = -0.16; this.y = 0; this.hops++; this.g.audio.sfx('thud'); this.g.shake(0.1); this.g.rings.add(this.pos, { color: 0xd8cfc0, to: 2.6, time: 0.3 }); if (this.hops >= 3 || dist < 3.2) { this.state = 'wind'; this.t = 0; } }
      if (dist < 1.95 && this.y < 0.5 && this.t > 0) h.hurt(1, this.pos);
    } else if (this.state === 'wind') {
      const k = clamp(this.t / (0.6 / pace)); this.root.scale.set(1 + k * 0.1, 1 - k * 0.18, 1 + k * 0.1);
      if (k >= 1) { this.state = 'leap'; this.t = 0; this.a = V().copy(this.pos); this.b = V().copy(h.pos); const l = Math.hypot(this.b.x, this.b.z + 45); if (l > 12) { this.b.x *= 12 / l; this.b.z = -45 + (this.b.z + 45) * 12 / l; } this.root.scale.setScalar(1); this.g.audio.sfx('roll'); }
    } else if (this.state === 'leap') {
      const len = 0.85 / pace, k = clamp(this.t / len); this.mark.position.set(this.b.x, ground(this.b.x, this.b.z) + 0.1, this.b.z); this.mark.scale.setScalar(lerp(4.6, 1.9, k)); this.mark.material.opacity = 0.3 + k * 0.45; this.pos.x = lerp(this.a.x, this.b.x, smooth(0, 0.85, k)); this.pos.z = lerp(this.a.z, this.b.z, smooth(0, 0.85, k)); this.y = Math.sin(Math.pow(k, 0.75) * PI) * 4.6;
      // Coming straight down on a hero who stood still: knock them out towards the camera, in plain view.
      if (dist < 0.3 && this.y < 1.3) { const c = V().subVectors(this.g.camera.position, this.pos).setY(0).normalize(); h.pos.addScaledVector(c, 0.31); }
      if (k >= 1) {
        this.y = 0; this.state = 'stun'; this.t = 0; this.g.audio.sfx('slam'); this.g.shake(0.6); let done = false; const at = V().copy(this.pos);
        if (dist < 1.9) h.hurt(2, this.pos, true);
        this.g.rings.add(this.pos, { color: 0xffd98a, to: 5.2, time: 0.55, onFront: (s) => { if (!done && Math.abs(h.pos.distanceTo(at) - s) < 0.55) { done = true; h.hurt(1, at, true); } } });
        const floor = V().copy(this.pos).setY(ground(this.pos.x, this.pos.z)); this.g.rubble.split(floor); this.g.rubble.burst(floor, { n: 12, speed: 4.5, up: 5.5, size: 0.24, out: 1.5 });
        this.g.fx.emit(floor, { n: 34, color: [0xd8cfc0, 0xe9e2d4, 0xbdb5a6], speed: 8, up: 1.6, size: 0.5, life: 0.75, gravity: 1.2, spread: 1.2 });
      }
    } else if (this.state === 'stun') { this.root.rotation.z = Math.sin(t * 22) * 0.015; if (this.t > 2.8 / pace) { this.state = 'hop'; this.t = -0.3; this.hops = 0; this.root.rotation.z = 0; } }
    this.pos.y = ground(this.pos.x, this.pos.z) + this.y; this.root.rotation.y = this.yaw; this.col.x = this.pos.x; this.col.z = this.pos.z; this.col.off = this.y > 1.2;
    const open = this.state === 'stun';
    this.slabs.forEach((s, i) => { s.position.y = damp(s.position.y, s.userData.y, 14, dt); s.rotation.y = this.state === 'hop' ? Math.sin(t * 5 + i * 1.4) * 0.07 : 0; s.position.x = open ? Math.sin(t * 6 + i * 1.6) * 0.09 : 0; s.material.emissive.setScalar(Math.max(0, this.flash) * 1.4); s.userData.glyph.scale.set(1, open && !i ? 3.2 + Math.sin(t * 14) * 1.2 : 1, 1); });
  }
}
