// Wild encounter: wear the creature down with good engineering, then catch it.
import * as T from '../../lib/three.min.js';
import { Build } from './build.js';
import { canvasTexture, lawnMaterial, leafMat, grassMat, carpetMat, rng } from './materials.js';
import { person, HERO, orb, treeGeometry, tallGrassGeometry, tuftGeometry, flowerGeometry, bushGeometry, carpetGeometry } from './models.js';
import { creature } from './creatures.js';
import { ui, wait, isCalm } from './ui.js';
import { sound } from './sound.js';
import { createFx } from './fx.js';

const MOVES = [
  { label: 'Unit Test', hint: 'steady', dmg: [22, 30], hit: 1, text: 'Every edge case is covered!' },
  { label: 'Refactor', hint: 'strong', dmg: [30, 42], hit: 0.9, text: 'Same behaviour, half the code!' },
  { label: 'Code Review', hint: 'thorough', dmg: [24, 36], hit: 0.95, text: 'It left forty-two comments!' },
  { label: 'Ship on Friday', hint: 'reckless', dmg: [55, 80], hit: 0.55, text: 'It somehow worked!' },
];
const $ = id => document.getElementById(id);
const between = ([a, b]) => a + Math.random() * (b - a);

export function createBattle() {
  const scene = new T.Scene();
  scene.background = canvasTexture(1024, 512, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4fa9e2'); g.addColorStop(0.35, '#9ad6f0'); g.addColorStop(0.6, '#e6f6ee');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const rand = rng(21);
    for (let i = 0; i < 9; i++) { // cumulus banks
      const x = (i + rand()) * w / 9, y = 30 + rand() * 95, r = 14 + rand() * 20;
      for (let k = 0; k < 9; k++) {
        const px = x + (k - 4) * r * 0.62, py = y - Math.sin(k / 8 * Math.PI) * r * 0.9, pr = r * (0.55 + rand() * 0.5);
        const f = c.createRadialGradient(px, py - pr * 0.3, 0, px, py, pr);
        f.addColorStop(0, 'rgba(255,255,255,0.95)'); f.addColorStop(0.6, 'rgba(255,255,255,0.7)'); f.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = f; c.fillRect(px - pr, py - pr, pr * 2, pr * 2);
      }
    }
  });
  scene.fog = new T.Fog('#d9f0ee', 14, 46);
  scene.add(new T.HemisphereLight('#e6f4ff', '#8fb27a', 1.8));
  const sun = new T.DirectionalLight('#fff0d2', 3.2);
  sun.position.set(-6, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4;
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 });
  scene.add(sun);

  const field = new T.Mesh(new T.PlaneGeometry(120, 120), lawnMaterial());
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  scene.add(field);
  // Trampled clearings under the two fighters, with grass around them
  const rand = rng(77), at = { tall: [], tuft: [], pine: [], oak: [], bush: [], flower: [] };
  const clear = (x, z) => Math.min(Math.hypot(x - 2.1, z + 1.6) / 2, Math.hypot(x + 1.9, z - 2.6) / 1.7);
  for (let i = 0; i < 1500; i++) {
    const x = (rand() - 0.5) * 22, z = 5 - rand() * 17, d = clear(x, z), spot = [x, z, 0.8 + rand() * 0.5];
    if (d < 0.95) { if (rand() < 0.18) at.tuft.push(spot); } else if (d < 1.35 && rand() < 0.65 && z < 2.4 && !(z > -1.4 && x > 0.6 && x < 3.4)) at.tall.push(spot); else if (rand() < 0.6) at.tuft.push(spot);
    if (d > 1.4 && i % 24 === 0) at.flower.push(spot);
  }
  for (let i = 0; i < 90; i++) {
    const x = (rand() - 0.5) * 46, z = -10 - rand() * 16;
    at[i % 3 ? 'pine' : 'oak'].push([x, z, 1.5 + rand() * 1.3]);
    if (i % 2) at.bush.push([(rand() - 0.5) * 34, -8.5 - rand() * 3, 1 + rand()]);
  }
  const dummy = new T.Object3D(), tone = new T.Color();
  const scatter = (geo, mat, list, cast) => {
    const mesh = new T.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, z, size], i) => {
      dummy.position.set(x, 0, z); dummy.rotation.y = rand() * 6; dummy.scale.setScalar(size); dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, tone.setScalar(0.9 + rand() * 0.2));
    });
    mesh.castShadow = cast; mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
  };
  scatter(tallGrassGeometry(), grassMat, at.tall, true);
  scatter(tuftGeometry(), grassMat, at.tuft, false);
  const turf = [];
  for (let x = -13; x < 13; x += 0.72) for (let z = -13; z < 7; z += 0.72) turf.push([x + rand() * 0.4, z + rand() * 0.4, 0.8 + rand() * 0.6]);
  scatter(carpetGeometry(), carpetMat(), turf, false);
  scatter(flowerGeometry('#ffffff'), leafMat, at.flower, false);
  scatter(treeGeometry('pine'), leafMat, at.pine, false);
  scatter(treeGeometry('oak'), leafMat, at.oak, false);
  scatter(bushGeometry(), leafMat, at.bush, false);
  const hills = new Build({ ao: false });
  for (let i = 0; i < 7; i++) hills.ball(9 + (i % 3) * 2, '#6fae7c', -36 + i * 12, -4, -38 - (i % 2) * 5, { sy: 0.7 });
  scene.add(hills.group());

  // Sunbeams slanting through the clearing
  const beam = canvasTexture(64, 256, (c, w, h) => {
    const across = c.createLinearGradient(0, 0, w, 0), down = c.createLinearGradient(0, 0, 0, h);
    across.addColorStop(0, 'rgba(255,240,200,0)'); across.addColorStop(0.5, 'rgba(255,240,200,1)'); across.addColorStop(1, 'rgba(255,240,200,0)');
    c.fillStyle = across; c.fillRect(0, 0, w, h);
    down.addColorStop(0, 'rgba(0,0,0,0.1)'); down.addColorStop(0.35, 'rgba(0,0,0,0)'); down.addColorStop(1, 'rgba(0,0,0,1)');
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = down; c.fillRect(0, 0, w, h);
  });
  const beams = [[-6, -5, 1.6], [-3.4, -7, 1], [0.6, -6, 2.1], [4.6, -7.5, 1.3], [7.4, -5.5, 1.8]].map(([x, z, w]) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, 12), new T.MeshBasicMaterial({ map: beam, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false }));
    m.position.set(x, 4.2, z);
    m.rotation.z = 0.42;
    scene.add(m);
    return m.material;
  });

  const hero = person(HERO);
  hero.position.set(-1.9, 0, 2.6);
  hero.rotation.y = Math.PI - 0.7;
  hero.scale.setScalar(1.15);
  scene.add(hero);
  const ball = orb();
  scene.add(ball);

  const camera = new T.PerspectiveCamera(34, 1, 0.1, 100);
  const HOME = new T.Vector3(2.1, 0.02, -1.6), CHEST = new T.Vector3(2.1, 0.95, -1.4), FRONT = new T.Vector3(1.95, 0.95, -0.75);
  const rest = new T.Vector3(), aim = new T.Vector3(), at_ = new T.Vector3();
  const fx = createFx();
  scene.add(fx.points);
  let foe = null, time = 0, intro = 0, shake = 0;
  const anims = new Set();

  function animate(seconds, fn) {
    return new Promise(done => {
      const a = { t: 0, len: isCalm() ? Math.min(seconds, 0.2) : seconds, fn, done };
      anims.add(a);
    });
  }

  return {
    scene, camera,
    focus: () => at_.set(1.2, 0.7, -0.6).distanceTo(camera.position),
    update(dt, height) {
      time += dt;
      fx.update(dt, height);
      hero.userData.idle(isCalm() ? 1 : time);
      beams.forEach((m, i) => { m.opacity = 0.55 + 0.2 * Math.sin((isCalm() ? 0 : time) * 0.5 + i * 1.9); });
      if (Math.random() < dt * 5) fx.burst({ at: at_.set((Math.random() - 0.5) * 11, 0.5 + Math.random() * 2.2, -5 + Math.random() * 7), count: 1, colors: ['#fff6cf'], speed: 0.25, up: 0.12, gravity: -0.02, drag: 0.1, life: [3, 5], size: [0.035, 0.07], glow: 1.4, alpha: 0.8 });
      // Opens close on the creature, pulls back, then drifts gently
      intro = isCalm() ? 0 : Math.max(0, intro - dt / 1.7);
      shake = Math.max(0, shake - dt * 2.6);
      const k = intro * intro * (3 - 2 * intro), drift = isCalm() ? 0 : 1, s = shake * shake * 0.2;
      camera.position.set(
        rest.x + (3.4 - rest.x) * k + Math.sin(time * 0.35) * 0.28 * drift + (Math.random() - 0.5) * s,
        rest.y + (1.1 - rest.y) * k + Math.sin(time * 0.5) * 0.08 * drift + (Math.random() - 0.5) * s,
        rest.z + (3.4 - rest.z) * k);
      camera.lookAt(aim.x + (HOME.x - aim.x) * k, aim.y + (0.8 - aim.y) * k, aim.z + (HOME.z - aim.z) * k);
      if (ball.visible && ball.position.y > 1) fx.burst({ at: ball.position, count: 1, colors: ['#ffe9a8', '#9fe8ff'], speed: 0.2, up: 0.1, gravity: 0, life: [0.3, 0.5], size: [0.12, 0.2], shape: 'star', glow: 1.6 });
      if (foe) foe.position.y = foe.userData.base + (isCalm() ? 0 : Math.abs(Math.sin(time * 2.6)) * 0.06);
      if (foe && !isCalm() && foe.scale.x > 1.4) foe.scale.y = foe.scale.x * (1 + Math.sin(time * 5.2) * 0.022);
      for (const a of [...anims]) {
        a.t = Math.min(1, a.t + dt / a.len);
        a.fn(a.t);
        if (a.t === 1) { anims.delete(a); a.done(); }
      }
    },
    resize(w, h) {
      const aspect = w / h, low = h < 400;
      camera.aspect = aspect;
      // Narrow screens widen the lens and step back until both fighters fit
      const narrow = aspect < 1.15;
      camera.fov = narrow ? 46 : 34;
      const dist = narrow ? Math.max(9, 3.5 / (Math.tan(camera.fov * Math.PI / 360) * aspect)) : low ? 12 : 9.6;
      rest.set(-0.7, dist * (narrow ? 0.42 : 0.32), dist * 0.94);
      aim.set(0.15, narrow ? -0.6 : 0.35, 0);
      scene.fog.near = dist + 5;
      scene.fog.far = dist + 38;
      // On a phone held sideways the panel fills the lower half, so slide the fight up above it
      if (low) camera.setViewOffset(w, h, 0, h * 0.24, w, h); else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    },

    // Resolves to 'caught' or 'left'.
    async run(name, usedAt) {
      const c = creature(name);
      if (foe) scene.remove(foe);
      foe = c.build();
      foe.position.copy(HOME);
      foe.userData.base = HOME.y;
      foe.rotation.y = -0.45;
      foe.scale.setScalar(1.45);
      scene.add(foe);
      ball.visible = false;
      intro = 1;
      let hp = 100;
      const panel = $('foe'), bar = $('foe-hp');
      $('foe-name').textContent = c.name;
      $('foe-kind').textContent = c.kind;
      const showHp = () => { bar.style.width = hp + '%'; bar.className = hp > 50 ? '' : hp > 20 ? 'mid' : 'low'; };
      showHp();
      panel.hidden = false;
      const finish = result => { panel.hidden = true; ui.close(); return result; };

      await ui.say(`A wild ${c.name} appeared!`);
      for (;;) {
        const action = await ui.choose(`What will you do about ${c.name}?`, [
          { label: 'Fight', value: 'fight', hint: 'tire it out' },
          { label: 'Throw orb', value: 'orb', hint: hp > 60 ? 'long shot' : hp > 25 ? 'decent odds' : 'great odds' },
          { label: 'Run', value: 'run' },
        ]);

        if (action === 'run') {
          await ui.say('Got away safely!');
          return finish('left');
        }

        if (action === 'fight') {
          const move = await ui.choose('Pick a move.', MOVES.map(m => ({ label: m.label, hint: m.hint, value: m })));
          await ui.page(`Tiago used ${move.label}!`, { hold: true });
          await animate(0.35, t => { hero.position.z = 2.6 - Math.sin(t * Math.PI) * 0.7; hero.position.x = -1.9 + Math.sin(t * Math.PI) * 0.7; });
          if (Math.random() > move.hit) {
            await ui.say('The build failed. No damage!');
          } else {
            sound.play('hit');
            const big = move.dmg[1] > 50;
            shake = isCalm() ? 0 : big ? 1.3 : 0.8;
            fx.burst({ at: CHEST, count: big ? 46 : 22, colors: big ? ['#ff7a45', '#ffd35a', '#ffffff'] : ['#fff3b0', '#ffffff', '#9fe8ff'], speed: big ? 5 : 3.4, up: 2.2, gravity: 5, drag: 2.4, life: [0.3, 0.7], size: [0.14, 0.34], shape: 'star', glow: 1.7 });
            hp = Math.max(4, hp - between(move.dmg));
            showHp();
            await animate(0.4, t => { foe.position.x = HOME.x + Math.sin(t * 30) * 0.14 * (1 - t); foe.visible = isCalm() || Math.floor(t * 8) % 2 === 0 || t === 1; });
            await ui.say(move.text + (hp <= 4 ? ` ${c.name} is hanging on by one replica!` : ''));
          }
        } else {
          await ui.page('Tiago threw a commit orb!', { hold: true });
          sound.play('throw');
          ball.visible = true;
          ball.scale.setScalar(1.3);
          await animate(0.65, t => {
            ball.position.set(-1.6 + 3.05 * t, 1 + Math.sin(t * Math.PI) * 1.45 + 0.45 * t, 2.4 - 2.5 * t);
            ball.rotation.x = -t * Math.PI * 4;
          });
          // Held in the air, it draws the creature in as light
          const pull = { colors: ['#ffffff', '#bff4ff', '#ffe9a8'], to: ball.position };
          fx.burst({ ...pull, at: FRONT, count: 16, spread: 0.6, life: [0.4, 0.6], size: [0.8, 1.3], glow: 1.5, alpha: 0.75, grow: -0.85 });
          await animate(0.55, t => {
            const k = t * t;
            foe.scale.setScalar(1.45 * (1 - k) + 0.001);
            foe.position.x = HOME.x + (ball.position.x - HOME.x) * k;
            foe.position.z = HOME.z + (ball.position.z - HOME.z) * k;
            foe.userData.base = HOME.y + (ball.position.y - HOME.y) * k;
            foe.rotation.y = -0.45 + k * 5;
            if (t < 0.85) fx.burst({ ...pull, at: FRONT, count: 2, spread: 1.6, life: [0.2, 0.35], size: [0.12, 0.26], shape: 'star', glow: 1.8 });
          });
          foe.visible = false;
          foe.position.copy(HOME);
          foe.userData.base = HOME.y;
          foe.rotation.y = -0.45;
          fx.burst({ at: ball.position, count: 26, colors: ['#ffffff', '#ffe9a8'], speed: 1.6, up: 0.8, gravity: -0.5, drag: 2, life: [0.4, 0.8], size: [0.12, 0.28], glow: 1.5 });
          const from = ball.position.clone();
          await animate(0.6, t => {
            // One fall, one small bounce
            const fall = t < 0.6 ? 1 - (t / 0.6) ** 2 : 0.13 * Math.sin((t - 0.6) / 0.4 * Math.PI);
            ball.position.set(from.x + (HOME.x - 0.1 - from.x) * t, 0.26 + (from.y - 0.26) * fall, from.z + (HOME.z + 0.4 - from.z) * t);
            ball.rotation.x = 0;
          });
          fx.burst({ at: ball.position, count: 8, colors: ['#e8f5c8', '#c9e79a'], speed: 1.1, up: 0.5, gravity: 1, drag: 2, life: [0.3, 0.6], size: [0.12, 0.24], alpha: 0.6 });
          const caught = Math.random() < 0.3 + 0.75 * (1 - hp / 100);
          const wobbles = caught ? 3 : 1 + Math.floor(Math.random() * 2);
          for (let i = 0; i < wobbles; i++) {
            await wait(320);
            sound.play('wobble');
            fx.burst({ at: ball.position, count: 5, colors: ['#ffe9a8', '#bff4ff'], speed: 0.9, up: 1.1, gravity: 1.5, life: [0.3, 0.5], size: [0.09, 0.16], shape: 'star', glow: 1.7 });
            await animate(0.4, t => { ball.rotation.z = Math.sin(t * Math.PI * 2) * 0.5; });
          }
          if (caught) {
            sound.play('win');
            fx.burst({ at: ball.position, count: 40, colors: ['#ffd35a', '#fff3b0', '#ff9bc0', '#9fe8ff'], speed: 2.6, up: 4, gravity: 5, drag: 1.4, life: [0.7, 1.3], size: [0.16, 0.32], shape: 'star', glow: 1.7 });
            await animate(0.3, t => ball.scale.setScalar(1.3 + Math.sin(t * Math.PI) * 0.3));
            await ui.say([
              `Gotcha! ${c.name} was caught!`,
              { text: c.entry, speaker: `${c.name}, the ${c.kind.toLowerCase()}` },
              usedAt.length ? `Part of Tiago's stack. Used at ${usedAt.join(' and ')}.` : "Part of Tiago's stack.",
            ]);
            return finish('caught');
          }
          foe.visible = true;
          shake = isCalm() ? 0 : 0.7;
          fx.burst({ at: CHEST, count: 24, colors: ['#ffffff', '#c9d6df'], speed: 3, up: 1.6, gravity: 3, drag: 2, life: [0.3, 0.6], size: [0.16, 0.3] });
          await animate(0.25, t => foe.scale.setScalar(1.45 * t + 0.001));
          ball.visible = false;
          await ui.say(`Merge conflict! ${c.name} broke free!`);
        }
        await ui.page(`${c.name} used ${c.move}!`, { hold: true });
        await animate(0.4, t => { foe.position.x = HOME.x - Math.sin(t * Math.PI) * 0.8; foe.position.z = HOME.z + Math.sin(t * Math.PI) * 0.8; });
        shake = isCalm() ? 0 : 0.5;
        await ui.say('Tiago took notes. It was very educational.');
      }
    },
  };
}
