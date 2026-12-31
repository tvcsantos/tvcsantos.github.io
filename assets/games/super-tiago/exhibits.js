// The projects world: one hands-on model per project.

import { Group, MeshStandardMaterial } from './lib/three.min.js';
import * as tex from './textures.js';
import { ball, box, cartridge, cyl, halo, mat, mesh, pillGeo, plane, rbox, van } from './models.js';

const bulb = (color, r, x, y, z, parent) => {
  const m = new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.3 });
  const b = mesh(ball(r, 18), m, x, y, z, parent, false);
  const h = halo(color, r * 9, x, y, z + 0.1, parent, 0);
  return (v) => { m.emissiveIntensity = v * 1.6; m.color.set(color).multiplyScalar(0.35 + v * 0.65); h.material.opacity = v * 0.7; };
};

const display = (w, h, size, back, ink, x, y, z, parent) => {
  const s = tex.screen(w, h, back, ink, size);
  const m = new MeshStandardMaterial({ map: s.map, emissiveMap: s.map, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.4 });
  const u = 1 / 160;
  mesh(rbox(w * u + 0.3, h * u + 0.3, 0.3, 0.1), '#2a2f45', x, y, z - 0.17, parent);
  mesh(plane(w * u, h * u), m, x, y, z, parent, false);
  return s.set;
};

