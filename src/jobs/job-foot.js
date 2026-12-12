// On foot, beyond the slap (the owner's friends, 5 December 2026: "posso andare davanti al pub e vedere il personaggio che si beve la birra", "a Monte Pellegrino di notte a piedi dove ci sono
// le coppiette, e rompergli le scatole bussando sulla macchina"). A job module of the director only for its tick hook (docs/missions-director.md): nothing rings.
//
// A pint at the pub: a drink had on foot at a pub's door (src/streetlife/drunk.js sends 'pd-drink' { id, foot }) shows a pint in the player's hand going up to the mouth, and someone of the crowd
//   outside raises a glass. The drink itself, its price and the drunk picture are src/streetlife/drunk.js's own, as from the driver's seat.
// The steamed-up cars of Monte Pellegrino: after dark, on the mountain's roads (higher than HIGH metres within PELL_R of the mountain), two or three cars stand at the roadside with the engine
//   off, rocking gently, puffs of steam rising and a little heart over the roof. Nothing inside is ever shown. Walk up and slap the car (the Cafuḍḍa knocks on the window): knock knock, the
//   rocking stops, a voice from inside shouts, and then one of three things: the car leaves in a hurry, the driver gets out in a vest and chases you a little way, or (rarely) a nonna's voice
//   asks who it is. Events for the secrets: 'pd-pellegrino-knock' { nonna, all } (all: every car of that night knocked).
// Nothing is built until the first night on the mountain; the cars are one shared geometry and material (the traffic's own Panda, assets/traffic/models.js), three meshes at most.
// Words: Palermitan DRAFTS for the owner. Test link: ?pellegrino puts the cars round the player wherever they are, by day too (with ?debug, window.__foot).
import * as THREE from 'three';
import { strikeHooks } from './civic-hook.js';
import { sfx } from '../audio/sfx.js';
import { hatch, PANDA, makeMaterial } from '../../assets/traffic/models.js';

const PELL = [38.157, 13.352], PELL_R = 1500, HIGH = 55, CARS = 3, SPOT = [60, 260], GONE_R = 1900;
const L = {
  cheers: [['Na birra e passa tuttu!', 'A beer and it all goes away!'], ['Saluti!', 'Cheers!']],
  inside: [['Ma chi bbuoi?! Vattinni!', 'What do you want?! Go away!'], ['Cu è?! Un viri ca siemu mpignati?', 'Who is it?! Can you not see we are busy?']],
  chase: [['Vieni ccà, cuinnutu!', 'Come here, you!']],
  back: [['Va bbè, va bbè...', 'All right, all right...']],
  nonna: [['Turi, cu è?', 'Turi, who is it?']],
};
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];

