// The Tour della Morte (a job module of the director, docs/missions-director.md; an encounter at a place, so it never rings: no director.add). A player's idea: his uncle did it at the
// player's age, and tells him so at the door of his tabaccheria. Words: assets/missions/lines.js TOUR (Palermitan DRAFTS for the owner to correct; the names are lightly changed on purpose).
//   1. Tabaccheria Anzaloni stands in Piazza Olivella on the west side, facing the church of Sant'Ignazio all'Olivella, with zio Fabri at the door (an ordinary crowd person, 'tifoso2', a stout man in a pink shirt with a gold chain, standing
//      still). Stop in the ring in front of it and he throws the challenge: the tour starts and the clock runs.
//   2. Three stops, in this order: the CHIOSCO on Corso dei Mille (a mafalda cu a meusa), the FRIGGITORIA on Piazza Giulio Cesare by the station (a triplo), the GELATERIA CICCIU on Corso dei Mille
//      next to the kiosk (a brioscia cu gelato). Each is a small shopfront like the Manci ones (src/friend-stops.js: a shop front, a counter, an awning, a sign drawn in code, a seller) but drawn as
//      ONE merged vertex-coloured mesh plus ONE merged sign mesh: two draw calls a stand, no per-frame work. A stand is built when the lapa comes within BUILD_R of it and stays (its wall
//      segments cannot be taken out of walls2d again). Stop in the ring of the stop it is your turn for, for EAT_T seconds: you eat, the next one is lit (a ring, a pin, the route).
//   3. The clock is the road length of the whole tour at V_AVG plus a little at each stop; late is a clean failure. At the third stop the tour is won: a card and the pay, a taxi ride of the
//      same length (src/event-fares.js basePay) plus a bonus for the time left, as the Tekkamancia deliveries. There is no way back to zio Fabri: the card carries his word.
// Where things stand (metres of the game's frame, from the whole-city tiles: each against the face of the real building line, the positions along the streets are approximate): PLACES below.
// Test link: ?debug&tour=1 puts the lapa at the tabaccheria's ring, with &auto the tour starts 3 s later.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import { ICON_COLOR } from './map-icons.js';
import MISSION_LINES from '../assets/missions/lines.json';

const { TOUR } = MISSION_LINES;
const { PAY_X } = economyData;
import { esc } from './esc.js';

