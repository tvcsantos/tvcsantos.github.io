// All sound is synthesised here: an original tune plus effects. No samples.
let ctx, master, music, level = 0.88, bed = null, on = true, timer, step = 0, next = 0, mood = 'field', watched = false;

const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

function tone(f, t, len, { type = 'sine', vol = 0.2, a = 0.01, to = null, out = master, vib = 0, cut = 0 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
  if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * vib, t + Math.min(0.35, len)); l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + len + 0.1); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  let n = o; if (cut) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; o.connect(fl); n = fl; }
  n.connect(g).connect(out); o.start(t); o.stop(t + len + 0.05);
}
let buf;
function hiss(t, len, { vol = 0.2, f0 = 2000, f1 = 600, q = 1, type = 'bandpass', swell = 0 } = {}) {
  if (!buf) { buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + len);
  // A narrow band keeps little of the noise, so make up for what the filter takes away.
  if (type === 'bandpass') vol *= Math.min(5, Math.sqrt(ctx.sampleRate / 2 * q / Math.sqrt(f0 * f1)));
  g.gain.setValueAtTime(swell ? 0.001 : vol, t); if (swell) g.gain.linearRampToValueAtTime(vol, t + len * swell); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5, len + 0.05);
}

// Small speakers play nothing below about 400 Hz, so every deep sound also gets a part above that.
const SFX = {
  swing: (t) => hiss(t, 0.2, { vol: 0.12, f0: 900, f1: 4200, q: 1.4, swell: 0.4 }),
  roll: (t) => hiss(t, 0.34, { vol: 0.09, f0: 700, f1: 250, swell: 0.3 }),
  step: (t, on) => {
    if (on === 'wood') { tone(170, t, 0.07, { type: 'triangle', vol: 0.07, to: 110 }); hiss(t, 0.05, { vol: 0.07, f0: 1500, f1: 700 }); } else if (on === 'stone') { hiss(t, 0.045, { vol: 0.12, f0: 2100, f1: 1100, q: 2 }); } else if (on === 'water') hiss(t, 0.16, { vol: 0.07, f0: 1500, f1: 500 });
    else { const [v, f, l] = { sand: [0.08, 1300, 0.09], path: [0.13, 1000, 0.05] }[on] || [0.1, 3000, 0.07]; hiss(t, l, { vol: v, f0: f * (0.9 + Math.random() * 0.2), f1: f * 0.45 }); }
  },
  splash: (t, k = 1) => { hiss(t, 0.5, { vol: 0.15 * k, f0: 2600, f1: 350, q: 0.6 }); tone(300, t, 0.2, { vol: 0.1 * k, to: 90 }); },
  sail: (t) => { hiss(t, 0.35, { vol: 0.24, f0: 400, f1: 1700, q: 0.8 }); tone(130, t, 0.12, { vol: 0.12, to: 70 }); },
  lock: (t) => { tone(1320, t, 0.06, { type: 'triangle', vol: 0.12 }); tone(1760, t + 0.05, 0.1, { type: 'triangle', vol: 0.12 }); },
  charge: (t) => { tone(660, t, 0.25, { type: 'triangle', vol: 0.09, to: 1320 }); tone(1980, t + 0.12, 0.3, { vol: 0.05 }); },
  spin: (t) => { hiss(t, 0.42, { vol: 0.24, f0: 700, f1: 5200, q: 1.2 }); tone(880, t, 0.35, { type: 'triangle', vol: 0.05, to: 1760 }); },
  hit: (t) => { tone(240, t, 0.14, { type: 'square', vol: 0.2, to: 80 }); hiss(t, 0.1, { vol: 0.5, f0: 2600, f1: 700 }); },
  clank: (t) => { tone(1250, t, 0.2, { type: 'triangle', vol: 0.24 }); tone(1790, t, 0.14, { type: 'triangle', vol: 0.15 }); },
  crack: (t) => { hiss(t, 0.4, { vol: 0.4, f0: 1500, f1: 120 }); tone(140, t, 0.4, { type: 'square', vol: 0.18, to: 45 }); },
  hurt: (t) => { tone(420, t, 0.25, { type: 'sawtooth', vol: 0.2, to: 150, cut: 1800 }); hiss(t, 0.12, { vol: 0.34, f0: 1200, f1: 300 }); },
  thud: (t) => { tone(110, t, 0.18, { vol: 0.35, to: 48 }); hiss(t, 0.12, { vol: 0.16, f0: 1000, f1: 420 }); },
  slam: (t) => { tone(95, t, 0.6, { vol: 0.6, to: 30 }); hiss(t, 0.5, { vol: 0.35, f0: 700, f1: 80, type: 'lowpass' }); hiss(t, 0.35, { vol: 0.24, f0: 1700, f1: 450 }); },
  rumble: (t) => { tone(52, t, 1.3, { vol: 0.5, to: 38, type: 'triangle' }); hiss(t, 1.2, { vol: 0.25, f0: 240, f1: 70, type: 'lowpass' }); hiss(t, 1.2, { vol: 0.09, f0: 800, f1: 480, swell: 0.25 }); },
  door: (t) => { hiss(t, 1.5, { vol: 0.3, f0: 380, f1: 160, type: 'lowpass' }); tone(58, t, 1.5, { vol: 0.25, type: 'triangle' }); hiss(t, 1.4, { vol: 0.07, f0: 1000, f1: 700, q: 1.5, swell: 0.2 }); },
  burst: (t) => { tone(170, t, 0.3, { vol: 0.16, to: 48 }); hiss(t, 0.25, { vol: 0.12, f0: 1500, f1: 500 }); hiss(t + 0.18, 0.7, { vol: 0.05, f0: 5200, f1: 2800, q: 0.8 }); },
  pot: (t) => { hiss(t, 0.18, { vol: 0.3, f0: 3800, f1: 1200, q: 0.7 }); tone(900, t, 0.08, { type: 'triangle', vol: 0.08, to: 500 }); },
  cut: (t) => hiss(t, 0.1, { vol: 0.17, f0: 5200, f1: 2600 }),
  cluck: (t) => { for (let i = 0; i < 3; i++) tone(620 + i * 90, t + i * 0.09, 0.08, { type: 'sawtooth', vol: 0.07, to: 900 + i * 120, cut: 2400 }); },
  gem: (t) => { [81, 85, 88, 93].forEach((n, i) => tone(hz(n), t + i * 0.055, 0.3, { type: 'triangle', vol: 0.12 })); },
  heart: (t) => { tone(hz(76), t, 0.12, { type: 'triangle', vol: 0.14 }); tone(hz(83), t + 0.09, 0.25, { type: 'triangle', vol: 0.14 }); },
  blip: (t) => tone(620 + Math.random() * 90, t, 0.035, { type: 'triangle', vol: 0.14 }),
  ok: (t) => { tone(hz(74), t, 0.09, { type: 'triangle', vol: 0.1 }); tone(hz(81), t + 0.06, 0.14, { type: 'triangle', vol: 0.1 }); },
  no: (t) => { tone(hz(56), t, 0.18, { type: 'square', vol: 0.07 }); tone(hz(52), t + 0.16, 0.3, { type: 'square', vol: 0.07 }); },
  beep: (t) => tone(1980, t, 0.07, { type: 'square', vol: 0.05 }),
  bell: (t) => { for (const [m, v, l] of [[1, 0.25, 2.2], [2.01, 0.14, 1.6], [2.98, 0.09, 1.1], [4.2, 0.05, 0.7]]) tone(392 * m, t, l, { vol: v, a: 0.004 }); },
  chime: (t, i = 0) => { tone(hz(69 + [0, 4, 7, 11][i % 4]), t, 0.8, { vol: 0.18, type: 'triangle' }); tone(hz(81 + [0, 4, 7, 11][i % 4]), t, 0.6, { vol: 0.07 }); },
  solved: (t) => { [67, 70, 74, 79, 77, 82].forEach((n, i) => tone(hz(n), t + i * 0.085, 0.35, { type: 'triangle', vol: 0.12 })); },
  item: (t) => { [[62, 0], [66, 0.16], [69, 0.32], [71, 0.48], [74, 0.68]].forEach(([n, d]) => { for (const k of [0, 12]) tone(hz(n + k), t + d, d > 0.6 ? 1.5 : 0.22, { type: k ? 'triangle' : 'sawtooth', vol: k ? 0.1 : 0.07, cut: 2600, vib: d > 0.6 ? 0.006 : 0 }); }); [57, 62, 66].forEach((n) => tone(hz(n), t + 0.68, 1.6, { type: 'sawtooth', vol: 0.05, cut: 1500 })); },
  down: (t) => { [69, 65, 62, 57].forEach((n, i) => tone(hz(n), t + i * 0.22, 0.4, { type: 'triangle', vol: 0.13 })); },
};

