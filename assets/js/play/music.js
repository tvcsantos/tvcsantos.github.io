// Original background music, synthesised note by note: no audio files to download.
// Tunes are written as bars of eighth notes: a pitch, '-' to hold it, '.' to rest.

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = n => SEMI[n[0]] + (n[1] === '#' ? 1 : 0) + 12 * (+n.at(-1) + 1);
const hz = m => 440 * 2 ** ((m - 69) / 12);

// [bass note, chord tones] as semitones above C
const CHORDS = {
  C: [0, [0, 4, 7]], CM: [0, [0, 4, 7, 11]], Dm: [2, [2, 5, 9, 12]], E: [4, [4, 8, 11, 14]], Em: [4, [4, 7, 11, 14]],
  F: [5, [5, 9, 12]], FM: [5, [5, 9, 12, 16]], G: [7, [7, 11, 14]], Am: [9, [9, 12, 16]], Am7: [9, [7, 9, 12, 16]],
};

function read(bars) {
  const steps = [];
  for (const token of bars.flatMap(b => b.trim().split(/\s+/))) {
    if (token === '-') {
      steps.push(null);
      for (let i = steps.length - 2; i >= 0; i--) if (steps[i]) { steps[i].len++; break; }
    } else steps.push(token === '.' ? null : { note: midi(token), len: 1 });
  }
  return steps;
}

const TUNES = {
  // A sunny walk
  day: {
    bpm: 100, swing: 0.14,
    chords: 'C Am7 FM G C Am7 Dm G FM G Em Am7 Dm G C G'.split(' '),
    lead: read([
      'E5 - - D5 C5 - G4 -', 'A4 - C5 - E5 - D5 C5', 'C5 - A4 C5 F5 - E5 C5', 'D5 - - - B4 C5 D5 -',
      'E5 - - D5 C5 - G5 -', 'A5 - G5 E5 C5 - D5 E5', 'F5 - E5 D5 A4 - C5 -', 'B4 - D5 - G4 - - .',
      'A5 - - G5 F5 - C5 -', 'B4 C5 D5 - G5 - F5 D5', 'G5 - - F5 E5 - B4 -', 'C5 - E5 - A5 - - .',
      'F5 - A5 - G5 F5 E5 D5', 'D5 - G5 - F5 - D5 B4', 'C5 - - E5 G5 - - -', '. . . . G4 A4 B4 D5',
    ]),
    // Marimba, then flute, then a breather without the tune
    passes: 3,
    step(v, i, t, s) {
      const { at, bar, pass, chord, eighth } = s, [root, tones] = chord;
      if (at === 0) v.pad(tones.map(n => 60 + n - (n > 9 ? 12 : 0)), t, eighth * 8, pass === 2 ? 0.02 : 0.014);
      if (at === 0 || at === 3 || at === 4) v.bass(36 + root + (at === 4 ? 7 : 0), t, eighth * (at === 3 ? 0.9 : 2.4), at === 3 ? 0.034 : 0.05);
      const arp = [0, 2, 1, 2, 0, 2, 1, 2][at];
      if (pass !== 0 || at % 2) v.pluck(72 + tones[arp % tones.length] - (tones[arp % tones.length] > 9 ? 12 : 0), t, pass === 2 ? 0.06 : 0.028, 0.35);
      if (s.note) {
        if (pass === 0) v.pluck(s.note.note, t, 0.15, 0.7);
        if (pass === 1) v.flute(s.note.note, t, eighth * s.note.len * 0.94, 0.085);
      }
      if (pass === 2 && bar % 4 === 3 && at >= 4) v.bell(84 + tones[(at + 1) % 3] - 12, t, 0.03);
      v.shaker(t, at % 2 ? 0.045 : 0.02);
      if (at === 0 || (at === 5 && bar % 2)) v.kick(t, 0.085);
      if (at === 2 || at === 6) v.brush(t, 0.045);
    },
  },

  // Lamps on, fireflies out
  dusk: {
    bpm: 74, swing: 0,
    chords: 'FM Em Dm CM FM Em G CM'.split(' '),
    lead: read([
      'A4 - C5 - E5 - - -', 'G5 - - E5 B4 - - -', 'F5 - E5 - D5 - A4 -', 'C5 - - - E5 - G4 -',
      'A4 - C5 - F5 - E5 C5', 'B4 - - D5 G5 - - -', 'F5 - D5 - B4 - D5 -', 'C5 - - - - - . .',
    ]),
    passes: 3,
    step(v, i, t, s) {
      const { at, pass, chord, eighth } = s, [root, tones] = chord;
      if (at === 0) { v.pad(tones.map(n => 48 + n), t, eighth * 8, 0.026); v.bass(36 + root, t, eighth * 6, 0.045); }
      if (at % 2 && (pass || at > 2)) v.pluck(60 + tones[(at >> 1) % tones.length], t, 0.036, 0.6);
      if (s.note && pass !== 2) v.bell(s.note.note + (pass ? 0 : 12), t, pass ? 0.09 : 0.075);
      if (pass === 2 && at === 4) v.bell(72 + tones[1], t, 0.035);
    },
  },

  // A wild technology appeared
  battle: {
    bpm: 148, swing: 0,
    chords: 'Am Am F G Am Am F E Dm Am Dm E F G Am E'.split(' '),
    lead: read([
      'A4 . A4 C5 E5 - D5 C5', 'B4 - C5 - A4 - - .', 'F4 . A4 C5 F5 - E5 C5', 'D5 - B4 - G4 - B4 D5',
      'A4 . A4 C5 E5 - G5 E5', 'A5 - G5 E5 C5 - D5 E5', 'F5 - E5 D5 C5 - A4 -', 'B4 - - - G#4 - B4 -',
      'D5 - F5 - A5 - F5 D5', 'C5 - E5 - A5 - - E5', 'F5 - D5 - F5 G5 A5 F5', 'E5 - - - G#5 - - -',
      'A5 - F5 - C5 - F5 A5', 'B5 - G5 - D5 - G5 B5', 'C6 - B5 A5 E5 - C5 -', 'B4 - C5 - D5 - E5 -',
    ]),
    passes: 2,
    step(v, i, t, s) {
      const { at, bar, pass, chord, eighth } = s, [root, tones] = chord;
      const low = 33 + ((root + 3) % 12); // A1 upwards
      v.bass(low + (at % 2 ? 12 : 0), t, eighth * 0.85, 0.055);
      if (at === 0 || at === 3 || at === 6) for (const n of tones.slice(0, 3)) v.pluck(60 + n, t, 0.034, 0.22);
      if (s.note) v.reed(s.note.note, t, eighth * s.note.len * 0.9, 0.05);
      if (pass) v.pluck(72 + tones[i % 3], t, 0.026, 0.18);
      if (at === 0 || at === 4 || (at === 7 && bar % 2)) v.kick(t, 0.13);
      if (at === 2 || at === 6) v.snare(t, 0.075);
      if (bar % 8 === 7 && at > 4) v.snare(t, 0.03 + at * 0.007);
      v.shaker(t, at % 2 ? 0.014 : 0.026);
    },
  },
};

