// Sciaippi rosanero (a job module of the director, docs/missions-director.md; an encounter at a place, so it never rings: no director.add). The owner's idea of 7 Dec 2026:
// "new mission at Stadio Barbera: find X sciarpe rosanero in giro per la città".
//   1. Ninu râ Curva stands on Piazzale Enrico La Loggia, behind the Curva Nord of the Barbera (an ordinary crowd person, 'tifoso', standing still). Stop in the ring next to him
//      and the card asks; on a yes the hunt starts.
//   2. TEN scarves lie in the streets round the stadium (SPOTS below: Resuttana, Viale Strasburgo, Via della Libertà, Piazza Leoni...), each a pink and black scarf built in code,
//      turning in the air over the road with a pink light column, like the lost food (src/events/event-food.js). The guide leads to the nearest one left (X.seek). Drive through one to pick it up.
//   3. There is no clock: the mission cannot be failed except by leaving the area (the leash) or by quitting. Back at Ninu's ring with at least one scarf, the hunt ends and pays:
//      PER_SCARF each and ALL_BONUS on top when all ten are there. With every scarf found the guide goes back to him by itself.
// Pay (project rule of 5 Dec 2026, about EUR 15 a minute at the game's pace of 8.4 m/s, x1 because it cannot fail): the nearest-first loop from Ninu through the ten and back is 5.9 km
// of road on the nav graph (assets/nav/nav.bin), 11.7 min at 8.4 m/s, about 13 min with the stops: 10 x 15 + 40 = EUR 190.
// The spots are points of the drivable centrelines of assets/nav/nav.bin (classes secondary to residential), snapped from street names round the stadium; the whole loop was
// checked to be connected on that graph (one-ways kept).
// Words: Palermitan DRAFTS for the owner (marked), Italian/English pairs as [it, en].
// Test link: ?debug&sciarpi=1 puts the lapa at Ninu's ring; with &auto the hunt starts 3 s later. window.__missions.X.kinds.sciarpi holds the state.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ICON_COLOR } from '../ui/map-icons.js';
import { esc } from '../core/esc.js';

const COL = ICON_COLOR.sciarpi;
const PINK = '#f29ac0', BLACK = '#151214';
const PER_SCARF = 15, ALL_BONUS = 40;                 // euro, final (not multiplied by PAY_X: the rule of 5 Dec gives final money)
const R_PICK2 = 5 * 5, JOIN_R = 5.5, BUILD_R = 320, COOL = 120, DROP_T = 5;   // metres of a pick-up (the points are on the centreline of roads up to 14 m wide); of Ninu's ring; Ninu stands when this near; seconds before the next hunt; of the result card
const LEASH_R = 1550;                                 // metres from Ninu: the farthest scarf (Via Belgio) is 950 m away as the crow flies, the road between bends out

// Ninu's ring, on Piazzale Enrico La Loggia (a road point of the nav graph, its direction dx, dz)
const GIVER = { x: -1741.7, z: -4238.9, dx: 0.884, dz: -0.468 };
// the scarves: [x, z, place]
const SPOTS = [
  [-1941.4, -3946.5, 'Via Antonino Cassarà'],
  [-2440.5, -4244.8, 'Via Resuttana'],
  [-2548.1, -3837.0, 'Viale Strasburgo'],
  [-2473.3, -3684.9, 'Via Empedocle Restivo'],
  [-1981.1, -3336.0, 'Viale Campania'],
  [-1729.3, -3396.3, 'Viale Croce Rossa'],
  [-1620.6, -3189.2, 'Via della Libertà'],
  [-1565.4, -3438.5, 'Piazza Leoni'],
  [-1654.3, -3782.9, 'Viale del Fante'],
  [-2633.2, -3988.2, 'Via Belgio'],
];

