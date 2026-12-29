// Small modelling kit: collects coloured primitives and merges them into one
// mesh per material, so each model costs only a few draw calls.
import * as T from '../../lib/three.min.js';
import { solidMat, hairMat, wallMat, glossMat, glassMat, ledMat, canvasTexture } from './materials.js';

const place = new T.Object3D(), tint = new T.Color(), tint2 = new T.Color();
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// Box with rounded edges: every vertex of a subdivided cube is pushed out from
// the nearest point of an inner box.
function roundedBox(w, h, d, r, seg) {
  const g = new T.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1).toNonIndexed();
  const p = g.attributes.position, n = g.attributes.normal, v = new T.Vector3();
  const half = [w / 2 - r, h / 2 - r, d / 2 - r];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const s = [Math.sign(v.x), Math.sign(v.y), Math.sign(v.z)];
    // Keep the flat middle strip flat; only the outer strips curve
    const e = 0.5 / (seg * 2 + 1);
    const q = [v.x, v.y, v.z].map(c => (Math.abs(c) <= e + 1e-6 ? 0 : Math.sign(c) * (Math.abs(c) - e) / (0.5 - e)));
    v.set(...q).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, s[0] * half[0] + v.x * r, s[1] * half[1] + v.y * r, s[2] * half[2] + v.z * r);
  }
  return g;
}