// The instruments. `out` is the dry signal, `echo` the send for a soft repeat.
function band(ctx, out, echo) {
  const hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate), d = hiss.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  const osc = (type, f, t, end, to) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(to);
    o.start(t);
    o.stop(end);
    return o;
  };
  const level = (to, wet) => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(to);
    if (wet) { const s = ctx.createGain(); s.gain.value = wet; g.connect(s).connect(echo); }
    return g;
  };
  const strike = (g, t, vol, len) => {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0002, t + len);
  };
  const hold = (g, t, vol, len, attack, release) => {
    const up = Math.min(attack, len * 0.5);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + up);
    g.gain.setValueAtTime(vol, Math.max(t + up, t + len - release * 0.3));
    g.gain.linearRampToValueAtTime(0, t + len + release);
  };
  const filter = (type, f, to, q = 0.7) => {
    const b = ctx.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    b.connect(to);
    return b;
  };
  const noise = (type, f, q, t, vol, len) => {
    const g = level(out), s = ctx.createBufferSource();
    strike(g, t, vol, len);
    s.buffer = hiss;
    s.connect(filter(type, f, g, q));
    s.start(t, Math.random() * 0.3);
    s.stop(t + len);
  };

  return {
    // Marimba: a round note with a woody knock on top
    pluck(m, t, vol, len) {
      const g = level(out, 0.28), k = level(out), end = t + len + 0.02;
      strike(g, t, vol, len);
      strike(k, t, vol * 0.3, 0.07);
      osc('triangle', hz(m), t, end, g);
      osc('sine', hz(m) * 3.93, t, t + 0.09, k);
    },
    bell(m, t, vol) {
      const g = level(out, 0.5), k = level(out, 0.3);
      strike(g, t, vol, 1.8);
      strike(k, t, vol * 0.22, 0.7);
      osc('sine', hz(m), t, t + 1.82, g);
      osc('sine', hz(m) * 2.99, t, t + 0.72, k);
    },
    flute(m, t, len, vol) {
      const g = level(out, 0.3), end = t + len + 0.12, a = osc('sine', hz(m), t, end, g), soft = ctx.createGain();
      hold(g, t, vol, len, 0.05, 0.08);
      soft.gain.value = 0.35;
      soft.connect(g);
      const b = osc('triangle', hz(m), t, end, soft);
      if (len > 0.5) { // longer notes bloom into a little vibrato
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(0, t + 0.2);
        depth.gain.linearRampToValueAtTime(hz(m) * 0.007, t + 0.5);
        osc('sine', 5.2, t, end, depth);
        depth.connect(a.frequency);
        depth.connect(b.frequency);
      }
    },
    reed(m, t, len, vol) {
      const g = level(out, 0.22);
      hold(g, t, vol, len, 0.01, 0.05);
      const f = filter('lowpass', Math.min(4200, hz(m) * 4.5), g);
      osc('square', hz(m), t, t + len + 0.07, f);
      osc('square', hz(m) * 1.004, t, t + len + 0.07, f);
    },
    pad(notes, t, len, vol) {
      const g = level(out);
      hold(g, t, vol, len, 0.35, 0.4);
      const f = filter('lowpass', 1100, g);
      for (const m of notes) for (const drift of [0.997, 1.003]) osc('sawtooth', hz(m) * drift, t, t + len + 0.42, f);
    },
    bass(m, t, len, vol) {
      const g = level(out);
      hold(g, t, vol, len, 0.012, 0.06);
      const f = filter('lowpass', 700, g);
      osc('triangle', hz(m), t, t + len + 0.08, f);
      osc('square', hz(m), t, t + len + 0.08, filter('lowpass', 220, f));
    },
    kick(t, vol) {
      const g = level(out);
      strike(g, t, vol, 0.2);
      osc('sine', 120, t, t + 0.22, g).frequency.exponentialRampToValueAtTime(46, t + 0.1);
    },
    snare(t, vol) { noise('bandpass', 1900, 0.6, t, vol, 0.13); },
    brush(t, vol) { noise('bandpass', 3200, 0.7, t, vol, 0.11); },
    shaker(t, vol) { noise('highpass', 7000, 0.7, t, vol, 0.045); },
  };
}