// DRAFT Palermitan lines for the owner
const L = {
  title: ['Sciaippi rosanero', 'Rosanero scarves'],
  who: 'Ninu râ Curva',
  door: { title: ['Sciaippi rosanero', 'Rosanero scarves'], sub: ['Fiàimmati ccà: Ninu avi bisuagnu r’ajutu', 'Stop here: Ninu needs a hand'] },
  ask: ['U ventu si purtò i sciaippi râ Curva! Attruòvali tutti e rieci e puàittali ccà.', 'The wind took the Curva’s scarves! Find all ten and bring them back here.'],
  start: [['Mi vularu i sciaippi râ Curva! Attruòvamilli, ca a Curva un pò stari sienza.', 'My Curva scarves flew away! Find them for me, the Curva can’t do without.'],
          ['Rieci sciaippi, sparsi ppì tutta a zona. Amunì, curri!', 'Ten scarves, all over the area. Come on, go!']],
  find: ['Attruova i sciaippi', 'Find the scarves'],
  back: ['Puàittali a Ninu', 'Take them to Ninu'],
  allFound: [['Tutti rieci! Amunì ô Barbera.', 'All ten! Back to the Barbera.']],
  stopHere: ['Fiàimmati ntô cerchiu', 'Stop in the ring'],
  thanks: [['Forza Palermo! Chisti un si pèrdinu cchiù.', 'Forza Palermo! These won’t get lost again.']],
  thanksSome: [['Nni màncanu, ma vabbè. Grazzi u stissu.', 'Some are missing, but fine. Thanks anyway.']],
  card: { found: ['Sciaippi attruvati', 'Scarves found'], pay: ['Paga', 'Pay'], all: ['Tutti quanti!', 'All of them!'], total: ['Totale', 'Total'] },
  scarf: ['Sciaippa', 'Scarf'],
};

// ---------------------------------------------------------------------------------------------------- the scarf: a merged vertex-coloured strip, held up like at the stadium
// About 1.7 m long and 0.24 m tall before the x1.5 of the food items: a wave along it, pink with black bands, black ends and a fringe hanging at both ends.
function scarfGeo() {
  const P = [], c = new THREE.Color();
  const put = (g, hex) => { g = g.toNonIndexed(); g.deleteAttribute('uv'); c.set(hex); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); P.push(g); };
  const N = 18, LEN = 1.7, H = 0.26, TH = 0.035, dx = LEN / N;
  const band = i => (i < 2 || i >= N - 2) ? BLACK : (i === 5 || i === N - 6) ? BLACK : PINK;   // black ends, a black band in from each end, pink in the middle
  const wave = t => [Math.sin(t * Math.PI * 2) * 0.09, Math.sin(t * Math.PI) * 0.12];          // [z, y] of the strip along its length (t 0..1): a gentle S and a sag like a scarf held by both ends
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1) / N, [z0, y0] = wave(t0), [z1, y1] = wave(t1);
    const g = new THREE.BoxGeometry(Math.hypot(dx, z1 - z0) + 0.004, H, TH);
    g.rotateY(-Math.atan2(z1 - z0, dx)); g.translate(-LEN / 2 + (i + 0.5) * dx, -(y0 + y1) / 2, (z0 + z1) / 2);
    put(g, band(i));
    if (band(i) === PINK) { const s = new THREE.BoxGeometry(Math.hypot(dx, z1 - z0) + 0.004, H * 0.16, TH + 0.01); s.rotateY(-Math.atan2(z1 - z0, dx)); s.translate(-LEN / 2 + (i + 0.5) * dx, -(y0 + y1) / 2, (z0 + z1) / 2); put(s, BLACK); }   // the thin black stripe along the pink middle
  }
  for (const end of [-1, 1]) for (let k = 0; k < 5; k++) {   // the fringe: five threads carrying on from each end, pink and black, spread over the strip's height
    const t = new THREE.BoxGeometry(0.13, 0.022, 0.022), [ze, ye] = wave(end > 0 ? 1 : 0);
    t.translate(end * (LEN / 2 + 0.06), -ye - H / 2 + 0.03 + k * (H - 0.06) / 4, ze);
    put(t, k % 2 ? BLACK : PINK);
  }
  const g = mergeGeometries(P); for (const q of P) q.dispose();
  g.translate(0, 0.9, 0); g.scale(1.5, 1.5, 1.5); return g;
}

