// Everything drawn in HTML: HUD, speech, scrolls, map and journal.
import { SIGILS } from './models.js';
import { height, pathDist, HALF } from './terrain.js';

const $ = (id) => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter((k) => k != null)); return e; };
const css = (hex) => `#${hex.toString(16).padStart(6, '0')}`;
const TABS = ['map', 'journal', 'settings'];
const HEART = 'M15 26C4 18 1 13 1 8a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 5-3 10-14 18z';

export class UI {
  constructor(audio) {
    this.audio = audio; this.lines = null;
    const next = () => this.advance(); $('say').addEventListener('click', next);
    $('scroll-close').addEventListener('click', () => $('scroll').close());
    $('menu-close').addEventListener('click', () => $('menu').close());
    // Closing a page hands the keys back to the game. Left on a button, Space would reopen it.
    this.key = 'E'; for (const d of ['scroll', 'menu']) $(d).addEventListener('close', () => { if (!this.modal) $('view').focus({ preventScroll: true }); });
    addEventListener('resize', () => { if ($('menu').open) this.#label(); });
    for (const t of TABS) $(`tab-${t}`).addEventListener('click', () => this.tab(t));
    $('menu').addEventListener('keydown', (e) => { if (e.target.role === 'tab' && /Arrow(Left|Right)/.test(e.key)) { const t = TABS[(TABS.indexOf(e.target.id.slice(4)) + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length]; this.tab(t); $(`tab-${t}`).focus(); } });
  }

  get modal() { return $('scroll').open || $('menu').open; }

  /* HUD */
  hearts(half, max) {
    $('hearts').innerHTML = Array.from({ length: max / 2 }, (_, i) => { const f = Math.min(2, Math.max(0, half - i * 2)); return `<svg viewBox="0 0 30 28" class="${half <= 2 && f ? 'low' : ''}"><defs><clipPath id="hc${i}"><path d="${HEART}"/></clipPath></defs><path d="${HEART}" fill="#1d3440" fill-opacity=".7"/><rect width="${f * 15}" height="28" fill="#ef4b5a" clip-path="url(#hc${i})"/><path d="${HEART}" fill="none" stroke="#fff" stroke-width="2"/></svg>`; }).join('');
    $('hearts').setAttribute('aria-label', `Health: ${half / 2} of ${max / 2} hearts`);
  }
  gems(n, total) { $('gems').textContent = `${n}/${total}`; }
  sigils(have) {
    const pt = (a, r) => `${(Math.cos(a) * r).toFixed(1)} ${(-Math.sin(a) * r).toFixed(1)}`;
    $('ring').innerHTML = SIGILS.map((s, i) => { const m = Math.PI / 2 + i * Math.PI * 2 / 3, h = Math.PI / 3 - 0.1; return `<path d="M${pt(m - h, 41)} A41 41 0 0 0 ${pt(m + h, 41)}" fill="none" stroke="${have[i] ? '#f2bd45' : '#fff'}" stroke-opacity="${have[i] ? 1 : 0.55}" stroke-width="${have[i] ? 12 : 5}"/><circle cx="${(Math.cos(m) * 17).toFixed(1)}" cy="${(-Math.sin(m) * 17).toFixed(1)}" r="${have[i] ? 11 : 6}" fill="${have[i] ? css(s.color) : 'none'}" stroke="#fff" stroke-opacity="${have[i] ? 1 : 0.55}" stroke-width="3"/>`; }).join('');
    $('ring').setAttribute('aria-label', `Sigils found: ${have.filter(Boolean).length} of 3`);
  }
  objective(t) { $('objective').textContent = t; }
  prompt(label) {
    if (label + this.key === this.lastPrompt) return; this.lastPrompt = label + this.key;
    $('prompt').hidden = $('t-act').hidden = !label; if (label) { $('prompt').replaceChildren(el('kbd', { textContent: this.key }), label); $('t-act').textContent = label.split(' ')[0]; }
  }
  bar(id, k) { const b = $(id); b.hidden = k == null; if (k != null) b.querySelector('i').style.transform = `scaleX(${Math.max(0, k)})`; }
  toast(text, color) { const t = el('div', { className: 'toast' }); if (color != null) { const i = el('i'); i.style.background = css(color); t.append(i); } t.append(text); $('toasts').append(t); setTimeout(() => t.remove(), 3300); while ($('toasts').children.length > 3) $('toasts').firstChild.remove(); }

  card(name, sub) { if (!name) return $('card').replaceChildren(); const c = el('div', { className: 'card' }, el('b', { textContent: name }), ...(sub ? [el('span', { textContent: sub.replace(/ — /g, '\u00a0—\u00a0') })] : [])); $('card').replaceChildren(c); setTimeout(() => c.remove(), 3900); }

  /* Speech */
  say(name, lines) {
    return new Promise((done) => { this.lines = [...lines]; this.done = done; $('say-name').textContent = name || ''; $('say-name').hidden = !name; $('say').hidden = false; this.#line(); });
  }
  #line() { this.text = this.lines.shift(); this.shown = 0; $('say-live').textContent = ($('say-name').hidden ? '' : `${$('say-name').textContent}: `) + this.text; $('say').classList.add('typing'); this.#type(0); }
  #type(n) {
    this.shown = Math.min(this.text.length, n); const rest = el('span', { className: 'rest', textContent: this.text.slice(this.shown) });
    $('say-text').replaceChildren(this.text.slice(0, this.shown), rest); if (this.shown >= this.text.length) $('say').classList.remove('typing');
  }
  advance() {
    if (!this.text) return;
    if (this.shown < this.text.length) return this.#type(this.text.length);
    this.audio.sfx('ok');
    if (this.lines.length) return this.#line();
    this.text = null; $('say').hidden = true; const d = this.done; this.done = null; d();
  }
  update(dt) { if (this.text && this.shown < this.text.length) { this.acc = (this.acc || 0) + dt * 55; if (this.acc >= 1) { const n = this.acc | 0; this.acc -= n; this.#type(this.shown + n); if (this.shown % 3 === 0) this.audio.sfx('blip'); } } }
  get talking() { return !!this.text; }

  /* Scrolls */
  scroll(kids, close = 'Continue') {
    $('scroll-body').replaceChildren(...kids); $('scroll-close').textContent = close; $('scroll').showModal(); $('scroll-body').scrollTop = 0; $('scroll-close').focus({ preventScroll: true });
    return new Promise((r) => $('scroll').addEventListener('close', () => r(), { once: true }));
  }

  /* Map and journal */
  open(tab, model) {
    this.model = model; this.#journal(); this.#map(); $('menu').showModal(); this.tab(tab);
    return new Promise((r) => $('menu').addEventListener('close', () => r(), { once: true }));
  }
  tab(t) { for (const k of TABS) { $(`tab-${k}`).setAttribute('aria-selected', k === t); $(`tab-${k}`).tabIndex = k === t ? 0 : -1; $(`page-${k}`).hidden = k !== t; } const you = t === 'map' && document.querySelector('.mark-you'), pg = $('page-map'); if (you) { this.#label(); pg.scrollTop = you.offsetTop - pg.clientHeight / 2 + 40; } }

  #map() {
    if (!this.drawn) {
      this.drawn = true; const c = $('map'), k2 = c.width / 560, base = el('canvas', { width: 560, height: 560 }), n = 560, g = base.getContext('2d'), img = g.createImageData(n, n);
      const at = (i) => (i / n * 2 - 1) * HALF * 0.86;
      const hs = new Float32Array((n + 1) * (n + 1)); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) hs[j * (n + 1) + i] = height(at(i), at(j));
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const h = hs[j * (n + 1) + i], hr = hs[j * (n + 1) + i + 1], hd = hs[(j + 1) * (n + 1) + i], k = (j * n + i) * 4; let c1;
        if (h < 0.1) c1 = h > -1.4 ? [164, 205, 198] : (((i + Math.sin(j * 0.12) * 5) | 0) % 42 < 13 && j % 17 === 0 ? [126, 176, 176] : [143, 191, 188]);
        else { c1 = h < 1.1 ? [240, 224, 178] : h < 4.6 ? [193, 208, 138] : h < 9 ? [173, 192, 122] : h < 20 ? [189, 174, 143] : [246, 242, 232]; if (h > 1.1 && pathDist(at(i), at(j)) < 1) c1 = [226, 197, 140]; const s = 1 + Math.max(-0.22, Math.min(0.16, (hr - h) * 0.35 + (hd - h) * 0.35)); c1 = c1.map((v) => v * s); }
        if ((h > 0.1) !== (hr > 0.1) || (h > 0.1) !== (hd > 0.1)) c1 = [58, 74, 82]; else if (h > 3 && (Math.floor(h / 4) !== Math.floor(hr / 4) || Math.floor(h / 4) !== Math.floor(hd / 4))) c1 = c1.map((v) => v * 0.82);
        img.data[k] = c1[0]; img.data[k + 1] = c1[1]; img.data[k + 2] = c1[2]; img.data[k + 3] = 255;
      }
      g.putImageData(img, 0, 0); this.#sketch(c.getContext('2d'), base, k2);
    }
    const pc = (v) => `${(v / (HALF * 0.86) + 1) * 50}%`, m = this.model;
    $('marks').replaceChildren(...m.places.map((p) => { const b = el('button', { type: 'button', className: `mark ${p.done ? 'done' : ''} ${p.goal ? 'goal' : ''}`, onclick: () => { $('menu').close(); m.travel(p); } }, el('i'), el('span', { textContent: p.name })); b.style.left = pc(p.x); b.style.top = pc(p.z); if (p.done || p.goal) b.setAttribute('aria-label', `${p.name}, ${p.done ? 'complete' : 'your next goal'}`); return b; }));
    const you = el('div', { className: 'mark-you', title: 'You' }); you.style.left = `calc(${pc(m.hero.x)} - 9px)`; you.style.top = `calc(${pc(m.hero.z)} - 9px)`; you.style.transform = `rotate(${Math.PI - m.hero.yaw}rad)`; $('marks').append(you);
  }

  // Woods and roofs, inked over the painted land.
  #sketch(g, base, k) {
    g.imageSmoothingQuality = 'high'; g.drawImage(base, 0, 0, base.width * k, base.height * k); g.scale(k, k);
    const px = (v) => (v / (HALF * 0.86) + 1) * 280, all = Object.entries(this.model.trees).flatMap(([kind, l]) => l.map(([x, , z, , s]) => ({ kind, x: px(x), y: px(z), s }))).sort((a, b) => a.y - b.y);
    const ink = { oak: ['#8fae62', '#a9c579'], pine: ['#6f9b78', '#88b08c'], blossom: ['#dba0ac', '#efc3c9'], palm: ['#9db765', '#b7cc80'] };
    const roof = (x, z, w, d, r, c) => { g.save(); g.translate(px(x), px(z)); g.rotate(-r); g.fillStyle = 'rgba(60, 60, 40, 0.22)'; g.fillRect(-w / 2 + 1, -d / 2 + 2, w, d); g.fillStyle = c; g.fillRect(-w / 2, -d / 2, w, d); g.fillStyle = 'rgba(255, 255, 255, 0.28)'; g.fillRect(-w / 2, -d / 2, w, d / 2); g.restore(); };
    for (const h of this.model.roofs) roof(...h);
    for (const { kind, x, y, s } of all) {
      const r = 3.5 * s, [lo, hi] = ink[kind]; g.fillStyle = 'rgba(60, 70, 40, 0.2)'; g.beginPath(); g.ellipse(x + 1.2, y + r * 0.75, r, r * 0.5, 0, 0, 6.29); g.fill();
      if (kind === 'pine') { for (const [c, w] of [[lo, 1], [hi, 0.45]]) { g.fillStyle = c; g.beginPath(); g.moveTo(x, y - r * 1.5); g.lineTo(x + r * (c === lo ? 0.95 : 0), y + r * 0.8); g.lineTo(x - r * 0.95 * Math.max(w, 0.95), y + r * 0.8); g.fill(); } }
      else { g.fillStyle = lo; g.beginPath(); g.arc(x, y, r, 0, 6.29); g.fill(); g.fillStyle = hi; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.6, 0, 6.29); g.fill(); }
    }
  }

  // Every name goes below, above or beside its dot, wherever it covers the least.
  #label() {
    const area = $('map').getBoundingClientRect(), marks = [...document.querySelectorAll('.mark')]; if (!area.width) return;
    const dots = [...marks.map((b) => b.firstElementChild), document.querySelector('.mark-you')].map((e) => e.getBoundingClientRect());
    const over = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left) + 3) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + 1);
    const spots = marks.map((b) => ['', 'up', 'right', 'left'].map((c) => { b.dataset.at = c; return b.lastElementChild.getBoundingClientRect(); })), pick = marks.map(() => 0);
    for (let pass = 0; pass < 5; pass++) spots.forEach((s, i) => {
      const cost = s.map((a, k) => k * 2 + (a.width * a.height - over(a, area)) * 2 + dots.reduce((n, d, j) => n + (j === i ? 0 : over(a, d) * 2), 0) + spots.reduce((n, o, j) => n + (j === i ? 0 : over(a, o[pick[j]])), 0));
      pick[i] = cost.indexOf(Math.min(...cost));
    });
    marks.forEach((b, i) => { b.dataset.at = ['', 'up', 'right', 'left'][pick[i]]; });
  }

  #journal() {
    const m = this.model, kids = [];
    for (const s of m.sections) {
      kids.push(el('h3', { textContent: s.title }));
      for (const e of s.entries) kids.push(el('div', { className: 'entry' }, el('span', { textContent: e.title }, el('small', { textContent: e.found ? e.sub : 'Not found yet' })), el('button', { type: 'button', className: 'btn', textContent: e.found ? 'Read' : 'Take me there', ariaLabel: e.found ? `Read about ${e.title}` : `Take me there: ${e.title}`, onclick: () => { if (e.found) this.scroll(e.body(), 'Back to journal'); else { $('menu').close(); m.travel(e.place); } } })));
    }
    kids.push(el('h3', { textContent: `Stack gems, ${m.gems.filter((g) => g.found).length} of ${m.gems.length}` }), el('ul', { className: 'tags' }, ...m.gems.map((g) => el('li', { className: g.found ? 'has' : '', textContent: g.name }))));
    $('page-journal').replaceChildren(...kids);
  }
}