export const TRACKS = Object.keys(TUNES);

// One tune on its own fader. `run(until)` queues every note due before that time.
export function track(ctx, name, dest) {
  const tune = TUNES[name], eighth = 30 / tune.bpm, all = tune.lead.length, fader = ctx.createGain();
  const echo = ctx.createDelay(1), back = ctx.createGain(), tone = ctx.createBiquadFilter();
  echo.delayTime.value = eighth * 3;
  back.gain.value = 0.3;
  tone.type = 'lowpass';
  tone.frequency.value = 2400;
  echo.connect(tone).connect(back).connect(echo);
  tone.connect(fader);
  fader.connect(dest);
  const voices = band(ctx, fader, echo);
  let i = 0, next = 0;
  return {
    fader, length: eighth * all * tune.passes,
    start(t, fresh) {
      if (fresh) i = 0;
      i -= i % 8; // come back in on a bar line
      next = t;
    },
    run(until) {
      while (next < until) {
        const at = i % 8, bar = Math.floor(i / 8) % tune.chords.length;
        tune.step(voices, i, next + (at % 2 ? eighth * tune.swing : 0), {
          at, bar, eighth, pass: Math.floor(i / all) % tune.passes, chord: CHORDS[tune.chords[bar]], note: tune.lead[i % all],
        });
        next += eighth;
        i++;
      }
    },
  };
}

// Plays whichever tune the scene calls for, fading from one to the next.
export function createMusic(ctx, volume = 0.62) {
  const master = ctx.createGain(), tracks = {};
  master.gain.value = volume;
  master.connect(ctx.destination);
  let current = null;
  const fade = (param, to, seconds) => {
    const t = ctx.currentTime;
    param.cancelScheduledValues(t);
    param.setTargetAtTime(to, t, seconds / 3);
  };
  return {
    scene(name) {
      if (name === current) return;
      const quick = name === 'battle';
      if (current) fade(tracks[current].fader.gain, 0, quick ? 0.25 : 1.2);
      if (!tracks[name]) { tracks[name] = track(ctx, name, master); tracks[name].fader.gain.value = 0; }
      // A battle opens from the top; the walking tunes carry on where they left off
      tracks[name].start(ctx.currentTime + (quick ? 0.75 : 0.5), quick);
      fade(tracks[name].fader.gain, 1, quick ? 0.1 : 1.6);
      current = name;
    },
    tick() { if (current) tracks[current].run(ctx.currentTime + 0.5); },
    // Step back for a fanfare
    duck(seconds) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(volume * 0.25, t, 0.05);
      master.gain.setTargetAtTime(volume, t + seconds, 0.4);
    },
  };
}
