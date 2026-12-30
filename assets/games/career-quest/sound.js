// Tiny square-wave effects and the music. On by default, but browsers keep a page silent
// until the visitor clicks or presses a key, so both start with that.
import { createMusic } from './music.js';

let ctx = null, music = null, scene = 'day';
export const sound = {
  on: true,
  set(on) {
    this.on = on;
    if (on) this.wake(); else ctx?.suspend();
  },
  wake() {
    if (!this.on || ctx?.state === 'running') return;
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      music = createMusic(ctx);
      music.scene(scene);
      setInterval(() => { if (ctx.state === 'running') music.tick(); }, 100);
      document.addEventListener('visibilitychange', () => { if (document.hidden || !this.on) ctx.suspend(); else ctx.resume(); });
    }
    ctx.resume();
  },
  // 'day', 'dusk' or 'battle'
  scene(name) {
    scene = name;
    if (this.on) music?.scene(name);
  },
  play(name) {
    if (!this.on || !ctx) return;
    if (name === 'win') music.duck(0.9);
    const seq = SFX[name];
    let t = ctx.currentTime;
    for (const [freq, len] of seq) {
      if (freq) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square';
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.035, t);
        g.gain.exponentialRampToValueAtTime(0.0005, t + len);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + len);
      }
      t += len * 0.8;
    }
  },
};
for (const type of ['pointerup', 'click', 'keydown']) document.addEventListener(type, () => sound.wake(), true);

const SFX = {
  text: [[620, 0.03]],
  ok: [[880, 0.05], [1175, 0.08]],
  bump: [[120, 0.08]],
  wild: [[440, 0.07], [660, 0.07], [440, 0.07], [660, 0.07], [880, 0.07], [660, 0.07], [990, 0.2]],
  hit: [[200, 0.05], [140, 0.05], [90, 0.1]],
  throw: [[500, 0.05], [700, 0.05], [950, 0.08]],
  wobble: [[330, 0.06], [260, 0.08]],
  win: [[523, 0.11], [659, 0.11], [784, 0.11], [1047, 0.16], [784, 0.1], [1047, 0.36]],
  zone: [[392, 0.09], [587, 0.16]],
};
