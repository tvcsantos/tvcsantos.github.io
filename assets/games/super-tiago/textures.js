// Every texture is drawn on a canvas at start-up, so there are no image files.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from './lib/three.min.js';

export const FONT = '"Lilita One", "Arial Black", sans-serif';

function canvas(w, h, draw) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d'), w, h);
  return el;
}

function texture(w, h, draw, repeat = false) {
  const t = new CanvasTexture(canvas(w, h, draw));
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

const cache = new Map();
const once = (id, make) => {
  if (!cache.has(id)) cache.set(id, make());
  return cache.get(id);
};

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

/* ---------- Blocks ---------- */

export const block = (glyph, face, edge, ink = '#fff', shade = '#8a3f06') => once(`block:${glyph}:${face}`, () =>
  texture(256, 256, (c, w) => {
    c.fillStyle = edge;
    c.fillRect(0, 0, w, w);
    c.fillStyle = face;
    roundRect(c, 18, 18, w - 36, w - 36, 30);
    c.fill();
    const light = c.createLinearGradient(0, 18, 0, w - 18);
    light.addColorStop(0, 'rgba(255,255,255,.34)');
    light.addColorStop(0.4, 'rgba(255,255,255,0)');
    light.addColorStop(1, 'rgba(120,50,0,.2)');
    c.fillStyle = light;
    c.fill();
    c.fillStyle = edge;
    for (const [x, y] of [[46, 46], [w - 46, 46], [46, w - 46], [w - 46, w - 46]]) {
      c.beginPath();
      c.arc(x, y, 10, 0, 7);
      c.fill();
    }
    let size = 170;
    c.font = `${size}px ${FONT}`;
    size = Math.min(size, (size * 165) / c.measureText(glyph).width);
    c.font = `${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = glyph.length > 1 ? 13 : 20;
    c.strokeStyle = c.fillStyle = shade;
    c.strokeText(glyph, w / 2, w / 2 + 11);
    c.fillText(glyph, w / 2, w / 2 + 11);
    c.fillStyle = ink;
    c.fillText(glyph, w / 2, w / 2 + 5);
  }));

export const brick = (face, mortar) => once(`brick:${face}`, () => texture(256, 256, (c, w) => {
  c.fillStyle = mortar;
  c.fillRect(0, 0, w, w);
  const h = w / 4;
  for (let r = 0; r < 4; r++) {
    for (let i = -1; i < 3; i++) {
      const x = i * (w / 2) + (r % 2 ? w / 4 : 0);
      c.fillStyle = face;
      roundRect(c, x + 5, r * h + 5, w / 2 - 10, h - 10, 9);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.2)';
      roundRect(c, x + 9, r * h + 9, w / 2 - 18, 9, 5);
      c.fill();
    }
  }
}));

/* ---------- Ground bodies. One repeat covers 4 x 4 tiles. ---------- */

export const body = (style, a, b, line) => once(`body:${style}:${a}`, () => texture(512, 512, (c, w) => {
  const u = w / 4;
  c.fillStyle = a;
  c.fillRect(0, 0, w, w);
  if (style === 'soil') {
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      if ((x + y) % 2) { c.fillStyle = b; c.fillRect(x * u, y * u, u, u); }
      c.fillStyle = 'rgba(255,255,255,.1)';
      roundRect(c, x * u + 14, y * u + 14, u - 28, u - 28, 26);
      c.fill();
    }
  } else if (style === 'rock') {
    for (let y = 0; y < 4; y++) for (let x = -1; x < 3; x++) {
      const px = x * u * 2 + (y % 2 ? u : 0);
      c.fillStyle = (x + y * 3) % 2 ? b : a;
      roundRect(c, px + 5, y * u + 5, u * 2 - 10, u - 10, 22);
      c.fill();
      c.fillStyle = 'rgba(255,255,255,.07)';
      roundRect(c, px + 16, y * u + 14, u * 2 - 32, 14, 7);
      c.fill();
    }
  } else if (style === 'cloud') {
    for (let y = 0; y < 4; y++) {
      c.fillStyle = y % 2 ? b : a;
      c.beginPath();
      c.moveTo(0, y * u);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, y * u + Math.sin((x / w) * Math.PI * 4 + y) * 14);
      c.lineTo(w, y * u + u + 20);
      c.lineTo(0, y * u + u + 20);
      c.fill();
    }
  } else if (style === 'concrete') {
    c.fillStyle = b;
    for (let x = 0; x < 2; x++) {
      roundRect(c, x * u * 2 + 10, 10, u * 2 - 20, w - 20, 18);
      c.fill();
    }
    c.fillStyle = line;
    for (let x = 0; x < 2; x++) for (const y of [60, w - 60]) for (const dx of [50, u * 2 - 50]) {
      c.beginPath();
      c.arc(x * u * 2 + dx, y, 9, 0, 7);
      c.fill();
    }
  } else if (style === 'azulejo') {
    // Portuguese tiles.
    const q = u;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      c.save();
      c.translate(x * q + q / 2, y * q + q / 2);
      c.fillStyle = a;
      c.fillRect(-q / 2 + 2, -q / 2 + 2, q - 4, q - 4);
      for (let k = 0; k < 4; k++) {
        c.rotate(Math.PI / 2);
        c.fillStyle = b;
        c.beginPath();
        c.moveTo(0, 0);
        c.quadraticCurveTo(q * 0.26, -q * 0.12, q * 0.4, 0);
        c.quadraticCurveTo(q * 0.26, q * 0.12, 0, 0);
        c.fill();
        c.beginPath();
        c.arc(q / 2, q / 2, q * 0.27, Math.PI, Math.PI * 1.5);
        c.lineWidth = q * 0.07;
        c.strokeStyle = b;
        c.stroke();
        c.fillStyle = line;
        c.beginPath();
        c.arc(q * 0.23, q * 0.23, q * 0.05, 0, 7);
        c.fill();
      }
      c.fillStyle = line;
      c.beginPath();
      c.arc(0, 0, q * 0.08, 0, 7);
      c.fill();
      c.restore();
      c.strokeStyle = 'rgba(40,60,110,.22)';
      c.lineWidth = 3;
      c.strokeRect(x * q, y * q, q, q);
    }
  }
}, true));

/* ---------- Text ---------- */

function wrap(c, text, width) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  return [...lines, line];
}

export const board = (title, line, face = '#fff4dc', ink = '#3c2a1e') => texture(768, 400, (c, w, h) => {
  c.fillStyle = face;
  c.fillRect(0, 0, w, h);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = ink;
  const room = line ? h - 130 : h - 60;
  let size = 170;
  let lines;
  do {
    size -= 6;
    c.font = `${size}px ${FONT}`;
    lines = wrap(c, title, w - 90);
  } while (size > 40 && (lines.length * size * 1.05 > room || lines.some((l) => c.measureText(l).width > w - 90)));
  const mid = line ? h / 2 - 34 : h / 2 + 4;
  lines.forEach((l, i) => c.fillText(l, w / 2, mid + (i - (lines.length - 1) / 2) * size * 1.05));
  if (line) {
    c.font = `62px ${FONT}`;
    c.globalAlpha = 0.72;
    c.fillText(line, w / 2, h - 58);
  }
});

// A pill with a name on it. Returns the texture and its aspect ratio.
export function pill(text, fill, ink = '#fff') {
  const probe = canvas(4, 4, () => {}).getContext('2d');
  probe.font = `64px ${FONT}`;
  const w = Math.ceil(probe.measureText(text).width) + 72;
  const map = texture(w, 108, (c) => {
    c.fillStyle = 'rgba(0,0,0,.28)';
    roundRect(c, 4, 12, w - 8, 92, 46);
    c.fill();
    c.fillStyle = fill;
    roundRect(c, 4, 4, w - 8, 92, 46);
    c.fill();
    c.font = `64px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = ink;
    c.fillText(text, w / 2, 54);
  });
  return { map, aspect: w / 108 };
}

export const label = (text, ink = '#fff', back = null, w = 256, h = 256, size = 120) => texture(w, h, (c) => {
  if (back) { c.fillStyle = back; c.fillRect(0, 0, w, h); }
  c.fillStyle = ink;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let s = size;
  c.font = `${s}px ${FONT}`;
  s = Math.min(s, (s * (w - 30)) / c.measureText(text).width);
  c.font = `${s}px ${FONT}`;
  c.fillText(text, w / 2, h / 2 + s * 0.05);
});

// Rewritable text, for displays that change while you play.
export function screen(w, h, back, ink, size) {
  const el = canvas(w, h, () => {});
  const map = new CanvasTexture(el);
  map.colorSpace = SRGBColorSpace;
  const c = el.getContext('2d');
  const set = (text) => {
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    c.font = `${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + size * 0.05);
    map.needsUpdate = true;
  };
  return { map, set };
}

// Separation logic, from the research and lecturing years.
export const blackboard = () => once('blackboard', () => texture(1024, 512, (c, w, h) => {
  c.fillStyle = '#1f4a43';
  c.fillRect(0, 0, w, h);
  c.fillStyle = 'rgba(255,255,255,.05)';
  for (let i = 0; i < 7; i++) c.fillRect(60 + i * 130, 40 + (i % 3) * 120, 220, 60);
  c.fillStyle = '#f2f7ee';
  c.textAlign = 'center';
  c.font = '600 84px Georgia, serif';
  c.fillText('{ P }  C  { Q }', w / 2, 130);
  c.font = 'italic 62px Georgia, serif';
  c.fillText('{ P ∗ R }  C  { Q ∗ R }', w / 2, 330);
  c.fillRect(170, 250, w - 340, 5);
  c.fillStyle = '#ffd97a';
  c.font = 'italic 50px Georgia, serif';
  c.fillText('x ↦ 3  ∗  y ↦ 4   ⇒   x ≠ y', w / 2, 440);
}));

/* ---------- Scenery ---------- */

export const stripes = (a, b) => once(`stripes:${a}:${b}`, () => texture(256, 256, (c, w) => {
  c.fillStyle = a;
  c.fillRect(0, 0, w, w);
  c.fillStyle = b;
  for (let i = 0; i < 4; i++) c.fillRect(i * 64, 0, 32, w);
}, true));

export const windows = (seed, wall, lit) => once(`windows:${seed}:${wall}`, () => texture(128, 256, (c, w, h) => {
  c.fillStyle = wall;
  c.fillRect(0, 0, w, h);
  let r = seed * 9301 + 7;
  for (let y = 10; y < h - 8; y += 20) for (let x = 10; x < w - 8; x += 20) {
    r = (r * 16807) % 2147483647;
    if (r % 7 < 2) {
      c.fillStyle = lit[r % lit.length];
      c.fillRect(x, y, 9, 9);
    }
  }
}));

export const asphalt = () => once('asphalt', () => texture(512, 256, (c, w, h) => {
  c.fillStyle = '#3d4258';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#e9edf7';
  c.fillRect(0, 14, w, 9);
  c.fillRect(0, h - 23, w, 9);
  c.fillStyle = '#ffd25e';
  c.fillRect(60, h / 2 - 5, 200, 10);
}, true));

// Light marks on white, tinted by the colour of the ground.
export const turf = (style) => once(`turf:${style}`, () => texture(512, 512, (c, w) => {
  c.fillStyle = '#f4f4f4';
  c.fillRect(0, 0, w, w);
  let r = 91;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  if (style === 'grass') {
    c.fillStyle = '#ffffff';
    for (let i = 0; i < 2; i++) c.fillRect(i * 256, 0, 128, w);
    for (let i = 0; i < 420; i++) {
      const [x, y] = [rnd() * w, rnd() * w];
      c.strokeStyle = rnd() > 0.5 ? 'rgba(255,255,230,.55)' : 'rgba(40,110,30,.09)';
      c.lineWidth = 3.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (rnd() - 0.5) * 9, y - 9 - rnd() * 10);
      c.stroke();
    }
  } else if (style === 'rock') {
    for (let i = 0; i < 150; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.55)' : 'rgba(20,10,70,.14)';
      c.beginPath();
      c.ellipse(rnd() * w, rnd() * w, 5 + rnd() * 20, 4 + rnd() * 10, rnd() * 3, 0, 7);
      c.fill();
    }
  } else {
    for (let i = 0; i < 40; i++) {
      c.fillStyle = 'rgba(150,170,235,.1)';
      c.beginPath();
      c.ellipse(rnd() * w, rnd() * w, 24 + rnd() * 50, 14 + rnd() * 20, 0, 0, 7);
      c.fill();
    }
  }
}, true));

export const beam = () => once('beam', () => texture(64, 256, (c, w, h) => {
  const across = c.createLinearGradient(0, 0, w, 0);
  across.addColorStop(0, '#000');
  across.addColorStop(0.5, '#fff');
  across.addColorStop(1, '#000');
  c.fillStyle = across;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'multiply';
  const down = c.createLinearGradient(0, 0, 0, h);
  down.addColorStop(0, '#fff');
  down.addColorStop(1, '#000');
  c.fillStyle = down;
  c.fillRect(0, 0, w, h);
}));

export const glow = () => once('glow', () => texture(128, 128, (c, w) => {
  const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.3, 'rgba(255,255,255,.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, w);
}));

export const corrugated = (color) => once(`corrugated:${color}`, () => texture(256, 128, (c, w, h) => {
  c.fillStyle = color;
  c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 16) {
    c.fillStyle = 'rgba(0,0,0,.16)';
    c.fillRect(x, 8, 6, h - 16);
    c.fillStyle = 'rgba(255,255,255,.16)';
    c.fillRect(x + 8, 8, 4, h - 16);
  }
}));