function merge(parts, material, ao) {
  const pos = [], nor = [], col = [];
  for (const { geo, color, matrix, opt } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(matrix);
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    tint.set(color);
    if (opt.to) tint2.set(opt.to);
    let lo = Infinity, hi = -Infinity;
    if (opt.to) for (let i = 1; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
    for (let i = 0; i < p.length; i += 3) {
      let nx = n[i], ny = n[i + 1], nz = n[i + 2];
      if (opt.puff) { // leaf clumps shade as one soft volume
        const [cx, cy, cz] = opt.puff;
        const dx = p[i] - cx, dy = p[i + 1] - cy, dz = p[i + 2] - cz, l = Math.hypot(dx, dy, dz) || 1;
        nx = nx * 0.35 + dx / l; ny = ny * 0.35 + dy / l; nz = nz * 0.35 + dz / l;
        const k = Math.hypot(nx, ny, nz) || 1; nx /= k; ny /= k; nz /= k;
      }
      pos.push(p[i], p[i + 1], p[i + 2]);
      nor.push(nx, ny, nz);
      const t = opt.to ? (p[i + 1] - lo) / (hi - lo || 1) : 0;
      let k = ao ? 0.7 + 0.3 * smooth(-0.05, 0.55, p[i + 1]) : 1;
      // `vary`: random brightness per quad, for loose leaves
      if (opt.vary) k *= 1 + (((Math.floor(i / 18) * 0.618) % 1) - 0.5) * opt.vary;
      col.push((tint.r + (tint2.r - tint.r) * t) * k, (tint.g + (tint2.g - tint.g) * t) * k, (tint.b + (tint2.b - tint.b) * t) * k);
    }
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const mesh = new T.Mesh(out, material);
  mesh.castShadow = mesh.receiveShadow = ![glassMat, ledMat].includes(material);
  return mesh;
}

export class Build {
  // ao: darken towards the ground, for anything standing on it
  // still: never moves, so it can carry weathering fixed in world space
  constructor({ ao = true, still = false } = {}) { this.ao = ao; this.still = still; this.layers = { solid: [], hair: [], gloss: [], glass: [], led: [] }; this.layer = 'solid'; }

  // opt: rotation x/y/z, scale sx/sy/sz, `to` (colour at the top), `puff`,
  // and for boxes `r` (corner radius) and `seg` (corner smoothness)
  add(geo, color, x, y, z, opt = {}) {
    place.position.set(x, y, z);
    place.rotation.set(opt.x || 0, opt.y || 0, opt.z || 0);
    place.scale.set(opt.sx || 1, opt.sy || 1, opt.sz || 1);
    place.updateMatrix();
    this.layers[this.layer].push({ geo, color, matrix: place.matrix.clone(), opt });
    return this;
  }
  // Boxes, cylinders and cones are placed by the centre of their base.
  box(w, h, d, color, x = 0, y = 0, z = 0, opt = {}) {
    const min = Math.min(w, h, d), r = opt.r === undefined ? Math.min(0.045, min * 0.3) : Math.min(opt.r, min * 0.499);
    const geo = r < 0.012 ? new T.BoxGeometry(w, h, d) : roundedBox(w, h, d, r, opt.seg || 1);
    return this.add(geo, color, x, y + h / 2, z, opt);
  }
  cyl(rTop, rBottom, h, color, x = 0, y = 0, z = 0, seg = 16, opt) {
    return this.add(new T.CylinderGeometry(rTop, rBottom, h, seg), color, x, y + h / 2, z, opt);
  }
  cone(r, h, color, x = 0, y = 0, z = 0, seg = 16, opt) {
    return this.add(new T.ConeGeometry(r, h, seg), color, x, y + h / 2, z, opt);
  }
  ball(r, color, x = 0, y = 0, z = 0, opt) {
    return this.add(new T.SphereGeometry(r, 20, 14), color, x, y, z, opt);
  }
  ring(r, tube, color, x = 0, y = 0, z = 0, opt, arc) {
    return this.add(new T.TorusGeometry(r, tube, 8, 28, arc), color, x, y, z, opt);
  }
  // A smooth body along `path(t)` -> [x, y, z] with radius `wide(t)`, for t from `a` to `b`
  tube(path, wide, color, a = 0, b = 1, steps = 6, seg = 12) {
    const pos = [], nor = [], index = [], at = t => new T.Vector3(...path(t));
    let side;
    for (let i = 0; i <= steps; i++) {
      const t = a + (b - a) * i / steps, c = at(t), along = at(t + 0.004).sub(at(t - 0.004)).normalize();
      // Carried along the path, so the surface never twists
      side ||= new T.Vector3().crossVectors(along, Math.abs(along.y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0));
      side.addScaledVector(along, -side.dot(along)).normalize();
      const top = new T.Vector3().crossVectors(side, along);
      for (let j = 0; j <= seg; j++) {
        const q = j / seg * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(q)).addScaledVector(top, Math.sin(q));
        nor.push(n.x, n.y, n.z);
        n.multiplyScalar(wide(t)).add(c);
        pos.push(n.x, n.y, n.z);
        if (i < steps && j < seg) { const k = i * (seg + 1) + j; index.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2); }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    geo.setIndex(index);
    return this.add(geo, color, 0, 0, 0);
  }
  // Runs `fn` with every primitive going to glossy paint, window glass, or always-lit parts.
  hair(fn) { this.layer = 'hair'; fn(this); this.layer = 'solid'; return this; }
  gloss(fn) { this.layer = 'gloss'; fn(this); this.layer = 'solid'; return this; }
  glass(fn) { this.layer = 'glass'; fn(this); this.layer = 'solid'; return this; }
  led(fn) { this.layer = 'led'; fn(this); this.layer = 'solid'; return this; }

  group() {
    const g = new T.Group(), mats = { solid: this.still ? wallMat : solidMat, hair: hairMat, gloss: glossMat, glass: glassMat, led: ledMat };
    for (const k of Object.keys(mats)) if (this.layers[k].length) g.add(merge(this.layers[k], mats[k], this.ao && k !== 'glass' && k !== 'led'));
    return g;
  }
  geometry() { return merge(this.layers.solid, solidMat, this.ao).geometry; }
}

export function label(text, width, { bg = '#22333b', fg = '#fff8e8' } = {}) {
  if (text.length > 24) text = text.split(' ')[0]; // "NOVA School of ..." -> "NOVA"
  const height = 0.72;
  const tex = canvasTexture(Math.round(width * 128), Math.round(height * 128), (c, w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(255,248,232,0.4)'; c.lineWidth = 3; c.strokeRect(8, 8, w - 16, h - 16);
    c.fillStyle = fg;
    let size = 60;
    do { c.font = `600 ${size--}px "Fredoka", sans-serif`; } while (c.measureText(text).width > w - 50 && size > 20);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, w / 2, h / 2 + 3);
  });
  return new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.35 }));
}