const make = {
  // A garage wall that measures how close you are.
  pulse(g, d, audio) {
    const x = d.x;
    mesh(rbox(3, 2.4, 3.2, 0.1), '#fdf5e6', x + 1.5, 1.2, -0.5, g);
    mesh(rbox(3.3, 0.24, 3.5, 0.08), '#e2603f', x + 1.5, 2.29, -0.5, g);
    // The front: a roller door, a lamp over it, and a tiled skirting
    mesh(rbox(2.06, 1.66, 0.08, 0.05), '#e8dcc4', x + 1.5, 0.83, 1.09, g, false);
    for (let i = 0; i < 6; i++) mesh(rbox(1.84, 0.21, 0.07, 0.03), '#2f8f9b', x + 1.5, 0.15 + i * 0.255, 1.13, g, false);
    mesh(rbox(0.36, 0.07, 0.09, 0.03), '#dfe4ee', x + 1.5, 0.3, 1.17, g, false);
    mesh(ball(0.1, 14), mat('#fff3c4', { emissive: '#ffd36a', emissiveIntensity: 0.9 }), x + 1.5, 1.86, 1.16, g, false);
    for (const s of [0.24, 2.76]) mesh(rbox(0.4, 0.36, 0.06, 0.03), '#2f62c9', x + s, 0.2, 1.1, g, false);
    mesh(rbox(0.5, 0.36, 0.7, 0.08), '#1c7a85', x - 0.2, 0.75, 0, g);
    for (const z of [-0.17, 0.17]) mesh(cyl(0.12, 0.12, 0.14, 18), mat('#dfe4ee', { metalness: 0.6, roughness: 0.3 }), x - 0.48, 0.75, z, g, false).rotation.z = Math.PI / 2;
    mesh(rbox(3.1, 1.15, 0.3, 0.12), '#2a2f45', x - 3.4, 4.9, -1.5, g);
    mesh(cyl(0.08, 0.08, 4.4, 10), '#59607c', x - 3.4, 2.2, -1.6, g);
    const lamps = ['#3ddc68', '#ffc02e', '#ff4238'].map((c, i) => bulb(c, 0.34, x - 4.4 + i, 4.9, -1.28, g));
    const show = display(300, 110, 78, '#10261c', '#7dffa8', x - 3.4, 3.45, -1.3, g);
    let beep = 0;
    let shown = '';
    return {
      update(sim, dt) {
        const gap = x - sim.hero.x - 0.34;
        const seen = gap > -0.2 && gap < 9;
        const level = !seen ? -1 : gap > 5 ? 0 : gap > 2 ? 1 : 2;
        lamps.forEach((set, i) => set(i === level ? 1 : 0));
        const text = seen ? `${Math.max(0, Math.round(gap * 40))} cm` : '--';
        if (text !== shown) { show(text); shown = text; }
        beep -= dt;
        if (seen && beep <= 0 && gap < 7) {
          audio.play('beep');
          beep = Math.max(0.09, gap * 0.13);
        }
      },
    };
  },

  // Three commits, three kinds of version bump.
  versu(g, d) {
    const v = [1, 0, 0];
    const show = display(860, 250, 190, '#17203f', '#ffd25e', d.x + 0.5, 1.75, -1.9, g);
    for (const x of [-1.9, 2.9]) mesh(cyl(0.1, 0.1, 1.2, 10), '#59607c', d.x + x, 0.5, -2.1, g);
    show('v1.0.0');
    return {
      on(action) {
        const [name, i] = action.split(':');
        if (name !== 'versu') return;
        const part = 2 - Number(i);
        v[part]++;
        for (let k = part + 1; k < 3; k++) v[k] = 0;
        show(`v${v.join('.')}`);
      },
    };
  },

  // Collected cartridges land in their slot on the shelf.
  retrosync(g, d) {
    const colors = ['#f0594a', '#ffc83d', '#2ec4b6', '#7a8cff', '#ff8fd0', '#7ed957'];
    const wood = mat('#8a5a3a', { roughness: 0.8 });
    mesh(rbox(5.4, 3, 0.2, 0.06), mat('#6b4329', { roughness: 0.9 }), d.x, 1.75, -2.2, g);
    for (const y of [0.35, 1.75, 3.2]) mesh(rbox(5.6, 0.16, 0.8, 0.05), wood, d.x, y, -1.95, g);
    for (const x of [-2.75, 2.75]) mesh(rbox(0.16, 3.3, 0.8, 0.05), wood, d.x + x, 1.65, -1.95, g);
    const slots = colors.map((c, i) => {
      const s = cartridge(c);
      s.position.set(d.x - 1.8 + (i % 3) * 1.8, (i < 3 ? 1.83 : 0.43) + 0.42, -1.75);
      s.scale.setScalar(0.001);
      g.add(s);
      return { mesh: s, size: 0 };
    });
    return {
      cartridge(i) { slots[i % slots.length].on = true; },
      update(sim, dt, t) {
        for (const s of slots) {
          s.size += ((s.on ? 1.3 : 0.001) - s.size) * Math.min(1, dt * 7);
          s.mesh.scale.setScalar(Math.max(0.001, s.size));
          s.mesh.rotation.y = s.on ? Math.sin(t * 2 + s.mesh.position.x) * 0.15 : 0;
        }
      },
    };
  },

  // Hit the block to give the car more power.
  charger(g, d) {
    mesh(rbox(0.95, 1.5, 0.45, 0.14), '#fbfbfb', d.x + 0.5, 1.5, -1.6, g);
    mesh(rbox(0.3, 0.9, 0.3, 0.08), '#59607c', d.x + 0.5, 0.45, -1.6, g);
    mesh(rbox(0.6, 0.6, 0.06, 0.05), mat('#1f2b47', { roughness: 0.2 }), d.x + 0.5, 1.75, -1.37, g, false);
    const lamps = [0, 1, 2].map((i) => bulb('#38e07b', 0.07, d.x + 0.3 + i * 0.2, 1.08, -1.34, g));
    const show = display(440, 150, 110, '#0f2440', '#7de3ff', d.x + 4.8, 3.95, -1.4, g);
    mesh(cyl(0.09, 0.09, 1, 10), '#59607c', d.x + 4.8, 3.2, -1.75, g);
    const car = van('#2ec4b6', 3.8, 1.35);
    car.position.set(d.x + 4.9, 0.22, 0);
    g.add(car);
    // Cable, as a chain of beads that light up in turn.
    const beads = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const m = new MeshStandardMaterial({ color: '#22314f', emissive: '#4dffa0', emissiveIntensity: 0 });
      const b = mesh(pillGeo(0.055, 0.14), m, d.x + 0.9 + t * 2.4, 1.35 - Math.sin(t * Math.PI) * 0.75 - t * 0.35, -1.5 + t * 0.95, g, false);
      b.rotation.z = Math.PI / 2 + Math.cos(t * Math.PI) * 0.75;
      beads.push(m);
    }
    const cells = [0, 1, 2, 3, 4].map((i) => {
      const m = new MeshStandardMaterial({ color: '#33405f', emissive: '#38e07b', emissiveIntensity: 0 });
      mesh(box(0.44, 0.34, 0.06), m, d.x + 3.75 + i * 0.52, 2.75, -1.4, g, false);
      return m;
    });
    mesh(rbox(3, 0.62, 0.2, 0.1), '#2a2f45', d.x + 4.8, 2.75, -1.53, g);
    mesh(cyl(0.06, 0.06, 2.6, 8), '#59607c', d.x + 4.8, 1.3, -1.6, g);
    const steps = [0, 1.4, 3.7, 7.4];
    let power = 1;
    let charge = 0.2;
    let flow = 0;
    show(`${steps[power]} kW`);
    return {
      on(action) {
        if (action !== 'charger') return;
        power = (power + 1) % steps.length;
        show(`${steps[power]} kW`);
      },
      update(sim, dt) {
        flow += dt * steps[power] * 2;
        charge += dt * steps[power] * 0.022;
        if (charge > 1.15) charge = 0;
        lamps.forEach((set, i) => set(i < power ? 1 : 0));
        beads.forEach((m, i) => { m.emissiveIntensity = power ? Math.max(0, Math.sin(flow - i * 0.8)) * 1.8 : 0; });
        cells.forEach((m, i) => { m.emissiveIntensity = charge * 5 > i + 0.5 ? 1.1 : 0; });
      },
    };
  },

  // For a project that has no exhibit of its own yet.
  cabinet(g, d) {
    mesh(rbox(1.8, 3.2, 1.2, 0.12), '#5c4fd0', d.x, 1.6, -1.8, g);
    mesh(rbox(1.4, 1.1, 0.1, 0.05), mat('#7de3ff', { emissive: '#3fb8ff', emissiveIntensity: 0.8 }), d.x, 2.2, -1.18, g, false);
    mesh(rbox(1.7, 0.2, 0.6, 0.06), '#ffc83d', d.x, 1.35, -1.1, g);
    return {};
  },
};

export function buildExhibits(level, group, audio) {
  return level.decor.filter((d) => make[d.kind]).map((d) => {
    const g = new Group();
    group.add(g);
    return make[d.kind](g, d, audio);
  });
}
