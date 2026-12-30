// DOM side of the game: dialogue box, menus, battle panels, banners.
import { sound } from './sound.js';

const $ = id => document.getElementById(id);
const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
export const isCalm = () => calm.matches;
export const wait = ms => new Promise(done => setTimeout(done, ms));

export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const box = $('dialog'), textEl = $('dialog-text'), nameEl = $('dialog-name'), extra = $('dialog-extra');
const live = $('live');
let press = null; // resolves the current "press A" wait

export const ui = {
  get talking() { return !box.hidden; },
  // Called by keyboard/pointer input; true if the dialogue used the press.
  advance() {
    if (!press) return false;
    press();
    return true;
  },

  // Types out one page. With `hold` it returns once typed, leaving it on screen.
  async page(text, { speaker = '', tags = null, hold = false } = {}) {
    box.hidden = false;
    nameEl.hidden = !speaker;
    nameEl.textContent = speaker;
    extra.replaceChildren();
    box.classList.remove('ready');
    live.textContent = (speaker ? speaker + ': ' : '') + text + (tags ? ' ' + tags.join(', ') : '');
    let skip = isCalm();
    press = () => { skip = true; };
    // The full text is laid out up front so lines do not jump while typing.
    const shown = el('span'), rest = el('span', { className: 'untyped' });
    textEl.replaceChildren(shown, rest);
    for (let i = 0; i <= text.length && !skip; i += 2) {
      shown.textContent = text.slice(0, i);
      rest.textContent = text.slice(i);
      if (i % 6 === 0) sound.play('text');
      await wait(22);
    }
    shown.textContent = text;
    rest.textContent = '';
    if (tags) extra.append(el('ul', { className: 'chips' }, ...tags.map(t => el('li', { textContent: t }))));
    press = null;
    if (hold) return;
    box.classList.add('ready');
    await new Promise(done => { press = done; });
    press = null;
    sound.play('ok');
  },
  async say(pages, opts = {}) {
    for (const p of [].concat(pages)) {
      if (typeof p === 'string') await this.page(p, opts);
      else await this.page(p.text, { ...opts, ...p });
    }
  },
  // Options: { label, value, href?, hint? }. Links open natively and also resolve.
  async choose(text, options, opts = {}) {
    if (text) await this.page(text, { ...opts, hold: true });
    box.classList.remove('ready');
    return new Promise(done => {
      const pick = value => { extra.replaceChildren(); sound.play('ok'); done(value); };
      const nodes = options.map(o => {
        const node = o.href
          ? el('a', { href: o.href, target: o.href.startsWith('mailto:') ? '' : '_blank', rel: 'noopener noreferrer' })
          : el('button', { type: 'button' });
        node.append(el('span', { textContent: o.label }));
        if (o.hint) node.append(el('small', { textContent: o.hint }));
        node.className = 'choice';
        node.addEventListener('click', () => setTimeout(() => pick(o.value), 0));
        return node;
      });
      const list = el('div', { className: 'choices' }, ...nodes);
      arrows(list);
      extra.replaceChildren(list);
      nodes[0].focus();
    });
  },
  close() { box.hidden = true; extra.replaceChildren(); press = null; },

  banner(title, sub) {
    const b = $('banner');
    b.replaceChildren(el('strong', { textContent: title }), el('span', { textContent: sub }));
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
  },
};

// Arrow keys move focus within a list of buttons and links.
export function arrows(root) {
  root.addEventListener('keydown', e => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const nodes = [...root.querySelectorAll('button, a')];
    nodes[(nodes.indexOf(document.activeElement) + step + nodes.length) % nodes.length].focus();
  });
}
