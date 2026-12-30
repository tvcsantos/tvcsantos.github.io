// Sound effects and music, all synthesised. The tunes are original. On by default,
// from the moment the visitor starts playing.

const semis = { c: 0, 'c#': 1, d: 2, 'd#': 3, e: 4, f: 5, 'f#': 6, g: 7, 'g#': 8, a: 9, 'a#': 10, b: 11 };
const freq = (n) => {
  const [, name, octave] = n.match(/^([a-g]#?)(\d)$/);
  return 440 * 2 ** ((semis[name] - 9) / 12 + (Number(octave) - 4));
};

// Eighth notes; "-" is a rest. Each tune is a bass line, a lead and a tempo.
const TUNES = {
  grass: {
    bpm: 148, wave: 'square',
    lead: 'g4 - b4 d5 - e5 d5 - b4 - g4 a4 - b4 - - c5 - e5 g5 - e5 c5 - d5 - b4 a4 - - - - g4 - b4 d5 - g5 f#5 - e5 - d5 b4 - d5 - - c5 - b4 a4 - c5 b4 - a4 - f#4 g4 - - - -',
    bass: 'g2 d3 g2 d3 g2 d3 g2 d3 c3 g3 c3 g3 d3 a3 d3 a2 g2 d3 g2 d3 e3 b2 e3 b2 a2 e3 d3 a2 g2 d3 g2 d3',
  },
  cave: {
    bpm: 112, wave: 'triangle',
    lead: 'e4 - - g4 - - b4 - a#4 - - g4 - - - - e4 - - g4 - - c5 - b4 - - - - - - - a4 - - c5 - - e5 - d#5 - - c5 - - - - b4 - a4 - g4 - f#4 - e4 - - - - - - -',
    bass: 'e2 - e2 b2 - e2 - g2 e2 - e2 b2 - e2 - f#2 a2 - a2 e3 - a2 - c3 b2 - b2 f#2 - e2 - -',
  },
  sky: {
    bpm: 164, wave: 'square',
    lead: 'a4 c#5 e5 - a5 - e5 - f#5 - d5 - e5 - - - d5 f#5 a5 - f#5 - d5 - c#5 - e5 - b4 - - - a4 c#5 e5 - a5 - b5 - a5 - f#5 - e5 - - - d5 - c#5 - b4 - g#4 - a4 - - - - - - -',
    bass: 'a2 e3 a2 e3 d3 a3 a2 e3 d3 a3 d3 a3 e3 b3 e3 b2 a2 e3 a2 e3 d3 a3 a2 e3 b2 f#3 e3 b2 a2 e3 a2 -',
  },
  road: {
    bpm: 124, wave: 'sawtooth',
    lead: 'd5 - - a4 - - f5 - e5 - d5 - c5 - - - a#4 - - d5 - - f5 - e5 - c5 - a4 - - - d5 - - f5 - - a5 - g5 - f5 - e5 - - - f5 - e5 - c5 - e5 - d5 - - - - - - -',
    bass: 'd2 d3 d2 d3 d2 d3 d2 d3 a#2 a#3 a#2 a#3 c3 c3 a2 a2 d2 d3 d2 d3 g2 g3 g2 g3 a#2 a#3 c3 c3 d2 d3 d2 d3',
  },
  garden: {
    bpm: 132, wave: 'triangle',
    lead: 'f4 - a4 - c5 - f5 - e5 - c5 - a4 - - - a#4 - d5 - f5 - d5 - c5 - a4 - g4 - - - f4 - a4 - c5 - f5 - g5 - e5 - c5 - - - a#4 - a4 - g4 - e4 - f4 - - - - - - -',
    bass: 'f2 c3 f2 c3 c3 g3 a2 e3 a#2 f3 a#2 f3 c3 g3 c3 g2 f2 c3 f2 c3 e3 g3 c3 g2 a#2 f3 c3 g2 f2 c3 f2 -',
  },
};

export class Audio {
  constructor() {
    this.on = true;
    try { this.on = localStorage.getItem('super-tiago-sound') !== 'off'; } catch { /* private mode */ }
    this.tune = null;
  }

  // Browsers only allow this from a click or key press.
  wake() {
    if (!this.on) return;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.mixer();
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      setInterval(() => this.schedule(), 60);
    }
    this.ctx.resume();
  }

  // Everything goes through a limiter, so busy moments get dense, not harsh.
  mixer() {
    const limit = this.ctx.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.ratio.value = 14;
    limit.attack.value = 0.002;
    limit.release.value = 0.12;
    const trim = this.ctx.createGain();
    trim.gain.value = 0.8;
    limit.connect(trim).connect(this.ctx.destination);
    this.master = this.ctx.createGain();
    this.master.gain.value = 1.3;
    this.master.connect(limit);
    this.band = this.ctx.createGain();
    this.band.gain.value = 0.36;
    this.band.connect(this.master);
  }

  toggle() {
    this.on = !this.on;
    try { localStorage.setItem('super-tiago-sound', this.on ? 'on' : 'off'); } catch { /* private mode */ }
    if (this.on) { this.wake(); this.restart(); } else this.ctx?.suspend();
    return this.on;
  }

  pause(quiet) {
    if (!this.ctx || !this.on) return;
    if (quiet) this.ctx.suspend(); else this.ctx.resume();
  }

  tone(f, at, len, { wave = 'square', gain = 0.2, to, out = this.master } = {}) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(gain, at + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + len + 0.02);
  }

  hiss(at, len, { gain = 0.2, cut = 2000, type = 'lowpass', out = this.master } = {}) {
    const s = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    s.buffer = this.noise;
    f.type = type;
    f.frequency.value = cut;
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    s.connect(f).connect(g).connect(out);
    s.start(at);
    s.stop(at + len);
  }

  play(name, step = 1) {
    if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const run = (notes, gap, opts) => notes.split(' ').forEach((n, i) => this.tone(freq(n), t + i * gap, gap * 1.9, opts));
    switch (name) {
      case 'jump': this.tone(260, t, 0.2, { to: 640, gain: 0.26 }); break;
      case 'double': this.tone(420, t, 0.2, { to: 980, gain: 0.26 }); break;
      case 'coin': run('e6 a6', 0.06, { wave: 'triangle', gain: 0.26 }); break;
      case 'skill': run('d5 f#5 a5 d6', 0.055, { wave: 'triangle', gain: 0.28 }); break;
      case 'item': run('c5 g5 c6', 0.06, { gain: 0.15 }); break;
      case 'power': run('g4 b4 d5 g5 b5 d6', 0.065, { gain: 0.13 }); break;
      case 'star': run('c5 e5 g5 c6 e6 g6 c7', 0.055, { gain: 0.13 }); break;
      case 'switch': run('a5 e5', 0.05, { wave: 'square', gain: 0.17 }); break;
      case 'beep': this.tone(1240, t, 0.07, { gain: 0.14 }); break;
      case 'bonk': this.tone(150, t, 0.12, { to: 70, wave: 'triangle', gain: 0.4 }); break;
      case 'stomp':
        this.tone(320, t, 0.14, { to: 80, gain: 0.18 });
        if (step > 1) this.tone(520 * 2 ** ((step * 2) / 12), t + 0.04, 0.14, { wave: 'triangle', gain: 0.24 });
        this.hiss(t, 0.08, { gain: 0.16 }); break;
      case 'kick': this.tone(700, t, 0.12, { to: 180, gain: 0.24 }); break;
      case 'break': this.hiss(t, 0.28, { gain: 0.34, cut: 1500 }); this.tone(130, t, 0.18, { to: 50, wave: 'triangle', gain: 0.35 }); break;
      case 'ring': for (let i = 0; i < 6; i++) this.tone(i % 2 ? 1180 : 940, t + i * 0.045, 0.06, { wave: 'triangle', gain: 0.2 }); break;
      case 'slam': this.hiss(t, 0.35, { gain: 0.5, cut: 320 }); this.tone(85, t, 0.35, { to: 36, wave: 'sine', gain: 0.6 }); break;
      case 'hurt': run('a4 f4 c#4', 0.07, { gain: 0.15 }); break;
      case 'die': run('b4 a#4 f4 d4 g3', 0.12, { gain: 0.14 }); break;
      case 'pipe': for (let i = 0; i < 3; i++) this.tone(300 - i * 45, t + i * 0.14, 0.13, { to: 120, gain: 0.15 }); break;
      case 'flag': run('c5 d5 e5 g5 a5 c6 e6 g6', 0.09, { gain: 0.13 }); break;
      case 'finish': run('c5 c5 g5 e5 a5 g5 b5 c6', 0.15, { gain: 0.14 }); break;
      case 'medal': run('g5 b5 d6 g6 b6', 0.07, { wave: 'triangle', gain: 0.3 }); break;
      case 'checkpoint': run('d5 a5 d6', 0.08, { wave: 'triangle', gain: 0.26 }); break;
      case 'windup': this.tone(300, t, 0.18, { to: 760, wave: 'triangle', gain: 0.4 }); break;
      case 'roar': this.tone(150, t, 0.5, { to: 48, wave: 'sawtooth', gain: 0.32 }); this.hiss(t, 0.4, { gain: 0.2, cut: 500 }); break;
      case 'win': run('g4 c5 e5 g5 e5 g5 c6', 0.1, { gain: 0.15 }); this.hiss(t, 0.5, { gain: 0.3, cut: 900 }); break;
      case 'pop': this.hiss(t, 0.25, { gain: 0.45, cut: 900 }); break;
      default:
    }
  }

  music(name) {
    if (this.tune?.name === name) return;
    const t = TUNES[name];
    this.tune = t && { name, ...t, leadNotes: t.lead.split(' '), bassNotes: t.bass.split(' ') };
    this.restart();
  }

  restart() {
    this.beat = 0;
    this.next = (this.ctx?.currentTime || 0) + 0.12;
  }

  schedule() {
    const { ctx, tune } = this;
    if (!this.on || !tune || ctx.state !== 'running') return;
    if (this.next < ctx.currentTime - 0.5) this.next = ctx.currentTime + 0.05;
    const step = 30 / tune.bpm;
    while (this.next < ctx.currentTime + 0.2) {
      const i = this.beat % 64;
      // Four passes before it repeats: plain, with an arpeggio, a quiet one an
      // octave down, and everything at once.
      const pass = Math.floor(this.beat / 64) % 4;
      const at = this.next;
      const out = this.band;
      const sing = (n, opts) => this.tone(freq(n) * (opts.up || 1), at, step * 1.7, { out, ...opts });
      const soft = tune.wave === 'triangle' ? 0.5 : 0.2;
      const lead = tune.leadNotes[i];
      if (lead !== '-') {
        if (pass === 2) sing(lead, { wave: 'triangle', gain: 0.52, up: lead.at(-1) > 4 ? 0.5 : 1 });
        else sing(lead, { wave: tune.wave, gain: soft });
      }
      const echo = tune.leadNotes[(i + 61) % 64];
      if (pass === 3 && lead === '-' && echo !== '-') sing(echo, { wave: tune.wave, gain: soft * 0.35 });
      const bass = tune.bassNotes[i >> 1];
      if (bass !== '-') {
        if (i % 2 === 0) sing(bass, { wave: 'triangle', gain: 0.62 });
        if (pass > 0) sing(bass, { wave: 'triangle', gain: 0.17, up: i % 2 ? 8 : 4 });
      }
      if (i % 2) this.hiss(at, 0.035, { gain: pass === 2 ? 0.05 : 0.1, cut: 7000, type: 'highpass', out });
      if (i % 8 === 4 && pass !== 2) this.hiss(at, 0.1, { gain: 0.2, cut: 2400, type: 'bandpass', out });
      if (pass === 3 && i > 59) this.hiss(at, 0.07, { gain: 0.16, cut: 1800, type: 'bandpass', out });
      this.next += step;
      this.beat++;
    }
  }
}