export default function setup(X) {
  const { scene, car, T, hud, eur, speed, say, groundAt, pedestrians, params, vehicle } = X;
  if (!X.world) return;                                          // the stadium and the streets round it are in the whole-city tiles
  const tx = a => T(a[0], a[1]);
  const pick = a => a[(Math.random() * a.length) | 0];
  const DBG = params.has('sciarpi');

  // ---- the slot: Ninu's ring, a pin on both maps
  const slot = { id: 'sciarpi:curva', kind: 'sciarpi', sub: 'sciarpi', name: L.title[0], title: L.title[0], x: GIVER.x, z: GIVER.z, dx: GIVER.dx, dz: GIVER.dz, w: 10, callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null, cool: COOL,
    leash: () => ({ a: [GIVER.x, GIVER.z], b: [GIVER.x, GIVER.z], r: LEASH_R }) };
  X.slots.push(slot);
  slot.marker = X.addMarker(GIVER.x, GIVER.z, COL, 5, 'triangle', 'sciarpi');

  // ---- Ninu, on the pavement beside the ring, when the lapa is near
  let ninu = null;   // { x, z, gy, cid }
  function placeNinu() {
    const s = X.sideSpot({ x: GIVER.x, z: GIVER.z, dx: GIVER.dx, dz: GIVER.dz }, 6.5) || { x: GIVER.x - GIVER.dz * 6.5, z: GIVER.z + GIVER.dx * 6.5 };
    const gy = groundAt(s.x, s.z), th = Math.atan2(GIVER.x - s.x, GIVER.z - s.z);
    const cid = pedestrians.spawnScripted('tifoso', s.x, s.z);
    ninu = { x: s.x, z: s.z, gy, cid };
    if (cid >= 0) pedestrians.attachTo(cid, out => { out.x = ninu.x; out.y = ninu.gy; out.z = ninu.z; out.th = th; });
    slot.kerb = { x: s.x, z: s.z };
  }
  function dropNinu() { if (!ninu) return; if (ninu.cid >= 0) { pedestrians.detach?.(ninu.cid); pedestrians.remove?.(ninu.cid); } ninu = null; slot.kerb = null; }
  const head = h => () => ninu ? { x: ninu.x, y: ninu.gy + h, z: ninu.z } : { x: GIVER.x, y: groundAt(GIVER.x, GIVER.z) + h, z: GIVER.z };

  // ---- drawing: one InstancedMesh of scarves and one of light columns, made on the first hunt and kept
  let mesh = null, beams = null;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Matrix4().makeScale(0, 0, 0);
  function makeMeshes() {
    mesh = new THREE.InstancedMesh(scarfGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), SPOTS.length);
    const beamGeo = new THREE.CylinderGeometry(0.3, 0.5, 60, 8, 1, true).translate(0, 30, 0);
    beams = new THREE.InstancedMesh(beamGeo, new THREE.MeshBasicMaterial({ color: PINK, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false }), SPOTS.length);
    mesh.frustumCulled = beams.frustumCulled = false; beams.renderOrder = 5;
    mesh.visible = beams.visible = false;
    scene.add(mesh, beams);
  }
  function draw() {
    for (let i = 0; i < R.items.length; i++) {
      const it = R.items[i];
      if (it.got) { mesh.setMatrixAt(i, _z); beams.setMatrixAt(i, _z); continue; }
      const t = X.now() + it.ph;
      _q.setFromAxisAngle(_up, t * 1.2); _p.set(it.x, it.y + Math.sin(t * 2.2) * 0.15, it.z); _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m);
      _q.identity(); _p.set(it.x, it.y - 0.6, it.z); _m.compose(_p, _q, _s); beams.setMatrixAt(i, _m);
    }
    mesh.instanceMatrix.needsUpdate = true; beams.instanceMatrix.needsUpdate = true;
  }

  // ---- the hunt
  let R = null, ring = null, homeBeacon = null, stopT = 0, clk = 0, dbgT = 0, dbgDone = false, dbgGo = 0;
  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: null, target: null };
  const fmt = t => { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
  function start() {
    if (!mesh) makeMeshes();
    if (!homeBeacon) { homeBeacon = X.makeBeacon(COL, JOIN_R + 1.5, { beam: false }); homeBeacon.set(GIVER.x, GIVER.z); homeBeacon.show(false); }
    ring?.show(false); stopT = 0;
    R = { phase: 'hunt', t: 0, got: 0, items: SPOTS.map(([x, z, where]) => ({ x, z, where, y: groundAt(x, z), ph: Math.random() * 6, got: false, marker: X.addMarker(x, z, PINK, 5, 'diamond') })), pay: 0, bonus: 0, drop: 0, back: false };
    mesh.count = beams.count = R.items.length; mesh.visible = beams.visible = true;
    X.calls.hideBeacon();
    say(tx(pick(L.start)), head(2.0), 0.1);
    X.setPhase('hunt'); X.seek(R.items);   // the way to the nearest one, on the road and on the map (src/events/missions.js seek)
    hud.toast(tx(L.find) + '!', '0 / ' + SPOTS.length);
  }
  function goBack() {   // every scarf found: the way back to Ninu
    R.back = true; X.seek(null); X.guide.to(GIVER.x, GIVER.z);
    say(tx(pick(L.allFound)), X.driverPos, 0.4);
  }
  function collect() {
    for (const it of R.items) {
      if (it.got) continue;
      const dx = it.x - car.x, dz = it.z - car.z;
      if (dx * dx + dz * dz > R_PICK2) continue;
      it.got = true; R.got++;
      if (it.marker) { X.dropMarker(it.marker); it.marker = null; }
      hud.toast('+1  ' + tx(L.scarf), R.got + ' / ' + SPOTS.length + '  ·  ' + it.where);
      for (let k = 0; k < 4; k++) vehicle.puff(it.x + (Math.random() - 0.5), it.y + 0.9, it.z + (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), 0.5);
      if (R.got >= SPOTS.length) goBack();
    }
  }
  function nearest() {
    let b = null, bd = 1e12;
    for (const it of R.items) if (!it.got) { const d = (it.x - car.x) ** 2 + (it.z - car.z) ** 2; if (d < bd) { bd = d; b = it; } }
    return b;
  }
  function finish() {
    R.phase = 'done'; X.setPhase('done'); X.seek(null); X.guide.off(); X.aim(0, 0, false); homeBeacon.show(false);
    for (const it of R.items) if (it.marker) { X.dropMarker(it.marker); it.marker = null; }
    mesh.visible = beams.visible = false;
    const base = R.got * PER_SCARF, bonus = R.got >= SPOTS.length ? ALL_BONUS : 0;
    R.pay = base + bonus; R.bonus = bonus; R.drop = DROP_T;
    X.addFare(R.pay);
    say(tx(pick(bonus ? L.thanks : L.thanksSome)), head(2.0), 0.3);
    hud.result(`<h3>${esc(tx(L.title))}</h3>
      <div class="row"><span>${esc(tx(L.card.found))}</span><span>${R.got} / ${SPOTS.length}</span></div>
      <div class="row"><span>${esc(tx(L.card.pay))}</span><span>${eur(base)}</span></div>
      ${bonus ? `<div class="row"><span>${esc(tx(L.card.all))}</span><span>+ ${eur(bonus)}</span></div>` : ''}
      <div class="row tot"><span>${esc(tx(L.card.total))}</span><span>${eur(R.pay)}</span></div>`, DROP_T);
    hud.burst();
  }

  X.kinds.sciarpi = {
    start,
    update(dt) {
      if (!R) return;
      if (R.phase === 'done') { hud.set({ label: tx(L.title), title: L.who, sub: '', time: '', frac: null, target: null }); X.aim(0, 0, false); if ((R.drop -= dt) <= 0) X.endEvent(true); return; }
      R.t += dt; collect(); draw();
      if ((clk += dt) > 1) { clk = 0; for (const it of R.items) if (!it.got) it.y = groundAt(it.x, it.z); }   // the terrain refines as the tiles stream in
      const dHome = Math.hypot(car.x - GIVER.x, car.z - GIVER.z);
      homeBeacon.show(R.got > 0 && dHome < 260);
      if (R.got > 0 && dHome < JOIN_R + 1.5 && speed() < 2.5) { finish(); return; }   // back with at least one: the hunt ends here (all ten pay the bonus)
      const n = R.back ? null : (X.seekAt() || nearest());
      const tg = n || GIVER; X.aim(tg.x, tg.z, true);
      hudO.label = R.back ? tx(L.back) : tx(L.find);
      hudO.title = tx(L.scarf) + '  ' + R.got + ' / ' + SPOTS.length;
      hudO.sub = R.back ? (dHome < 60 ? tx(L.stopHere) : L.who) : (n ? n.where : '');
      hudO.time = fmt(R.t); hudO.low = false; hudO.frac = R.got / SPOTS.length; hudO.target = tg; hud.set(hudO);
    },
    stop() {
      const r = R; if (!r) return; R = null;
      for (const it of r.items) if (it.marker) X.dropMarker(it.marker);
      if (mesh) mesh.visible = beams.visible = false;
      homeBeacon?.show(false); X.guide.off();
    },
    tick(dt, idle) {
      const ds = Math.hypot(car.x - GIVER.x, car.z - GIVER.z);
      if (!ninu && ds < BUILD_R) { try { placeNinu(); } catch (e) { console.warn('[sciarpi] ninu', e); } }
      else if (ninu && ds > BUILD_R + 80 && !R) dropNinu();
      if (!ring) { ring = X.makeBeacon(COL, JOIN_R, { beam: false }); ring.set(GIVER.x, GIVER.z); ring.show(false); }
      const ok = idle && !R && X.now() >= slot.coolUntil;
      ring.show(ok && ds < 200);
      if (ok && ds < 60) {
        const slow = Math.abs(car.vf) < 2.5 && ds < JOIN_R + 1.5 && X.calls.armed();
        stopT = slow ? stopT + dt : Math.max(0, stopT - dt * 2);
        hud.set({ label: tx(L.title), title: tx(L.door.title), sub: tx(L.door.sub), time: '', frac: stopT / 1.1, target: slot });
        if (stopT >= 1.1) { stopT = 0; X.knock(slot); }
      } else if (!R) stopT = 0;
      if (DBG && !dbgDone && X.game && X.game.state === 'play' && (dbgT += dt) > 1.5) {   // ?debug&sciarpi=1: the lapa goes to Ninu's ring; &auto starts the hunt a few seconds later
        dbgDone = true; dbgGo = 3;
        const put = () => X.vehicle.teleport(GIVER.x - GIVER.dx * 12, GIVER.z - GIVER.dz * 12, Math.atan2(GIVER.dx, GIVER.dz));
        if (X.world) X.world.teleport(GIVER.x, GIVER.z, put); else put();
      }
      if (dbgGo > 0 && (dbgGo -= dt) <= 0 && params.has('auto') && idle && !R) X.start(slot);
    },
    get R() { return R; }, spots: SPOTS, giver: GIVER, slot, lines: L,
  };
}