export default function setup(X) {
  const { car, scene, camera, traffic, pedestrians: peds, T, groundAt, params } = X;
  if (!scene) return;
  const shout = X.shout || (() => {});
  const line = l => T(...pick(l));
  const dbg = params.has('debug'), force = params.has('pellegrino');

  // ------------------------------------------------------------------ the pint
  const pintTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d');
    g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(10, 14); g.lineTo(54, 14); g.lineTo(48, 92); g.lineTo(16, 92); g.closePath(); g.fill();
    g.fillStyle = '#e6a21c'; g.beginPath(); g.moveTo(13, 30); g.lineTo(51, 30); g.lineTo(47, 88); g.lineTo(17, 88); g.closePath(); g.fill();
    g.fillStyle = '#fffbe8'; g.beginPath(); g.ellipse(32, 24, 25, 11, 0, 0, 7); g.fill();
    g.strokeStyle = '#3a2a10'; g.lineWidth = 3; g.beginPath(); g.moveTo(10, 14); g.lineTo(16, 92); g.lineTo(48, 92); g.lineTo(54, 14); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const pint = new THREE.Sprite(new THREE.SpriteMaterial({ map: pintTex, transparent: true, depthWrite: false, toneMapped: false }));
  pint.scale.set(0.32, 0.48, 1); pint.visible = false; scene.add(pint);
  let pintT = -1;
  addEventListener('pd-drink', e => {
    const d = e.detail || {}; if (!d.foot) return;
    pintT = 0; pint.visible = true;
    const p = peds.personNear?.(car.x, car.z, 1.5, 12);
    setTimeout(() => { if (p) shout(p.x, p.y, p.z, line(L.cheers)); }, 700);
  });
  function stepPint(dt) {
    if (pintT < 0) return;
    pintT += dt; if (pintT > 2.2 || !car.onFoot) { pintT = -1; pint.visible = false; return; }
    const u = Math.min(1, pintT / 0.7), sip = pintT > 0.7 && pintT < 1.7 ? 1 : pintT >= 1.7 ? Math.max(0, 1 - (pintT - 1.7) / 0.5) : u;
    const y = groundAt(car.x, car.z) + (car.deck || 0) + 1.0 + 0.55 * sip, a = car.th + 0.5;
    pint.position.set(car.x + Math.sin(a) * 0.42, y, car.z + Math.cos(a) * 0.42);
    pint.material.rotation = -0.9 * sip * (pintT > 0.7 && pintT < 1.7 ? 1 : 0.6);
  }

  // ------------------------------------------------------------------ the steamed-up cars of Monte Pellegrino
  const G = traffic && traffic.debug && traffic.debug.G, EF = { e: null, t: 0, d: 0 };
  let centre = null, geo = null, mat = null, puffTex = null, heartTex = null, nightNo = 0, wasNight = false, knocked = 0, placedNight = -1, retry = 0, placed = 0;
  const cars = [];
  const night = () => force || X.isNight();
  function art() {
    const b = hatch(PANDA); geo = b.geometry ? b.geometry() : b; mat = makeMaterial();
    const blob = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    puffTex = blob(g => { const r = g.createRadialGradient(32, 32, 2, 32, 32, 30); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    heartTex = blob(g => { g.fillStyle = '#ff4f8b'; g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 10, 8, 32, 22); g.bezierCurveTo(54, 8, 60, 34, 32, 54); g.fill(); });
  }
  function makeCar(x, z, th) {
    if (!geo) art();
    const m = new THREE.Mesh(geo, mat); m.position.set(x, groundAt(x, z), z); m.rotation.y = th; m.castShadow = m.receiveShadow = true; m.name = 'pell_car'; scene.add(m);
    const heart = new THREE.Sprite(new THREE.SpriteMaterial({ map: heartTex, transparent: true, depthWrite: false, toneMapped: false })); heart.scale.setScalar(0.55); scene.add(heart);
    const puffs = []; for (let i = 0; i < 3; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0.6 })); p.scale.setScalar(0.8); scene.add(p); puffs.push(p); }
    return { m, heart, puffs, x, z, th, y: m.position.y, t: Math.random() * 9, state: 'busy', v: 0, chaser: 0, chaseT: 0 };
  }
  function dropCar(c) {
    scene.remove(c.m, c.heart, ...c.puffs); c.heart.material.dispose(); for (const p of c.puffs) p.material.dispose();
    if (c.chaser > 0) peds.remove(c.chaser);
    const i = cars.indexOf(c); if (i >= 0) cars.splice(i, 1);
  }
  function place() {   // two or three cars at the roadside near the player, on the mountain
    if (!G || !traffic.graph) return;
    for (let n = 0; n < 30 && cars.length < CARS; n++) {
      const a = Math.random() * 6.283, d = force ? rand(25, 80) : rand(...SPOT), qx = car.x + Math.sin(a) * d, qz = car.z + Math.cos(a) * d;
      if (!force && (Math.hypot(qx - centre[0], qz - centre[1]) > PELL_R || groundAt(qx, qz) < HIGH)) continue;
      if (!traffic.graph.edgeFor(qx, qz, 0, 0, 50, EF)) continue;
      const e = EF.e; if (e.fast || e.br || e.ped || e.len < 14) continue;
      const t = Math.max(5, Math.min(e.len - 5, EF.t)), side = Math.random() < 0.5 ? 1 : -1, off = e.w / 2 + 1.4;
      const x = G.NX[e.a] + e.dx * t + e.rx * side * off, z = G.NZ[e.a] + e.dz * t + e.rz * side * off;
      if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 25)) continue;
      cars.push(makeCar(x, z, Math.atan2(e.dx, e.dz)));
    }
  }
  function knock(c) {
    c.state = 'knocked'; knocked++; sfx('tock', 1); setTimeout(() => sfx('tock', 1), 180);
    const all = placed >= 2 && knocked >= placed;
    const r = Math.random(), say = (txt, k = 0) => setTimeout(() => { if (cars.includes(c)) shout(c.x, c.y + 1.9, c.z, txt); }, k);
    if (r < 0.12) {   // the twist
      say(line(L.nonna), 600); c.out = 'leave'; c.wait = 3.5;
      dispatchEvent(new CustomEvent('pd-pellegrino-knock', { detail: { nonna: true, all } }));
      return;
    }
    say(line(L.inside), 600);
    dispatchEvent(new CustomEvent('pd-pellegrino-knock', { detail: { nonna: false, all } }));
    if (r < 0.55 || !peds) { c.out = 'leave'; c.wait = 1.6; return; }
    c.out = 'chase'; c.wait = 1.4;   // the driver gets out, in his vest
  }
  function stepCars(dt) {
    const on = night();
    if (on && !wasNight) nightNo++;
    wasNight = on;
    if (!centre) centre = X.proj(PELL[0], PELL[1]);
    const inArea = force || Math.hypot(car.x - centre[0], car.z - centre[1]) < PELL_R;
    if (!on || (!force && Math.hypot(car.x - centre[0], car.z - centre[1]) > GONE_R)) { while (cars.length) dropCar(cars[0]); if (!on) knocked = 0; return; }
    if (inArea && cars.length < 2 && placedNight !== nightNo && (retry -= dt) <= 0) { retry = 2; knocked = 0; place(); placed = cars.length; if (cars.length >= 2) placedNight = nightNo; }
    for (const c of [...cars]) {
      c.t += dt;
      if (c.state === 'busy') {
        c.m.rotation.z = 0.03 * Math.sin(c.t * 6.5); c.m.position.y = c.y + 0.02 * Math.abs(Math.sin(c.t * 6.5));
        c.heart.visible = true; c.heart.position.set(c.x, c.y + 2.1 + 0.15 * Math.sin(c.t * 3), c.z); c.heart.scale.setScalar(0.5 + 0.08 * Math.sin(c.t * 6));
        for (let i = 0; i < c.puffs.length; i++) { const p = c.puffs[i], u = (c.t * 0.45 + i / 3) % 1; p.visible = true; p.position.set(c.x + Math.sin(i * 2.1) * 0.5, c.y + 1.5 + u * 1.6, c.z + Math.cos(i * 2.1) * 0.5); p.material.opacity = 0.55 * (1 - u); p.scale.setScalar(0.6 + u * 0.9); }
        continue;
      }
      c.m.rotation.z *= 0.85; c.heart.visible = false; for (const p of c.puffs) p.visible = false;
      if (c.wait > 0) { c.wait -= dt; if (c.wait <= 0 && c.out === 'chase') startChase(c); continue; }
      if (c.out === 'leave' || c.out === 'gone') {   // off in a hurry, down the road
        c.v = Math.min(14, c.v + dt * 5); c.x += Math.sin(c.th) * c.v * dt; c.z += Math.cos(c.th) * c.v * dt; c.y = groundAt(c.x, c.z); c.m.position.set(c.x, c.y, c.z);
        if (c.v > 2 && !c.revved) { c.revved = true; sfx('whoosh', 0.6); }
        if (c.t > 30 || Math.hypot(c.x - car.x, c.z - car.z) > 160) dropCar(c);
      } else if (c.out === 'chase') stepChase(c, dt);
    }
  }
  function startChase(c) {
    const sx = c.x + Math.cos(c.th) * 1.3, sz = c.z - Math.sin(c.th) * 1.3;
    c.chaser = peds.spawnScripted('tuta', sx, sz); c.chaseT = 6;
    if (c.chaser > 0) { const i = peds.info(c.chaser); if (i) shout(i.x, i.y + 1.9, i.z, line(L.chase)); }
    else c.out = 'leave';
  }
  function stepChase(c, dt) {
    const i = peds.info(c.chaser); if (!i) { c.out = 'leave'; return; }
    c.chaseT -= dt;
    if (c.chaseT > 0 && !c.slapped) { peds.walkTo(c.chaser, car.x, car.z, 3.6); return; }
    if (!c.home) {   // back to the car, grumbling, and away
      c.home = true; shout(i.x, i.y + 1.9, i.z, line(L.back));
      peds.walkTo(c.chaser, c.x, c.z, 1.5, () => { peds.remove(c.chaser); c.chaser = 0; c.out = 'leave'; c.wait = 0.5; });
    }
  }
  strikeHooks.push((x, z, fx, fz) => {
    if (!cars.length) return null;
    for (const c of cars) {
      if (c.chaser > 0 && !c.slapped) {   // the man in the vest: a slap and he gives up
        const i = peds.info(c.chaser);
        if (i && Math.hypot(i.x - x, i.z - z) < 2.2 && (i.x - x) * fx + (i.z - z) * fz > 0) { c.slapped = true; c.chaseT = 0; const p = peds.puppet(c.chaser); if (p) { p.lift = 0.6; p.roll = 0.4; setTimeout(() => { p.lift = 0; p.roll = 0; }, 500); } sfx('boing', 0.8); return { x: i.x, y: i.y + 1.3, z: i.z }; }
      }
      if (c.state !== 'busy') continue;
      const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz);
      if (d < 3 && dx * fx + dz * fz > -0.2 * d) { knock(c); return { x: c.x - dx / (d || 1) * 1.1, y: c.y + 1.2, z: c.z - dz / (d || 1) * 1.1 }; }
    }
    return null;
  });

  X.kinds.foot = { tick(dt) { stepPint(dt); stepCars(dt); }, start() {}, update() {}, stop() {} };
  if (dbg) window.__foot = { cars, place: () => { placedNight = -1; place(); } };
}
