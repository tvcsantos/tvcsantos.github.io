// Ambient life: butterflies near the player, gulls, a sailing boat and ducks on
// the river, and smoke from the chimney at home.
import * as T from '../../lib/three.min.js';
import { Build } from './build.js';
import { rng } from './materials.js';

function flyer(draw, wing) {
  const g = new T.Group(), body = new Build({ ao: false });
  draw(body);
  g.add(body.group());
  const wings = [-1, 1].map(s => {
    const b = new Build({ ao: false });
    wing(b, s);
    const w = b.group();
    g.add(w);
    return w;
  });
  g.userData.flap = a => { wings[0].rotation.z = -a; wings[1].rotation.z = a; };
  return g;
}
const butterfly = color => flyer(
  b => b.ball(0.022, '#3a2f3a', 0, 0, 0, { sz: 3.2 }),
  (b, s) => { b.ball(0.075, color, s * 0.075, 0, -0.03, { sy: 0.12, sz: 1.15 }); b.ball(0.055, '#fff6e0', s * 0.06, 0, 0.07, { sy: 0.12 }); });
const gull = () => flyer(
  b => { b.ball(0.11, '#ffffff', 0, 0, 0, { sz: 2.3, sy: 0.85 }); b.cone(0.035, 0.12, '#f5a742', 0, -0.06, 0.29, 8, { x: Math.PI / 2 }); },
  (b, s) => { b.box(0.4, 0.03, 0.2, '#ffffff', s * 0.24, 0, 0, { r: 0.012 }); b.box(0.32, 0.025, 0.14, '#b9c6d1', s * 0.56, 0, -0.03, { r: 0.01, y: s * 0.25 }); });

function boat() {
  const b = new Build({ ao: false });
  b.ball(0.5, '#e0644f', 0, 0.14, 0, { sx: 1.75, sy: 0.5, sz: 0.72 });
  b.box(1.5, 0.07, 0.62, '#fffaf0', 0, 0.2, 0, { r: 0.03 });
  b.box(1.15, 0.05, 0.42, '#b98560', 0, 0.25, 0, { r: 0.02 });
  b.cyl(0.03, 0.04, 2, '#8d6245', 0.12, 0.2, 0, 8);
  const sail = (x0, x1, y0, y1, z, color) => { // triangle, visible from both sides
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([x0, y0, z, x1, y0, z, x0, y1, z, x0, y0, z, x0, y1, z, x1, y0, z], 3));
    g.computeVertexNormals();
    b.add(g, color, 0, 0, 0);
  };
  sail(0.06, -0.85, 0.5, 2.1, 0, '#fffdf6');
  sail(0.06, -0.6, 0.94, 2.1, 0.012, '#ffb35c'); sail(0.06, -0.6, 0.94, 2.1, -0.012, '#ffb35c');
  sail(0.18, 0.78, 0.42, 1.85, 0, '#fff3da');
  return b.group();
}
function duck(small) {
  const b = new Build({ ao: false }), c = small ? '#ffdc5e' : '#fffaf0';
  b.ball(0.17, c, 0, 0.1, 0, { sz: 1.45, sy: 0.8 });
  b.cone(0.08, 0.16, c, 0, 0.12, -0.24, 8, { x: -0.9 });
  b.ball(0.1, small ? c : '#3f8f5f', 0, 0.31, 0.16);
  b.ball(0.05, '#f5a742', 0, 0.29, 0.27, { sy: 0.4, sz: 1.3 });
  for (const s of [-1, 1]) b.ball(0.016, '#1c1a22', s * 0.06, 0.34, 0.23);
  const g = b.group();
  if (small) g.scale.setScalar(0.6);
  return g;
}

export function createLife(world, fx) {
  const group = new T.Group(), rand = rng(8);
  const flies = ['#ff9f43', '#7db6ff', '#ff86b0', '#ffe066', '#b58cff', '#ff9f43'].map((c, i) => {
    const mesh = butterfly(c);
    group.add(mesh);
    return { mesh, a: rand() * 6, b: rand() * 6, x: (rand() - 0.5) * 16, z: (rand() - 0.5) * 11, rate: 0.35 + rand() * 0.3, i };
  });
  const rivers = world.list.filter(c => c.water).map(c => {
    const z = -(c.water[0] + c.water[1]) / 2;
    const it = { z, boat: boat(), gulls: [0, 1, 2, 3].map(gull), ducks: [duck(false), duck(true), duck(true), duck(true)] };
    group.add(it.boat, ...it.gulls, ...it.ducks);
    return it;
  });
  let puff = 0;

  return {
    group,
    update(dt, t, focus, night, calm) {
      if (calm) t = 4;
      for (const f of flies) {
        f.mesh.visible = night < 0.75;
        // Wrap around the camera so there are always a few in view
        const wrap = (v, c, span) => c + ((((v - c) % span) + span * 1.5) % span) - span / 2;
        const x = wrap(f.x + Math.sin(t * f.rate + f.a) * 2.4, focus.x, 18), z = wrap(f.z * 3 + Math.cos(t * f.rate * 0.8 + f.b) * 2, focus.z, 15);
        const y = 0.75 + Math.sin(t * 2.1 + f.a) * 0.25 + Math.sin(t * 5.3 + f.b) * 0.08;
        if (!calm) f.mesh.rotation.y = Math.atan2(x - f.mesh.position.x, z - f.mesh.position.z);
        f.mesh.position.set(x, y, z);
        f.mesh.userData.flap(Math.abs(Math.sin(t * 13 + f.a)) * 1.25);
      }
      for (const v of rivers) {
        const sail = Math.sin(t * 0.09 + 0.6);
        v.boat.position.set(8 + sail * 6.5, -0.2 + Math.sin(t * 1.3) * 0.04, v.z - 0.6);
        v.boat.rotation.set(Math.sin(t * 0.9) * 0.05, Math.cos(t * 0.09 + 0.6) > 0 ? 0 : Math.PI, Math.sin(t * 1.1) * 0.04);
        v.gulls.forEach((g, i) => {
          const a = t * (0.32 + i * 0.03) + i * 1.7, rx = 5.5 + i * 1.3, rz = 2.6 + i * 0.5;
          g.position.set(12 + i * 3.4 + Math.cos(a) * rx, 3.2 + i * 0.35 + Math.sin(a * 2) * 0.35, v.z + Math.sin(a) * rz);
          g.rotation.y = Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz);
          g.rotation.z = 0.22;
          g.userData.flap(Math.sin(t * 0.8 + i * 2) > 0.1 ? Math.sin(t * 9 + i) * 0.55 : 0.12);
        });
        const lead = k => [24 + Math.cos(k) * 2.4, v.z + 1.5 + Math.sin(k) * 1.2, Math.atan2(-Math.sin(k) * 2.4, Math.cos(k) * 1.2)];
        v.ducks.forEach((d, i) => {
          const [x, z, turn] = lead(t * 0.22 - i * 0.27);
          d.position.set(x, -0.2 + Math.sin(t * 2.2 + i) * 0.02, z);
          d.rotation.y = turn;
        });
      }
      puff += dt;
      if (puff > 0.42) {
        puff = 0;
        if (world.chimney.z - focus.z > -18 && world.chimney.z - focus.z < 2) fx.burst({ at: world.chimney, count: 1, colors: ['#ffffff', '#f1ece6'], speed: 0.16, up: 0.65, gravity: -0.12, drag: 0.4, life: [2.2, 3.2], size: [0.3, 0.42], alpha: 0.5, grow: 2.2, spread: 0.12 });
      }
    },
  };
}