const COL = ICON_COLOR.tour;
const BUILD_R = 420, ROAD_K = 1.45, V_AVG = 8.4, STOP_T = 15, SLACK = 30;   // metres; straight line to road length; m/s the time is given for; seconds given per stop; seconds on top
const EAT_T = 2.2, RING_R = 7, JOIN_R = 5.5, DROP_T = 6, COOL = 120;          // seconds standing in a ring to eat; metres of a stop's ring; metres of the tabaccheria's; seconds of the card; seconds before the next tour
const pick = a => a[(Math.random() * a.length) | 0];
const fmt = t => { t = Math.max(0, Math.ceil(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

// ---------------------------------------------------------------------------------------------------- the places
// x, z: the middle of the shopfront on the ground; (rx, rz): the unit direction from the shop to the street (local +x of the stand). `front` is how far in front of it the ring is.
//  tab:  Piazza Olivella ("Piazza All'Olivella" in the tiles), the west side of the square, its back to the building line (face found 9.2 m from the road point at -99.7, -546) and its front
//        to the church (the tiles' Chiesa di Sant'Ignazio all'Olivella begins at x -83.6).
//  kiosk, gelato: Corso dei Mille, the west pavement of the carriageway going south-east, 5.1 m from the building line, 10 m apart, at the end of the Corso that is nearer the station
//        (the station building of the tiles stands at 457, 639, 200 m to the south-west).
//  friggi: Piazza Giulio Cesare ("Piazza Julio Cesare" in the OSM data, a 14 m road at 350, 622), against the east face of the building block on the west side of the forecourt.
const PLACES = {
  tab:    { x: -107.1, z: -543.7, rx: 0.956, rz: -0.294, W: 4.8 },
  kiosk:  { x: 664.3,  z: 551.1,  rx: 0.817, rz: -0.577, W: 3.6 },
  friggi: { x: 341.6,  z: 585.2,  rx: 0.983, rz: 0.184,  W: 3.6 },
  gelato: { x: 658.9,  z: 542.3,  rx: 0.817, rz: -0.577, W: 3.8 },
};
const ORDER = ['kiosk', 'friggi', 'gelato'];                  // the tour, in the order of the player's story
const FRONT = 4.2;

// ---------------------------------------------------------------------------------------------------- drawing: merged boxes, cylinders and spheres, one vertex colour each
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
function Kit() {
  const L = [];
  const add = (g, col, x, y, z, o = {}) => {
    g = g.toNonIndexed(); g.deleteAttribute('uv');
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1)));
    const n = g.attributes.position.count, a = new Float32Array(n * 3); _c.set(col); for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g);
  };
  return {
    box: (col, w, h, d, x, y, z, o) => add(new THREE.BoxGeometry(w, h, d), col, x, y, z, o),
    cyl: (col, rt, rb, h, x, y, z, o, seg = 10) => add(new THREE.CylinderGeometry(rt, rb, h, seg), col, x, y, z, o),
    sph: (col, r, x, y, z, o, seg = 8) => add(new THREE.SphereGeometry(r, seg, Math.max(5, seg - 2)), col, x, y, z, o),
    build() { const g = mergeGeometries(L, false); for (const q of L) q.dispose(); L.length = 0; return g; },
  };
}
// the sign canvas, 512 x 256: the name board on top (y 0 to 160), a 96 px square for the blade sign under it (the tabacchi T)
function signTex(board, withT) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = board.bg; g.fillRect(0, 0, 512, 160); g.strokeStyle = board.fg; g.lineWidth = 8; g.strokeRect(8, 8, 496, 144);
  g.fillStyle = board.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (t, px, y) => { let fs = px; g.font = `700 ${fs}px "Arial Narrow", Impact, sans-serif`; while (g.measureText(t).width > 440 && fs > 24) { fs -= 4; g.font = `700 ${fs}px "Arial Narrow", Impact, sans-serif`; } g.fillText(t, 256, y); };
  if (board.b) { fit(board.a, 52, 44); g.fillStyle = board.fg2 || board.fg; fit(board.b, 96, 108); } else fit(board.a, 104, 84);
  if (withT) { g.fillStyle = '#17120f'; g.fillRect(0, 160, 96, 96); g.fillStyle = '#fff'; g.fillRect(14, 174, 68, 14); g.fillRect(40, 174, 16, 66); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// a plane of the sign canvas: uv rectangle (u0, v0)-(u1, v1) in canvas fractions, w x h metres, at a local place and turned by ry
function signPlane(w, h, u0, v0, u1, v1, x, y, z, ry) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  g.applyMatrix4(_m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(1, 1, 1))); return g;
}