/* A sixteen-bar tune in 3/4: harp under a wooden flute. D dorian, 8th notes. */
const CH = [[50, 57, 65], [48, 55, 64], [53, 60, 69], [48, 55, 64], [50, 57, 65], [46, 53, 62], [48, 55, 64], [50, 57, 62], [53, 60, 69], [48, 55, 64], [55, 62, 71], [50, 57, 65], [46, 53, 62], [53, 60, 69], [48, 55, 64], [50, 57, 62]];
const MEL = [[74, 3], [76, 1], [77, 2], [76, 4], [72, 2], [69, 3], [72, 1], [77, 2], [79, 6], [81, 3], [79, 1], [77, 2], [74, 4], [70, 2], [72, 2], [76, 2], [79, 2], [74, 6],
  [81, 3], [84, 1], [81, 2], [79, 4], [76, 2], [83, 3], [81, 1], [79, 2], [77, 6], [74, 2], [77, 2], [82, 2], [81, 4], [77, 2], [79, 2], [76, 2], [72, 2], [74, 6]];
const melAt = []; MEL.reduce((s, [n, l]) => { melAt[s] = [n, l]; return s + l; }, 0);

function schedule() {
  // After a stall, pick the tune up again instead of playing the missed notes at once.
  if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
  const spb = mood === 'boss' ? 0.17 : 0.27;
  while (next < ctx.currentTime + 0.3) {
    const i = step % 96, bar = (i / 6) | 0, b = i % 6, c = CH[bar], loop = (step / 96) | 0;
    if (mood === 'boss') {
      const root = [38, 38, 41, 36][(bar >> 1) % 4]; tone(hz(root + (b % 3 === 2 ? 12 : 0)), next, 0.16, { type: 'sawtooth', vol: 0.13, cut: 700, out: music });
      if (b % 3 === 0) { tone(hz(c[b ? 1 : 2] + 12), next, 0.3, { type: 'square', vol: 0.05, cut: 1700, out: music }); tone(90, next, 0.12, { vol: 0.3, to: 45, out: music }); }
      if (melAt[i] && loop % 2) tone(hz(melAt[i][0]), next, 0.35, { type: 'sawtooth', vol: 0.05, cut: 2200, out: music });
    } else {
      const n = [c[0], c[1], c[2], c[1] + 12, c[2], c[1]][b]; tone(hz(n), next, 1.1, { type: 'triangle', vol: b ? 0.055 : 0.095, a: 0.004, out: music });
      if (melAt[i] && loop % 3 !== 2) { const [m, l] = melAt[i]; tone(hz(m), next, l * spb * 1.05 + 0.08, { vol: 0.09, a: 0.045, vib: 0.007, out: music }); tone(hz(m + 12), next, l * spb, { vol: 0.012, a: 0.05, type: 'triangle', out: music }); }
    }
    next += spb; step++;
  }
}

export const audio = {
  get on() { return on; },
  start() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); master = ctx.createGain(); music = ctx.createGain(); music.gain.value = level;
      const loop = (type, f, q) => { const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), b = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; s.buffer = b; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(master); s.start(); return { g: g.gain, f: fl.frequency }; };
      bed = { sea: loop('lowpass', 480, 0.3), wind: loop('bandpass', 520, 0.7), at: 0, wait: 2 };
      const d = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(); d.delayTime.value = 0.27; fb.gain.value = 0.32; wet.gain.value = 0.28;
      music.connect(master); music.connect(d); d.connect(fb).connect(d); d.connect(wet).connect(master);
      const lim = ctx.createDynamicsCompressor(); const trim = ctx.createGain(); trim.gain.value = 0.75; master.connect(lim).connect(trim).connect(ctx.destination); // room for the loudest moments
      master.gain.value = on ? 1 : 0; next = ctx.currentTime + 0.2;
      timer = setInterval(() => { if (on && ctx.state === 'running' && !document.hidden) schedule(); else next = ctx.currentTime + 0.1; }, 90);
    }
    ctx.resume(); if (!watched) { watched = true; document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else ctx.resume(); }); addEventListener('pointerdown', () => { if (ctx.state !== 'running') ctx.resume(); }); }
  },
  set(v) { on = v; if (ctx) master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.05); },
  music(v) { level = v * 1.6; if (ctx) music.gain.setTargetAtTime(level, ctx.currentTime, 0.05); },
  // The sea near the shore, wind up high, birds by day and crickets by night.
  ambience(dt, { shore, night, wind, on: play }) {
    if (!bed || !on || !play || ctx.state !== 'running') return; const t = ctx.currentTime;
    if ((bed.at -= dt) < 0) { bed.at = 0.2; bed.sea.g.setTargetAtTime(shore * (0.09 + 0.06 * Math.sin(t * 0.75) + 0.025 * Math.sin(t * 1.9)), t, 0.3); bed.wind.g.setTargetAtTime(wind * 0.13, t, 0.4); bed.wind.f.setTargetAtTime(480 + Math.sin(t * 0.9) * 160, t, 0.4); }
    if ((bed.wait -= dt) > 0) return;
    if (night > 0.5) { bed.wait = 0.9 + Math.random() * 1.6; const f = 3900 + Math.random() * 500; for (let i = 0; i < 4; i++) tone(f, t + i * 0.055, 0.04, { vol: 0.022, a: 0.006 }); }
    else { bed.wait = 1.4 + Math.random() * 4.5; const f = 2100 + Math.random() * 1500, n = 2 + Math.random() * 4 | 0; for (let i = 0; i < n; i++) tone(f * (1 + Math.random() * 0.2), t + i * 0.13, 0.09, { vol: 0.024, a: 0.015, to: f * (0.8 + Math.random() * 0.6) }); }
  },
  mood(m) { if (m === mood) return; mood = m; step = 0; },
  duck(sec) { if (ctx) { music.gain.cancelScheduledValues(ctx.currentTime); music.gain.setTargetAtTime(level * 0.15, ctx.currentTime, 0.05); music.gain.setTargetAtTime(level, ctx.currentTime + sec, 0.5); } },
  sfx(n, arg) { if (ctx && on && ctx.state === 'running') SFX[n]?.(ctx.currentTime + 0.001, arg); },
  stop() { clearInterval(timer); ctx?.close(); ctx = null; },
};