// ---------------------------------------------------------------------------------------------------- the four shopfronts (local: +x to the street, z along it, y up)
function shell(K, o) {   // the shop front behind the counter, a plinth, side panels, a counter with a marble top, an awning with a striped valance, two poles
  const W = o.W;
  K.box(o.wall, 0.14, 3.0, W, -1.1, 1.5, 0); K.box(o.plinth, 0.16, 0.9, W, -1.09, 0.45, 0);
  if (o.sides) for (const s of [-1, 1]) K.box(o.wall, 1.3, 2.4, 0.1, -0.45, 1.2, s * (W / 2 - 0.05));
  K.box(o.awn1, 2.9, 0.1, W, 0.4, 2.62, 0);
  const n = Math.floor(W / 0.4); for (let i = 0; i < n; i++) K.box(i % 2 ? o.awn2 : o.awn1, 0.06, 0.34, W / n, 1.84, 2.42, -W / 2 + (i + 0.5) * W / n);
  K.box('#ffe2a8', 0.08, 0.05, W - 0.4, 1.7, 2.3, 0);
  for (const s of [-1, 1]) K.cyl('#26282b', 0.04, 0.04, 2.6, 1.8, 1.3, s * (W / 2 - 0.06), {}, 6);
}
function counter(K, W) { K.box('#6e4a2a', 0.9, 1.0, W - 0.4, 0.25, 0.5, 0); K.box('#f4f0e6', 1.0, 0.06, W - 0.3, 0.28, 1.03, 0); }
const SHOPS = {
  tab(K) {
    const o = { W: 4.8, wall: '#31503f', plinth: '#1f3328', awn1: '#2f6b49', awn2: '#efe2c4' }; shell(K, o);
    K.box('#4a2e1a', 0.2, 2.25, 1.2, -1.0, 1.125, 0); K.box('#14110e', 0.1, 2.05, 1.0, -0.94, 1.03, 0); K.box('#9a9a94', 0.8, 0.15, 1.7, -0.55, 0.075, 0);   // the door in its frame, the dark inside, the step
    for (const s of [-1, 1]) {
      K.box('#3a2a1c', 0.12, 1.5, 1.5, -1.0, 1.5, s * 1.7); K.box('#a9cfd6', 0.08, 1.3, 1.3, -0.94, 1.5, s * 1.7);                                     // a window each side, with its frame
      for (let i = 0; i < 5; i++) K.box(['#c9372c', '#2f5aa8', '#e6d27a', '#f2f0e8', '#3a8f5a'][i], 0.1, 0.16, 0.18, -0.86, 0.98, s * 1.7 + (i - 2) * 0.22);   // packs on the sill
    }
    K.cyl('#26282b', 0.04, 0.04, 3.6, 1.9, 1.8, 2.45, {}, 6);                                                                                              // the pole of the T sign
  },
  kiosk(K) {
    const o = { W: 3.6, wall: '#e9e1cc', plinth: '#2f5f9e', awn1: '#2f5f9e', awn2: '#f2f0e8', sides: true }; shell(K, o); counter(K, o.W);
    for (let i = 0; i < 5; i++) K.sph('#b8793a', 0.17, 0.12, 1.14, -1.3 + i * 0.36, { sy: 0.62 });                                                   // the round mafalde in a row
    K.box('#d8c9a0', 0.4, 0.04, 2.0, 0.12, 1.07, -0.5);
    K.cyl('#8a8d92', 0.27, 0.25, 0.42, 0.2, 1.27, 1.2); K.cyl('#a9acb0', 0.28, 0.28, 0.04, 0.2, 1.5, 1.2); K.box('#6e4a2a', 0.05, 0.05, 0.7, 0.2, 1.62, 1.55, { rx: 0.5 });   // the pot of meusa, its lid and a ladle
    K.sph('#f0d84a', 0.1, 0.5, 1.12, 0.6, { sy: 0.7 });                                                                                                   // a lemon
  },
  friggi(K) {
    const o = { W: 3.6, wall: '#e8c070', plinth: '#8c3b1f', awn1: '#d9692a', awn2: '#f6ead0', sides: true }; shell(K, o); counter(K, o.W);
    K.box('#2a2a2c', 0.8, 0.25, 1.3, 0.15, 1.2, -0.95); K.box('#e0a43a', 0.7, 0.03, 1.2, 0.15, 1.34, -0.95);                                           // the vat and the oil
    for (let l = 0; l < 6; l++) K.box(l % 2 ? '#e8b648' : '#d99b2e', 0.3, 0.05, 0.24, 0.2, 1.1 + l * 0.055, 0.9, { ry: l * 0.15 });                        // a tower of panelle
    for (let i = 0; i < 5; i++) K.cyl('#c98a2a', 0.07, 0.07, 0.26, 0.55, 1.12, 0.1 + i * 0.17, { rx: Math.PI / 2 }, 8);                                  // crocche, lying in a row
    K.box('#f6ead0', 0.3, 0.02, 0.5, 0.6, 1.07, 0.1);
  },
  gelato(K) {
    const o = { W: 3.8, wall: '#f4d6df', plinth: '#7a3d5a', awn1: '#d96b8e', awn2: '#fbf3e6', sides: true }; shell(K, o); counter(K, o.W);
    K.box('#cfe6ea', 0.7, 0.34, 3.3, 0.1, 1.23, 0); K.box('#9bb8be', 0.72, 0.04, 3.32, 0.1, 1.42, 0);                                                  // the display case
    ['#9cc77a', '#e8627c', '#f0e06a', '#5a3a28', '#f3e9d0', '#c47ad6', '#7ec8d9'].forEach((c, i) => { K.cyl(c, 0.2, 0.18, 0.12, 0.1, 1.49, -1.35 + i * 0.45); K.sph(c, 0.13, 0.1, 1.56, -1.35 + i * 0.45, { sy: 0.8 }, 6); });   // the tubs and a scoop on each
    K.cyl('#d9a45a', 0.3, 0.02, 0.8, 1.4, 3.55, 0, {}, 8); K.sph('#e8627c', 0.31, 1.4, 4.05, 0, {}, 8); K.sph('#f3e9d0', 0.25, 1.4, 4.4, 0, {}, 8);        // an ice cream cone over the sign
  },
};
const BOARDS = {
  tab:    { a: 'TABACCHERIA', b: 'ANZALONI', bg: '#1f3328', fg: '#f3ead2', fg2: '#f0c850', w: 3.8, h: 0.95 },
  kiosk:  { a: 'CHIOSCO', bg: '#f3ead2', fg: '#2f5f9e', w: 3.0, h: 0.66 },
  friggi: { a: 'FRIGGITORIA', bg: '#f6ead0', fg: '#b8431a', w: 3.0, h: 0.66 },
  gelato: { a: 'GELATERIA', b: 'CICCIU', bg: '#fbf3e6', fg: '#a8325a', fg2: '#a8325a', w: 3.3, h: 0.85 },
};

export default function setup(X) {
  const { scene, car, T, hud, eur, speed, say, groundAt, pedestrians, params } = X;
  if (!X.world) return;                                          // the stands are in the whole-city tiles
  const tx = a => T(a[0], a[1]);
  const DBG = params.has('tour');
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  let ringTab = null, beacon = null;

  // ---- the places: a record each, the group is made when the lapa is near
  const P = {}; for (const id in PLACES) {
    const o = PLACES[id], th = Math.atan2(o.rx, o.rz) - Math.PI / 2, cs = Math.cos(th), sn = Math.sin(th);
    P[id] = { id, ...o, th, wl: (a, b) => [o.x + a * cs + b * sn, o.z - a * sn + b * cs], sx: o.x + o.rx * FRONT, sz: o.z + o.rz * FRONT, gy: 0, built: false, g: null, cid: -1, sign: null };
  }
  const PL = Object.values(P), L = TOUR.stops;   // PL: the places as an array, for the loops that run every frame
  const head = (s, h) => () => ({ x: s.x, y: s.gy + h, z: s.z });

  function build(s) {
    s.built = true; s.gy = groundAt(s.x, s.z);
    const g = new THREE.Group(); g.position.set(s.x, s.gy, s.z); g.rotation.y = s.th; scene.add(g); s.g = g;
    const K = Kit(); SHOPS[s.id](K);
    const body = new THREE.Mesh(K.build(), mat); body.receiveShadow = true; g.add(body);
    const bd = BOARDS[s.id], tex = signTex(bd, s.id === 'tab'), pl = [signPlane(bd.w, bd.h, 0, 0.375, 1, 1, 1.88, 2.95 + (bd.h - 0.66) * 0.4, 0, Math.PI / 2)];
    if (s.id === 'tab') pl.push(signPlane(0.9, 0.9, 0, 0, 0.1875, 0.375, 1.9, 3.35, 2.46, 0), signPlane(0.9, 0.9, 0.1875, 0, 0, 0.375, 1.9, 3.35, 2.44, Math.PI));   // the T, one board each way so it never reads backwards
    const sg = mergeGeometries(pl, false); for (const q of pl) q.dispose();
    s.sign = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); g.add(s.sign);
    // the seller (or zio Fabri at the door), pinned in place facing the street
    const [vx, vz] = s.id === 'tab' ? s.wl(-0.55, 0.1) : s.wl(-0.55, 0);
    s.cid = pedestrians.spawnScripted(s.id === 'tab' ? 'tifoso2' : s.id === 'kiosk' ? 'vendor' : s.id === 'friggi' ? 'pescivendolo' : 'cameriere', vx, vz);
    if (s.cid >= 0) pedestrians.attachTo(s.cid, out => { out.x = vx; out.y = s.gy; out.z = vz; out.th = Math.atan2(s.rx, s.rz); });
    const W = s.W / 2 + 0.1, c = [s.wl(-1.2, -W), s.wl(1.2, -W), s.wl(1.2, W), s.wl(-1.2, W)];   // the stand is solid (the same 2D walls as the Manci ones)
    for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; X.walls2d.addSeg([a[0], a[1], b[0], b[1]], a[0], a[1], b[0], b[1]); }
  }

  // ---- the slot: the tabaccheria's ring, a pin on both maps
  const A = P.tab, slot = { id: 'tour:morte', kind: 'tour', sub: 'tour', name: TOUR.title[0], title: TOUR.title[0], x: A.sx, z: A.sz, dx: -A.rx, dz: -A.rz, w: 10, callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null, cool: COOL,
    leash: () => { const g = P.gelato; return { a: [A.sx, A.sz], b: [g.sx, g.sz], r: leashR }; } };
  let leashR = 900;
  X.slots.push(slot);
  slot.marker = X.addMarker(A.sx, A.sz, COL, 5, 'triangle', 'tour');

  // ---- the tour
  let R = null, stopT = 0, clk = 0, dbgT = 0, dbgDone = false, dbgGo = 0;
  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: null, target: null, ledger: null };
  const target = { x: 0, z: 0 };
  const quote = len => Math.round((4 + len / 110) * PAY_X * 2) / 2;
  function goTo(i) {   // the stop `i` is next: its ring, its pin, the way
    const s = P[ORDER[i]]; R.i = i; R.hold = 0; R.said = false;
    beacon.set(s.sx, s.sz); beacon.show(true);
    if (R.marker) X.dropMarker(R.marker); R.marker = X.addMarker(s.sx, s.sz, COL, 8, 'target');
    X.guide.to(s.sx, s.sz); X.setPhase('tour');
    hud.toast(tx(L[i].item), (i + 1) + ' / ' + ORDER.length + '  ·  ' + tx(L[i].name));
  }
  function start() {
    if (!beacon) { beacon = X.makeBeacon(COL, RING_R + 1.5, { beam: false }); beacon.show(false); }
    ringTab.show(false); stopT = 0;
    let len = 0, px = A.sx, pz = A.sz; for (const id of ORDER) { len += Math.hypot(P[id].sx - px, P[id].sz - pz) * ROAD_K; px = P[id].sx; pz = P[id].sz; }
    const limit = Math.round((len / V_AVG + STOP_T * ORDER.length + SLACK) / 10) * 10, g = P.gelato;
    leashR = 350 + Math.max(...ORDER.map(id => { const s = P[id], dx = g.sx - A.sx, dz = g.sz - A.sz, t = Math.max(0, Math.min(1, ((s.sx - A.sx) * dx + (s.sz - A.sz) * dz) / (dx * dx + dz * dz))); return Math.hypot(s.sx - A.sx - dx * t, s.sz - A.sz - dz * t); }));
    R = { phase: 'tour', i: 0, hold: 0, said: false, len, limit, left: limit, t: 0, base: quote(len), marker: null, total: 0, bonus: 0, ok: false, drop: 0 };
    X.calls.hideBeacon();
    say(tx(pick(TOUR.challenge)), head(A, 2.0), 0.1);
    hud.toast(tx(TOUR.title), fmt(limit));
    goTo(0);
  }
  function eat() {
    const s = P[ORDER[R.i]], l = L[R.i];
    say(tx(pick(l.serve)), head(s, 1.95), 0); say(tx(l.driver), X.driverPos, 1.4);
    if (R.i === ORDER.length - 1) { win(); return; }
    goTo(R.i + 1);
  }
  function finish() {
    beacon.show(false); X.guide.off(); X.aim(0, 0, false); if (R.marker) { X.dropMarker(R.marker); R.marker = null; }
  }
  function win() {
    R.phase = 'done'; R.ok = true; finish(); X.setPhase('done');
    R.bonus = Math.round(R.base * 0.9 * Math.max(0, R.left / R.limit) * 2) / 2; R.total = R.base + R.bonus; R.drop = DROP_T; X.addFare(R.total);
    say(tx(pick(TOUR.win)), head(A, 2.0), 3.5);
    hud.result(`<h3>${esc(tx(TOUR.title))}</h3>
      <div class="row"><span>${esc(tx(TOUR.card.time))}</span><span>${fmt(R.t)}</span></div>
      <div class="row"><span>${esc(tx(TOUR.card.base))}</span><span>${eur(R.base)}</span></div>
      <div class="row"><span>${esc(tx(TOUR.card.bonus))}</span><span>+ ${eur(R.bonus)}</span></div>
      <div class="row tot"><span>${esc(tx(TOUR.card.total))}</span><span>${eur(R.total)}</span></div>
      <div class="row"><span><i>${esc(tx(TOUR.card.zio))}</i></span></div>`, DROP_T);
    hud.burst();
  }
  function lose() {
    R.phase = 'done'; R.ok = false; finish(); X.setPhase('done'); R.drop = 4.5;
    say(tx(pick(TOUR.fail)), X.driverPos, 0.2);
    hud.result(`<h3>${esc(tx(TOUR.card.failTitle))}</h3><div class="row"><span>${esc(tx(TOUR.card.stops))}</span><span>${R.i} / ${ORDER.length}</span></div>
      <div class="row tot"><span>${esc(tx(TOUR.card.noPay))}</span><span></span></div><div class="row"><span><i>${esc(tx(TOUR.card.zioFail))}</i></span></div>`, 4.5, 'fail');
  }
  X.kinds.tour = {
    start,
    update(dt) {
      if (!R) return;
      if (R.phase === 'done') { hud.set({ label: tx(TOUR.title), title: '', sub: '', time: '', frac: null, target: null }); X.aim(0, 0, false); if ((R.drop -= dt) <= 0) X.endEvent(R.ok); return; }
      R.t += dt; R.left -= dt;
      if (R.left <= 0) { lose(); return; }
      const s = P[ORDER[R.i]], d = Math.hypot(car.x - s.sx, car.z - s.sz), near = d < RING_R && speed() < 2.2;
      if (!R.said && d < 45) { R.said = true; say(tx(pick(L[R.i].arrive)), head(s, 1.95), 0); }
      R.hold = near ? R.hold + dt : Math.max(0, R.hold - dt * 2);
      target.x = s.sx; target.z = s.sz; X.aim(s.sx, s.sz, true);
      hudO.label = tx(TOUR.title); hudO.title = (R.i + 1) + ' / ' + ORDER.length + '  ' + tx(L[R.i].name);
      hudO.sub = R.hold > 0.1 ? tx(TOUR.eating) : d < 60 ? tx(TOUR.stopHere) : tx(L[R.i].item);
      hudO.time = fmt(R.left); hudO.low = R.left < 30; hudO.frac = R.left / R.limit; hudO.target = target; hud.set(hudO);
      if (R.hold >= EAT_T) eat();
    },
    stop() {
      const r = R; if (!r) return; R = null;
      if (beacon) beacon.show(false); if (r.marker) X.dropMarker(r.marker); X.guide.off();
    },
    tick(dt, idle) {
      clk += dt;
      for (let i = 0; i < PL.length; i++) { const s = PL[i]; if (!s.built && Math.hypot(car.x - s.x, car.z - s.z) < BUILD_R) { try { build(s); } catch (e) { console.warn('[tour] build', s.id, e); } } }
      if (clk > 1) { clk = 0; for (let i = 0; i < PL.length; i++) { const s = PL[i]; if (s.built) { const gy = groundAt(s.x, s.z); if (Math.abs(gy - s.gy) > 0.25) { s.gy = gy; s.g.position.y = gy; } } } }   // the terrain refines as tiles stream in
      if (!ringTab) { ringTab = X.makeBeacon(COL, JOIN_R, { beam: false }); ringTab.set(A.sx, A.sz); ringTab.show(false); }
      const ds = Math.hypot(car.x - A.sx, car.z - A.sz), ok = idle && !R && X.now() >= slot.coolUntil;
      ringTab.show(ok && ds < 200 && P.tab.built);
      if (ok && ds < 60 && P.tab.built) {
        const slow = Math.abs(car.vf) < 2.5 && ds < JOIN_R + 1.5 && X.calls.armed();
        stopT = slow ? stopT + dt : Math.max(0, stopT - dt * 2);
        hud.set({ label: tx(TOUR.title), title: tx(TOUR.door.title), sub: tx(TOUR.door.sub), time: '', frac: stopT / 1.1, target: slot });
        if (stopT >= 1.1) { stopT = 0; X.start(slot); }
      } else if (!R) stopT = 0;
      if (DBG && !dbgDone && X.game && X.game.state === 'play' && (dbgT += dt) > 1.5) {   // ?debug&tour=1: the lapa goes to the ring in front of the tabaccheria; &auto starts the tour a few seconds later
        dbgDone = true; dbgGo = 3;
        const put = () => X.vehicle.teleport(A.sx, A.sz, Math.atan2(-A.rx, -A.rz));
        if (X.world) X.world.teleport(A.sx, A.sz, put); else put();
      }
      if (dbgGo > 0 && (dbgGo -= dt) <= 0 && params.has('auto') && idle && !R) X.start(slot);
    },
    get R() { return R; }, places: P, order: ORDER, slot,
  };
}
