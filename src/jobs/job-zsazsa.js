// "Palermo perduta: Zsa Zsa, 2010": the first episode of a series where a place of Palermo that has closed opens again, as it was, for one mission (docs/missions-director.md).
// The place is Zsa Zsa Mon Amour (formerly Noctis), a live-music club at Via Filippo Angelitti 32, at Piazza Campolo (Malaspina), open from 1990 to 2018; today the space is closed (it reopened as
// a cultural venue, Re Mida). The listing's point is 38.12935 N, 13.33656 E, inside the baked building w279176138 (world/tiles/-5_-4.json), a low one-storey block (3.3 m) behind a wall. Via Filippo
// Angelitti is not in our map data, so the front is the side of that block that faces a road: its south edge, FRONT_A to FRONT_B, 5 m from an unnamed residential road. The owner chose the year
// (2010), no time machine (the closed club simply opens) and the guitar for the battle of the bands.
//   call: evening or night only (X.isNight(), src/core/night-hours.js), once per in-game night (it counts from the moment the call is answered), and only while the lapa is within CLUB_NEAR of the club.
//     A guitarist rings: his band plays tonight at the battle of the bands and his guitar is across town. The pick-up is a street near the lapa that is MIN_D to MAX_D (straight) from the club,
//     found on the traffic graph as src/jobs/job-sound.js does; his bandmate waits on the kerb with it (once the call is answered).
//   pick-up: the guitar case goes on the lapa (one small merged mesh with vertex colours, built when the job starts and thrown away when it ends, as the delivery's parcel), the clock starts,
//     the guide leads to the club, the ring is on the road at its front: stop in it.
//   the guitar is fragile: a hard knock (a sudden loss of speed, as src/jobs/job-sound.js and src/events/event-rave.js detect it) takes some of its condition and shows a toast. Not a failure by itself.
//   the building is always in the city: its front (canopy, render, brick, shutters, railing, the number, the pole and the sign's dark panel) is built when the two tiles it stands on reach full detail
//     (world.onTile) and goes with them (build / unbuild below); nothing of it is added per frame. Only the sign is off when no job runs.
//   the club opens: while the job runs and the lapa is within DRESS_R of the club, it is dressed (built then, removed when the lapa goes DRESS_R + DRESS_OUT away or the job ends): the lit sign (it replaces
//     the dark panel), a poster of the battle by the door, the door lit, a spill of light on the ground, all ONE mesh with ONE canvas atlas (one draw call, unlit), a queue of scripted pedestrians outside, and a
//     muffled crowd from inside (the market's recording, src/audio/city-audio.js, through a low-pass, plus a synthesised thump: nothing new is added). Nothing of it exists when the job is not running.
//   pay: the delivery's: base = a taxi ride of the length (len = straight line x ROAD_K) and a bonus for the time left, times the guitar's condition (never below GUITAR_FLOOR of it).
//     Late is a clean failure: the band plays without a guitar, no pay.
// Everything you may want to change is in the first block below. Test link: ?debug&play&p2p=off&time=22&call=zsazsa&at=x,z (any hour from 19 to 4: &time=22 freezes the clock at night);
// window.__zsazsa (debug only) has { slot, club, find(), front(), run, dressed, used, sound, crowdLoaded, offer() }.
// Words are [italian, english] pairs. The Palermitan below is a DRAFT for the owner (Cademia spelling, assets/ORTOGRAFIA.md): it was written by us, not corrected by him. Where a line is the
// owner's own from src/jobs/job-delivery.js (passed by him on 22 Nov 2026) it is marked.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paintMrPrince } from './mr-prince.js';
import { PAY_X } from '../progress/economy.js';
import { JOBS, KIND_COLOR } from '../events/event-calls.js';
import { getRadio } from '../audio/radio.js';
import { esc } from '../core/esc.js';
import { assetUrl } from '../core/asset-url.js';

// ---- the settings
const YEAR = 2010;
const COL = '#ff3d9a';                              // the neon pink: the call card, the beam, the ring
const CLUB = { name: 'Zsa Zsa Mon Amour', lat: 38.12935, lon: 13.33656 };
const FRONT_A = [-2158.1, -1503.8], FRONT_B = [-2181.0, -1498.2];   // the front wall of w279176138 (its south edge), baked metres; the outward normal is the side the road is on
const SIGN_U = 1.5, POSTER_U = -2.0, DOOR_U = -4.6, FRONT_OFF = 0.3;  // metres along the front from its middle (positive towards FRONT_B): the sign, the poster, the door
const QUEUE_N = 7, QUEUE_GAP = 0.82, QUEUE_OFF = 2.3;   // people in the queue (and one bouncer by the door), the gap between them along the wall, how far from the wall they stand
const CLUB_NEAR = 3200;                             // the call rings only when the lapa is this close (m) to the club
const MIN_D = 1200, MAX_D = 2600;                   // straight metres from the pick-up to the club
const NEAR = 180, FAR = 420;                        // metres from the lapa to the pick-up
const ROAD_K = 1.45, V_AVG = 8.4, SLACK = 25;       // straight line to road length; the average speed the time is given for; seconds on top (the delivery's)
const CASE_DZ = 0, CASE_DY = 0.95;                  // where the case lies from the first seat: metres back and up, so that it rides on top of the tarp (inside it, it would not be seen)
const LOAD_T = 1.3, DROP_T = 4;                     // seconds at the kerb before the clock; seconds of the result card
const DRESS_R = 300, DRESS_OUT = 60;                // the club is dressed within this distance (m) and undressed this much farther
const KNOCK_DV = 6, KNOCK_COST = 1.2, KNOCK_MAX = 10;   // a knock: a loss of speed of at least this (m/s); condition lost per m/s; at most per knock (percent)
const GUITAR_FLOOR = 0.25;                          // the share of the pay that a wrecked guitar still brings
const BANDMATES = ['metal_long', 'metal_leather', 'metal_vest', 'metal_bald'];   // the look of the bandmate on the kerb (the metal cast of assets/peds/sprites.js)
const CROWD = ['metal_f', 'metal_f2', 'metal_long', 'metal_leather', 'nightgirl', 'nightboy', 'glam1', 'glam2', 'nightgirl2', 'metal_vest', 'hooded', 'nightboy2'];   // the queue
const CLIP = assetUrl('audio/mercato.m4a');   // the market's voices (CC0, assets/CREDITS.md), muffled: a crowd behind a wall

// ---- the words (DRAFT Palermitan for the owner, see the top)
const CARD = [   // the guitarist on the call card
  ['Stasira sunamu ô Zsa Zsa, â battagghia ri banni, e a chitarra mi a scurdai. U me cumpagnu t’aspiatta ccà cu iḍḍa. Mi ci a puàitti?', 'Tonight we play the battle of the bands at the Zsa Zsa and I forgot my guitar. My bandmate is waiting for you here with it. Can you bring it to me?'],
  ['Aiutu! Ntra picca nni tocca ô Zsa Zsa, â battagghia ri banni, e a me chitarra è ancora ccà. Pìgghiala e puàittamilla, curri!', 'Help! We are on soon at the Zsa Zsa, at the battle of the bands, and my guitar is still over there. Pick it up and bring it to me, run!'],
];
const SHOUT = [   // the bandmate on the kerb, once the call is answered
  ['Sì tu ca vai ô Zsa Zsa? Ccà c’è a chitarra!', 'Are you the one going to the Zsa Zsa? Here is the guitar!'],
  ['Lapa! Ccà! A chitarra râ banna!', 'Lapa! Here! The band’s guitar!'],
];
const HAND = [['Araciu câ chitarra, ca è dilicata! Nni viremu ô Zsa Zsa!', 'Easy with the guitar, it is delicate! See you at the Zsa Zsa!']];   // the bandmate when the case goes on
const HIT = [['Crac! A chitarra!', 'Crack! The guitar!'], ['Ahia, u manicu!', 'Ouch, the neck!'], ['Attientu, ca si stuna!', 'Careful, it will go out of tune!']];   // a knock
const L = {
  tag: ['Palermu pirduta', 'Palermo perduta'], label: ['Palermu pirduta: Zsa Zsa, 2010', 'Palermo perduta: Zsa Zsa, 2010'], guitar: ['Chitarra', 'Guitar'],
  loaded: ['Chitarra carricata!', 'Guitar loaded!'], era: ['Palermu, ' + YEAR, 'Palermo, ' + YEAR], eraSub: ['Mr Prince t’aspetta â porta dû Zsa Zsa!', 'Mr Prince is waiting at the Zsa Zsa entrance!'],
  late: ['Truappu taiddu!', 'Too late!'],   // the owner's (src/jobs/job-delivery.js)
  lateSub: ['A banna sunò sienza chitarra', 'The band played without a guitar'], note: ['cchiù u bonus pû tiempu', 'plus a time bonus'],   // note: the owner's (src/jobs/job-delivery.js)
  base: ['Cunsigna', 'Delivery'], bonus: ['Bonus pû tiempu', 'Time bonus'], total: ['Tutali', 'Total'],   // the owner's (src/jobs/job-delivery.js)
  who: ['U chitarrista', 'The guitarist'],
};
const pick = a => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// the case: a black guitar case with latches, a handle and a few stickers, one geometry with vertex colours (the delivery's parcel, src/jobs/job-delivery.js)
function caseGeo() {
  const part = (w, h, d, x, y, z, hex) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(); g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
  };
  return mergeGeometries([
    part(0.62, 0.17, 0.46, -0.28, 0.085, 0, '#34363f'), part(0.56, 0.15, 0.22, 0.31, 0.075, 0, '#34363f'),   // the body and the neck end (dark grey: the unlit material shows black as a hole at night)
    part(0.64, 0.03, 0.48, -0.28, 0.17, 0, '#4a4d59'), part(0.58, 0.03, 0.24, 0.31, 0.15, 0, '#4a4d59'),   // the lid
    part(0.2, 0.06, 0.05, -0.28, 0.1, 0.25, '#8a6338'),                                                    // the handle
    part(0.06, 0.06, 0.04, -0.4, 0.1, -0.24, '#d6d9df'), part(0.06, 0.06, 0.04, -0.16, 0.1, -0.24, '#d6d9df'),   // the latches
    part(0.17, 0.03, 0.11, -0.4, 0.2, 0.1, '#ff3d9a'), part(0.12, 0.03, 0.12, -0.2, 0.2, -0.1, '#2ee6d6'), part(0.17, 0.03, 0.09, -0.12, 0.2, 0.12, '#ffd23a'),   // stickers
    part(0.1, 0.03, 0.13, 0.25, 0.18, 0.0, '#f2f2f2'), part(0.13, 0.03, 0.08, 0.4, 0.18, -0.04, '#e0302a'), part(0.09, 0.03, 0.09, -0.52, 0.2, -0.08, '#7a5cff'),
  ]);
}

// the dressing's canvas atlas (1024 x 1024): the sign (0,0 to 1024,384), the poster (0,384 to 384,1024), the door (384,384 to 640,1024), the spill of light (640,384 to 1024,768)
const FONT = '"Racing Sans One","Barlow Condensed",Impact,sans-serif';
function atlas() {   // the job's: the lit sign, the poster, the door, the spill
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  const glow = (col, blur, fn) => { g.save(); g.shadowColor = col; g.shadowBlur = blur; fn(); g.restore(); };
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  // the sign: a dark panel in a neon frame, ZSA ZSA in pink and MON AMOUR in cyan
  glow('#ff3d9a', 70, () => { g.fillStyle = '#12061a'; rr(64, 64, 896, 256, 26); g.fill(); });
  g.fillStyle = '#12061a'; rr(64, 64, 896, 256, 26); g.fill();
  glow('#ff3d9a', 26, () => { g.strokeStyle = '#ff6fb8'; g.lineWidth = 7; rr(80, 80, 864, 224, 18); g.stroke(); });
  glow('#ff3d9a', 34, () => { g.font = '134px ' + FONT; g.fillStyle = '#ffd6ec'; g.fillText('ZSA ZSA', 512, 205); });
  glow('#19e6e0', 28, () => { g.font = '76px ' + FONT; g.fillStyle = '#c9fffb'; g.fillText('MON AMOUR', 512, 285); });
  // the poster: black and red, paper
  g.fillStyle = '#1c1a1a'; g.fillRect(8, 392, 368, 624);
  g.fillStyle = '#b5241c'; g.fillRect(8, 392, 368, 150); g.fillRect(8, 880, 368, 136);
  g.fillStyle = '#efe6d2'; g.font = '66px ' + FONT; g.fillText('BATTAGLIA', 192, 480); g.font = '54px ' + FONT; g.fillText('DELLE BAND', 192, 530);
  g.fillStyle = '#ffd23a'; g.font = '212px ' + FONT; g.fillText(String(YEAR), 192, 780);
  g.fillStyle = '#efe6d2'; g.font = '46px ' + FONT; g.fillText('ZSA ZSA', 192, 940); g.font = '32px ' + FONT; g.fillText('MON AMOUR', 192, 984);
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.strokeRect(8, 392, 368, 624);
  // the door: warm light round it, the lit leaf, a dark frame
  g.save(); g.beginPath(); g.rect(384, 384, 256, 640); g.clip(); g.translate(512, 700); g.scale(0.5, 1);   // an ellipse that has faded out before the edge of its rectangle
  const dg = g.createRadialGradient(0, 0, 10, 0, 0, 300); dg.addColorStop(0, 'rgba(255,176,70,.8)'); dg.addColorStop(0.5, 'rgba(255,160,60,.35)'); dg.addColorStop(1, 'rgba(255,150,40,0)');
  g.fillStyle = dg; g.fillRect(-300, -320, 600, 640); g.restore();
  g.fillStyle = '#20120c'; g.fillRect(408, 636, 208, 388);
  const lg = g.createLinearGradient(0, 650, 0, 1024); lg.addColorStop(0, '#fff0b8'); lg.addColorStop(1, '#ff9d3c'); g.fillStyle = lg; g.fillRect(420, 650, 184, 374);
  g.fillStyle = '#2a1810'; g.fillRect(508, 650, 8, 374);
  g.fillStyle = '#fff4d0'; g.fillRect(470, 616, 84, 14);   // the lamp over it
  // the spill on the ground
  const sg = g.createRadialGradient(832, 576, 4, 832, 576, 190); sg.addColorStop(0, 'rgba(255,170,80,.62)'); sg.addColorStop(.55, 'rgba(255,90,170,.22)'); sg.addColorStop(1, 'rgba(255,90,170,0)');
  g.fillStyle = sg; g.fillRect(640, 384, 384, 384);
  paintMrPrince(g);
  return c;
}
// the permanent atlas (1024 x 512): the sign switched off (the same dark panel, the tubes unlit, no glow), the number plate at (0,384 to 256,512)
function atlasOff() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const rr = (x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#12061a'; rr(64, 64, 896, 256, 26); g.fill();
  g.strokeStyle = '#3b2a44'; g.lineWidth = 7; rr(80, 80, 864, 224, 18); g.stroke();
  g.font = '134px ' + FONT; g.fillStyle = '#4a3550'; g.fillText('ZSA ZSA', 512, 205);
  g.font = '76px ' + FONT; g.fillStyle = '#3d4a52'; g.fillText('MON AMOUR', 512, 285);
  g.fillStyle = '#c9c9c0'; g.fillRect(0, 384, 256, 128); g.strokeStyle = '#222'; g.lineWidth = 10; g.strokeRect(5, 389, 246, 118);
  g.fillStyle = '#16161a'; g.font = '104px ' + FONT; g.fillText('30', 128, 478);
  return c;
}


// the real front (street photos of the place, owner's of 11 Dec 2026): the club is the corner ground floor of a tower block. One wide pale concrete canopy (a slab with a sloping soffit) wraps the front and the east flank,
// under it salmon render, dark brick piers and a band of barred windows, grey roller shutters, black steel doors, a white railing on a low plinth along the pavement and round the corner, the number 30 and a street-sign pole.
// All of it is boxes and prisms in one merged lit mesh (vertex colours, one draw call) plus one alpha-tested bar texture for the railing and the window grilles (a second draw call), built with the tiles it stands on (build) and thrown away with them.
const CANOPY_Y = [3.08, 3.62, 4.95], OVER = 1.5;   // the slab: the soffit's low edge, its high edge at the wall, the top; how far it overhangs
const RAIL_N = 1.5;                                  // the railing's distance from the wall
const COLS = { render: '#e58d5e', brick: '#54403a', conc: '#c4bcab', soffit: '#aaa292', shutter: '#868a8e', steel: '#2a2a2f', plinth: '#8d8070', cap: '#a85b3c', rail: '#eceae2', pole: '#80848a', blue: '#2447a8', duct: '#7b7468', dark: '#141214' };
function frontParts(HL, DEPTH, at, U, N) {
  const th = Math.atan2(-U[1], U[0]), parts = [], bars = [];
  const paint = (g, hex) => { const c = new THREE.Color(hex), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c.r; a[i + 1] = c.g; a[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const flat = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; };
  const box = (u0, u1, n0, n1, y0, y1, hex) => {   // u along the front, n out of it, y up (above the pavement)
    const g = flat(new THREE.BoxGeometry(u1 - u0, y1 - y0, n1 - n0)).rotateY(th), p = at((u0 + u1) / 2, (n0 + n1) / 2); g.translate(p[0], (y0 + y1) / 2, p[1]); parts.push(paint(g, hex));
  };
  // a prism: a convex profile [[s, y]...] (counter-clockwise, edge i runs from point i to i + 1) extruded from t0 to t1; along 'u' the profile's s is n, along 'n' it is u; one colour for each edge, then the end caps
  const prism = (prof, t0, t1, along, edgeCols, capCol) => {
    const w = (s, t, y) => { const p = along === 'u' ? at(t, s) : at(s, t); return [p[0], y, p[1]]; }, P = [], C = [], k = prof.length;
    const tri = (a, b, c, hex) => { P.push(...a, ...b, ...c); const o = new THREE.Color(hex); for (let i = 0; i < 3; i++) C.push(o.r, o.g, o.b); };
    for (let i = 0; i < k; i++) { const a = prof[i], b = prof[(i + 1) % k]; tri(w(a[0], t0, a[1]), w(b[0], t0, b[1]), w(b[0], t1, b[1]), edgeCols[i]); tri(w(a[0], t0, a[1]), w(b[0], t1, b[1]), w(a[0], t1, a[1]), edgeCols[i]); }
    for (let i = 1; i < k - 1; i++) { tri(w(prof[0][0], t0, prof[0][1]), w(prof[i][0], t0, prof[i][1]), w(prof[i + 1][0], t0, prof[i + 1][1]), capCol); tri(w(prof[0][0], t1, prof[0][1]), w(prof[i + 1][0], t1, prof[i + 1][1]), w(prof[i][0], t1, prof[i][1]), capCol); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); parts.push(g);
  };
  const disc = (u, n, y, r, hex) => { const g = flat(new THREE.CylinderGeometry(r, r, 0.03, 12)).rotateX(Math.PI / 2).rotateY(th), p = at(u, n); g.translate(p[0], y, p[1]); parts.push(paint(g, hex)); };
  // a strip of vertical bars between two points of the plan (u, n), from y0 to y1: a quad whose texture repeats every half metre
  const barQuad = (ua, na, ub, nb, y0, y1) => {
    const a = at(ua, na), b = at(ub, nb), L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L;
    bars.push({ P: [a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]], n: [nx, 0, nz], rep: L / 0.5 });
  };
  const E = -HL, W = HL, EF = E - OVER, [yl, yh, yt] = CANOPY_Y;
  // the wall: render over the whole front and the flank in brick
  box(E - 0.1, W + 0.05, 0, 0.07, -0.3, 3.3, COLS.render);
  box(E - 0.12, E, -DEPTH, 0.05, -0.3, 3.3, COLS.brick); box(E - 0.13, E - 0.01, -DEPTH, 0.05, 2.9, 3.3, COLS.render);
  // the brick band under the canopy and the piers
  box(E - 0.1, W + 0.05, 0, 0.14, 2.45, 3.3, COLS.brick);
  for (const [a, b] of [[E - 0.1, E + 0.9], [-7.3, -6.7], [-3.2, -2.6], [9.2, 9.8], [W - 0.7, W + 0.05]]) box(a, b, 0, 0.24, -0.3, 3.3, COLS.brick);
  // barred windows in the band (a dark recess, the bars on it)
  for (const [a, b] of [[-10.5, -7.5], [-6.2, -3.4], [4.7, 8.8], [9.9, W - 0.8]]) { box(a, b, 0.14, 0.17, 2.58, 3.2, COLS.dark); barQuad(a, 0.19, b, 0.19, 2.58, 3.2); }
  // shutters (grey, with a housing), the black steel doors round the lit one
  for (const [a, b] of [[-10.3, -7.5], [5.3, 8.7]]) { box(a, b, 0.0, 0.16, -0.05, 2.5, COLS.shutter); box(a - 0.05, b + 0.05, 0.0, 0.2, 2.4, 2.62, COLS.duct); for (const y of [0.6, 1.2, 1.8]) box(a, b, 0.16, 0.175, y, y + 0.03, COLS.dark); }
  box(-6.15, -3.05, 0, 0.14, -0.3, 2.45, COLS.steel);
  // the canopy: the front, wrapping the corner, and the flank
  prism([[-0.35, yh], [OVER, yl], [OVER, yt], [-0.35, yt]], EF, W + 0.4, 'u', [COLS.soffit, COLS.conc, COLS.conc, COLS.conc], COLS.conc);
  prism([[E + 0.35, yh], [EF, yl], [EF, yt], [E + 0.35, yt]], -DEPTH, -0.35, 'n', [COLS.soffit, COLS.conc, COLS.conc, COLS.conc], COLS.conc);
  // the flank: vents and ducts under the slab, a shutter
  box(E - 0.7, E - 0.12, -5.6, -3.6, 2.3, 2.95, COLS.duct); box(E - 0.5, E - 0.12, -7.6, -6.2, 2.3, 2.8, COLS.duct); box(E - 0.35, E - 0.12, -10.6, -8.8, 2.4, 2.9, COLS.duct);
  box(E - 0.2, E - 0.1, -9.2, -6.0, -0.05, 2.3, COLS.shutter);
  // the railing and its plinth, along the pavement and round the corner (a gap for the gate in front of the door)
  const G0 = -6.0, G1 = -3.2, FE = EF, FW = W + 1.0, yb = 0.4, yr = 1.75;
  for (const [a, b] of [[FE - 0.1, G0], [G1, FW]]) {
    box(a, b, RAIL_N - 0.17, RAIL_N + 0.2, -0.3, yb, COLS.plinth); box(a, b, RAIL_N - 0.19, RAIL_N + 0.22, yb - 0.05, yb, COLS.cap);
    box(a, b, RAIL_N - 0.025, RAIL_N + 0.025, yr - 0.1, yr - 0.03, COLS.rail); box(a, b, RAIL_N - 0.025, RAIL_N + 0.025, yb + 0.1, yb + 0.17, COLS.rail); barQuad(a, RAIL_N, b, RAIL_N, yb, yr - 0.03);
    for (let u = a; u <= b + 0.01; u += 3.6) box(u - 0.04, u + 0.04, RAIL_N - 0.04, RAIL_N + 0.04, yb, yr + 0.05, COLS.rail);
  }
  box(FE - 0.1, FE + 0.1, -DEPTH, RAIL_N + 0.2, -0.3, yb, COLS.plinth); box(FE - 0.12, FE + 0.12, -DEPTH, RAIL_N + 0.2, yb - 0.05, yb, COLS.cap);
  box(FE - 0.025, FE + 0.025, -DEPTH, RAIL_N, yr - 0.1, yr - 0.03, COLS.rail); box(FE - 0.025, FE + 0.025, -DEPTH, RAIL_N, yb + 0.1, yb + 0.17, COLS.rail); barQuad(FE, RAIL_N, FE, -DEPTH, yb, yr - 0.03);
  for (let n = RAIL_N; n >= -DEPTH; n -= 3.0) box(FE - 0.04, FE + 0.04, n - 0.04, n + 0.04, yb, yr + 0.05, COLS.rail);
  for (const u of [G0, G1]) box(u - 0.07, u + 0.07, RAIL_N - 0.07, RAIL_N + 0.07, -0.3, yr + 0.1, COLS.rail);   // the gate posts
  box(G0 - 0.05, G0 + 0.05, RAIL_N, RAIL_N + 0.05, yb, yr, COLS.rail);
  // the street-sign pole at the corner, two blue discs on it
  box(-12.0 - 0.035, -12.0 + 0.035, 3.4 - 0.035, 3.4 + 0.035, -0.3, 3.5, COLS.pole); disc(-12.0, 3.4 + 0.05, 3.1, 0.3, COLS.blue); disc(-12.0, 3.4 + 0.05, 2.5, 0.28, COLS.blue); box(-12.0 - 0.04, -12.0 + 0.04, 3.4 + 0.07, 3.4 + 0.08, 2.35, 2.65, '#e8e8f0'); box(-12.0 - 0.13, -12.0 + 0.13, 3.4 + 0.07, 3.4 + 0.08, 3.05, 3.15, '#e8e8f0');
  return { parts, bars };
}

export default function setup(X) {
  const { car, T, hud, eur, speed, say, groundAt, pedestrians, scene } = X;
  const tx = a => T(a[0], a[1]);
  JOBS.add('zsazsa'); KIND_COLOR.zsazsa = COL;
  const [CX, CZ] = X.proj(CLUB.lat, CLUB.lon);   // the listing's point (about -2163, -1507): the distances are from here
  X.addMarker(CX, CZ, COL, 6, undefined, 'club');   // the club is always on the minimap (when near) and the big map, lit or not
  // the front: its middle M, along it u (towards FRONT_B), out of it n (the road side)
  const fl = Math.hypot(FRONT_B[0] - FRONT_A[0], FRONT_B[1] - FRONT_A[1]), U = [(FRONT_B[0] - FRONT_A[0]) / fl, (FRONT_B[1] - FRONT_A[1]) / fl], N = [U[1], -U[0]];
  const M = [(FRONT_A[0] + FRONT_B[0]) / 2, (FRONT_A[1] + FRONT_B[1]) / 2];
  const at = (u, n) => [M[0] + U[0] * u + N[0] * n, M[1] + U[1] * u + N[1] * n];
  const DOOR = at(DOOR_U, 0.1);
  // the ring: the road in front of the door. X.snapRoad only knows the baked centro, not the streamed tiles of Malaspina, so this is the drivable centreline nearest the door read from world/tiles
  // (-5_-3.json, a residential road 5 m from the front): a point on it, its direction, its width. Rebake the tiles and it may need reading again.
  const DEPTH = 12.15;   // the block's depth behind the front (its east flank, from FRONT_A back to the corner at -2161, -1515.6)
  const dest = { name: CLUB.name, x: -2164.3, z: -1496.55, dx: -0.98, dz: 0.22, w: 6 }, front = () => dest;

  // ---- the slot: one, moved to a street near the lapa each time it is offered (src/jobs/fare-street.js, src/jobs/job-sound.js)
  let run = null;
  const slot = { id: 'zsazsa:band', kind: 'zsazsa', sub: 'zsazsa', name: CLUB.name, key: null, street: true, ped: BANDMATES[0], callLine: SHOUT, x: 0, z: 0, dx: 0, dz: 1, w: 6, road: '', callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null,
    leash: () => run ? { a: [run.slot.x, run.slot.z], b: [front().x, front().z], r: Math.max(560, run.d * 0.35 + 260) } : { a: [car.x, car.z], b: [car.x, car.z], r: 560 } };
  X.slots.push(slot);
  const EF = { e: null, t: 0 };
  function street() {
    const tr = X.traffic, G = tr && tr.debug && tr.debug.G; if (!G || !tr.graph) return false;
    for (let n = 0; n < 18; n++) {
      const a = car.th + (n < 10 ? (Math.random() - 0.5) * 2.4 : Math.random() * 6.283), r = NEAR + Math.random() * (FAR - NEAR), qx = car.x + Math.sin(a) * r, qz = car.z + Math.cos(a) * r;
      if (!tr.graph.edgeFor(qx, qz, 0, 0, 70, EF)) continue;
      const e = EF.e; if (e.ped || e.fast || e.fr || e.br || e.svc || e.dead || e.rank < 2 || e.rank > 5 || e.w < 5 || e.len < 12) continue;
      const t = Math.max(4, Math.min(e.len - 4, EF.t)), x = G.NX[e.a] + e.dx * t, z = G.NZ[e.a] + e.dz * t, dd = Math.hypot(x - car.x, z - car.z), dc = Math.hypot(x - CX, z - CZ);
      if (dd < NEAR * 0.8 || dd > FAR * 1.25 || dc < MIN_D || dc > MAX_D) continue;
      if (X.slots.some(o => o !== slot && !o.street && Math.hypot(o.x - x, o.z - z) < 40)) continue;
      slot.x = x; slot.z = z; slot.dx = e.dx; slot.dz = e.dz; slot.w = e.w; slot.road = e.name || ''; slot.kerb = null; slot.coolUntil = 0;
      return true;
    }
    return false;
  }
  const pay = len => Math.round((4 + len / 110) * PAY_X * 2) / 2;   // the taxi fare of that length (src/events/event-fares.js basePay), as the delivery's

  // ---- the call: at night, once a night, near enough to the club
  let used = false, wasNight = X.isNight();
  function find() {
    if (!X.isNight() || used || run || slot.callers.length) return null;
    if (Math.hypot(car.x - CX, car.z - CZ) > CLUB_NEAR || !street()) return null;
    const d = Math.hypot(CX - slot.x, CZ - slot.z), len = d * ROAD_K;
    slot.ped = pick(BANDMATES); slot.quoted = { d, len, pay: pay(len) };
    return { slot, ped: X.director.face(slot), col: COL, tag: tx(L.tag), who: tx(L.who), line: tx(pick(CARD)), pay: slot.quoted.pay, note: tx(L.note), where: '→ ' + CLUB.name, drop: () => { slot.quoted = null; slot.offerPed = null; slot.offerV = -1; } };
  }
  X.director.add('zsazsa', find);

  // ---- the club, dressed: one mesh and the queue; built when the lapa is near, thrown away when it is not
  let D = null, toasted = false, crowdBuf = null, crowdLoading = false;
  const quad = (P, I, Uv, c, r, u, rect, AH = 1024) => {   // a quad about c, half-width vector r and half-height vector u, the atlas rectangle rect = [x0, y0, x1, y1] in pixels (the atlas is 1024 wide and AH high)
    const k = P.length / 3, [x0, y0, x1, y1] = rect;
    P.push(c[0] - r[0] - u[0], c[1] - r[1] - u[1], c[2] - r[2] - u[2], c[0] + r[0] - u[0], c[1] + r[1] - u[1], c[2] + r[2] - u[2], c[0] + r[0] + u[0], c[1] + r[1] + u[1], c[2] + r[2] + u[2], c[0] - r[0] + u[0], c[1] - r[1] + u[1], c[2] - r[2] + u[2]);
    Uv.push(x0 / 1024, 1 - y1 / AH, x1 / 1024, 1 - y1 / AH, x1 / 1024, 1 - y0 / AH, x0 / 1024, 1 - y0 / AH); I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  // ---- the building: always in the city. Built when the two tiles it stands on (the block's and the road's) are at full detail (world.onTile), thrown away when either leaves it; free per frame.
  let B = null;
  const TILES = [[-5, -4], [-5, -3]], tilesFull = new Set(), tk = t => t.i + '_' + t.j;
  const basic = (side = THREE.DoubleSide) => ({ transparent: true, depthWrite: false, side, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  function build() {
    if (B) return;
    const y0 = groundAt(M[0], M[1]), Y = [0, 1, 0], R = [N[1], 0, -N[0]], sc = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
    // the dark sign (the panel and the plate, one small quad mesh, unlit; the lit sign replaces it while the job runs) and the number
    const P = [], I = [], Uv = [], sp = at(SIGN_U, FRONT_OFF);
    quad(P, I, Uv, [sp[0], y0 + 2.4, sp[1]], sc(R, 3.1), sc(Y, 1.1625), [0, 0, 1024, 384], 512);
    { const pp = at(DOOR_U + 1.45, RAIL_N + 0.07); quad(P, I, Uv, [pp[0], y0 + 1.5, pp[1]], sc(R, 0.15), sc(Y, 0.075), [0, 384, 256, 512], 512); }   // the number 30 on the gate post
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); g.setIndex(I); g.computeBoundingSphere();
    const tex = new THREE.CanvasTexture(atlasOff()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({ map: tex, ...basic() });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5;
    // the solid front (boxes, vertex colours, lit) and the bars (alpha-tested), moved up to the ground there
    const { parts, bars } = frontParts(fl / 2, DEPTH, at, U, N);
    const sg = mergeGeometries(parts); sg.translate(0, y0, 0); sg.computeBoundingBox(); parts.forEach(q => q.dispose());
    const sm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, emissive: new THREE.Color('#4a2c1e') }), solid = new THREE.Mesh(sg, sm);
    const bp = [], bn = [], bu = [], bi = []; for (const q of bars) { const k = bp.length / 3; for (let i = 0; i < 12; i += 3) { bp.push(q.P[i], q.P[i + 1] + y0, q.P[i + 2]); bn.push(...q.n); } bu.push(0, 0, q.rep, 0, q.rep, 1, 0, 1); bi.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(bn, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(bu, 2)); bg.setIndex(bi); bg.computeBoundingBox();
    const bc = document.createElement('canvas'); bc.width = 64; bc.height = 4; { const c2 = bc.getContext('2d'); c2.fillStyle = '#ffffff'; for (let i = 0; i < 4; i++) c2.fillRect(i * 16 + 5, 0, 6, 4); }
    const btex = new THREE.CanvasTexture(bc); btex.wrapS = THREE.RepeatWrapping; btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 4;
    const bm = new THREE.MeshLambertMaterial({ map: btex, color: COLS.rail, alphaTest: 0.3, side: THREE.DoubleSide, emissive: new THREE.Color('#2e2c28') }), barMesh = new THREE.Mesh(bg, bm);
    const bb = new THREE.Box3().union(sg.boundingBox).union(bg.boundingBox).expandByScalar(1.5), box6 = [bb.min.x, bb.min.z, bb.max.x, bb.max.z, y0 + 7, y0 - 1], lean = { box: box6, parts: null };
    for (const o of [mesh, solid, barMesh]) { o.matrixAutoUpdate = false; o.userData.leanMover = lean; }
    solid.renderOrder = 0; barMesh.renderOrder = 1;
    scene.add(solid); scene.add(barMesh); scene.add(mesh);
    B = { y0, lean, mesh, g, m, tex, solid, sg, sm, barMesh, bg, bm, btex };
  }
  function unbuild() {
    const b = B; if (!b) return; B = null; undress();
    scene.remove(b.mesh); scene.remove(b.solid); scene.remove(b.barMesh);
    b.g.dispose(); b.m.dispose(); b.tex.dispose(); b.sg.dispose(); b.sm.dispose(); b.bg.dispose(); b.bm.dispose(); b.btex.dispose();
  }
  if (X.world) X.world.onTile((kind, t) => {
    if (!TILES.some(a => a[0] === t.i && a[1] === t.j)) return;
    if (kind === 'full') { tilesFull.add(tk(t)); if (tilesFull.size === TILES.length) build(); } else { tilesFull.delete(tk(t)); unbuild(); }
  });

  // ---- the club, dressed while the job runs: the lit sign, the poster, the door and the spill (one mesh) and the queue; built when the lapa is near, thrown away when it is not
  function dress() {
    if (D || !B) return;
    const y0 = B.y0, P = [], I = [], Uv = [], R = [N[1], 0, -N[0]], Y = [0, 1, 0], sc = (v, s) => [v[0] * s, v[1] * s, v[2] * s], off = FRONT_OFF;
    const on = (u, y) => { const p = at(u, off); return [p[0], y0 + y, p[1]]; };
    quad(P, I, Uv, on(SIGN_U, 2.4), sc(R, 3.1), sc(Y, 1.1625), [0, 0, 1024, 384]);      // the sign: 6.2 x 2.3 m with its glow, the panel about 5.4 x 1.5 m
    quad(P, I, Uv, on(POSTER_U, 1.55), sc(R, 0.42), sc(Y, 0.7), [0, 384, 384, 1024]);     // the poster: 0.84 x 1.4 m
    quad(P, I, Uv, on(DOOR_U, 1.75), sc(R, 0.7), sc(Y, 1.75), [384, 384, 640, 1024]);     // the door and its glow: 1.4 x 3.5 m, the leaf 1.1 x 1.95 m
    const sp = at(DOOR_U, 2.6); quad(P, I, Uv, [sp[0], y0 + 0.07, sp[1]], sc([U[0], 0, U[1]], 2.6), sc([N[0], 0, N[1]], 2.6), [640, 384, 1024, 768]);   // the spill on the pavement: 5.2 m square
    const [px,pz] = at(DOOR_U+1.02,RAIL_N+.38);
    const py = groundAt(px,pz);
    quad(P,I,Uv,[px,py+1.15,pz],sc(R,1.14),sc(Y,1.15),[712,772,952,1014]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2)); g.setIndex(I); g.computeBoundingSphere();
    const tex = new THREE.CanvasTexture(atlas()); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.MeshBasicMaterial({ map: tex, ...basic() });
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 5; mesh.matrixAutoUpdate = false; mesh.userData.leanMover = B.lean;
    scene.add(mesh); B.g.setDrawRange(6, 6);   // the lit sign takes the dark one's place (the first quad of the permanent mesh; its second quad is the number plate, which stays)
    // Mr Prince takes the old doorman's place, just outside the rail.
    const ids = [], add = (look, u, n) => { const p = at(u, n), id = pedestrians.spawnScripted(look, p[0], p[1]); if (id >= 0) { pedestrians.face(id, DOOR[0], DOOR[1]); ids.push(id); } };
    // Queue along the wall, facing the entrance.
    for (let i = 0; i < QUEUE_N; i++) add(pick(CROWD), DOOR_U - 1.3 - i * QUEUE_GAP, QUEUE_OFF + (i % 2) * 0.55);
    D = { mesh, g, m, tex, ids, prince: {x:px,y:py+2.4,z:pz}, snd: null, guitarist: -1, sT: 0 };
    if (!toasted) { toasted = true; hud.toast(tx(L.era), tx(L.eraSub)); }
  }
  function undress() {
    const d = D; if (!d) return; D = null;
    scene.remove(d.mesh); d.g.dispose(); d.m.dispose(); d.tex.dispose(); if (B) B.g.setDrawRange(0, 12);   // the sign goes dark again
    for (const id of d.ids) pedestrians.remove(id); if (d.guitarist >= 0) pedestrians.remove(d.guitarist);
    mute(d);
  }

  // ---- the sound from inside: the market's voices through a low-pass and a 2 Hz thump, on the radio's context (it only exists after the first tap). Nodes are made once per dressing.
  function listen(d, dist, dt) {
    const rd = getRadio(), c = rd && rd.context; if (!c || c.state !== 'running') return;
    if (!d.snd) {
      try {
        const out = c.createGain(), lp = c.createBiquadFilter(), th = c.createGain(), osc = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain();
        out.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 520; lp.connect(out); out.connect(c.destination);
        osc.type = 'sine'; osc.frequency.value = 56; th.gain.value = 0.5; osc.connect(th); th.connect(lp);   // the kick through the wall: the lfo makes the gain beat twice a second
        lfo.type = 'sine'; lfo.frequency.value = 2; lg.gain.value = 0.5; lfo.connect(lg); lg.connect(th.gain); osc.start(); lfo.start();
        d.snd = { c, out, lp, osc, lfo, src: null };
      } catch (e) { d.snd = { c, out: null, src: null }; return; }
    }
    const s = d.snd; if (!s.out) return;
    if (!s.src && crowdBuf) { try { const b = c.createBufferSource(); b.buffer = crowdBuf; b.loop = true; b.connect(s.lp); b.start(0, Math.random() * crowdBuf.duration); s.src = b; } catch (e) { /* no sound */ } }
    else if (!crowdBuf && !crowdLoading) { crowdLoading = true; fetch(CLIP).then(r => r.arrayBuffer()).then(a => c.decodeAudioData(a)).then(b => { crowdBuf = b; }).catch(() => { crowdLoading = false; }); }
    if ((d.sT -= dt) > 0) return; d.sT = 0.1;
    const k = clamp(1 - (dist - 25) / 170, 0, 1), vol = rd.sfxVolume != null ? rd.sfxVolume : 0.8;
    s.out.gain.setTargetAtTime(0.5 * vol * k * k, c.currentTime, 0.25);
  }
  function mute(d) {
    const s = d.snd; d.snd = null; if (!s || !s.out) return;
    try { s.out.gain.setTargetAtTime(0, s.c.currentTime, 0.05); const t = s.c.currentTime + 0.4; s.osc.stop(t); s.lfo.stop(t); if (s.src) s.src.stop(t); setTimeout(() => { try { s.out.disconnect(); } catch (e) { /* gone */ } }, 600); } catch (e) { /* stopped */ }
  }

  // ---- the event
  const beacon = X.destBeacon, hudO = { label: '', title: '', sub: '', time: '', low: false, frac: 0, target: null, ledger: null };
  const mmss = m => Math.floor(m / 60) + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  const head = id => () => { const i = pedestrians.info(id); return i ? { x: i.x, y: i.y + 1.95, z: i.z } : { x: car.x, y: groundAt(car.x, car.z) + 2.4, z: car.z }; };
  X.kinds.zsazsa = {
    start(s) {
      const dd = front(), q = s.quoted || (() => { const d = Math.hypot(CX - s.x, CZ - s.z); return { d, len: d * ROAD_K, pay: pay(d * ROAD_K) }; })();
      s.quoted = null; used = true;
      const g = caseGeo(), m = new THREE.MeshBasicMaterial({ vertexColors: true }), mesh = new THREE.Mesh(g, m);
      mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(0.001); X.scene.add(mesh);
      run = { slot: s, d: q.d, len: q.len, base: q.pay, limit: q.len / V_AVG + SLACK, left: 0, phase: 'load', t: 0, mesh, g, m, mate: s.callers.slice(), cond: 100, prevV: 0, cool: 0, marker: null, total: 0, ok: false };
      s.callers = []; run.left = run.limit;
      X.calls.hideBeacon(); X.setPhase('board');
      for (const id of run.mate) pedestrians.face(id, car.x, car.z);
      if (run.mate.length) say(tx(pick(HAND)), head(run.mate[0]), 0.2);
      hud.toast(tx(L.loaded), dd.name);
    },
    update(dt) {
      const r = run; if (!r) return;
      r.t += dt; if (r.phase !== 'drop') place(r);
      const dd = front();
      if (r.phase === 'load') {
        r.mesh.scale.setScalar(Math.min(1, r.t / 0.35) ** 0.6);   // the case pops onto the lapa
        hudO.label = tx(L.label); hudO.title = CLUB.name; hudO.sub = ''; hudO.time = ''; hudO.low = false; hudO.frac = null; hudO.target = null; hudO.ledger = null; hud.set(hudO); X.aim(0, 0, false);
        if (r.t >= LOAD_T) {
          r.phase = 'ride'; r.t = 0; X.setPhase('ride');
          X.guide.to(dd.x, dd.z); beacon.set(dd.x, dd.z); beacon.show(true); r.marker = X.addMarker(dd.x, dd.z, COL, 8, 'target');
          for (const id of r.mate) pedestrians.walkTo?.(id, car.x + Math.sin(car.th + 1.6) * 14, car.z + Math.cos(car.th + 1.6) * 14, 2.4);   // off to the club on his own
        }
        return;
      }
      if (r.phase === 'ride') {
        r.left -= dt; r.cool -= dt;
        const v = speed(), dv = r.prevV - v; r.prevV = v;
        if (r.cool <= 0 && dv > KNOCK_DV && v < 0.75 * (v + dv)) {   // a knock: a sudden loss of speed (src/jobs/job-sound.js, src/events/event-rave.js)
          r.cond = Math.max(0, r.cond - Math.min(KNOCK_MAX, dv * KNOCK_COST)); r.cool = 0.7;
          hud.toast(tx(pick(HIT)), tx(L.guitar) + ' ' + Math.round(r.cond) + '%', true);
        }
        const d = X.guide.left(dd.x, dd.z), m = Math.max(0, r.left);
        hudO.label = tx(L.label); hudO.title = CLUB.name; hudO.sub = (d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 5) * 5 + ' m') + '  ·  ' + tx(L.guitar) + ' ' + Math.round(r.cond) + '%';
        hudO.time = mmss(m); hudO.low = m < 12; hudO.frac = r.left / r.limit; hudO.target = dd; hudO.ledger = [tx(L.base) + ' ' + eur(r.base)]; hud.set(hudO);
        X.aim(dd.x, dd.z, true);
        if (d < beacon.R && speed() < 2.0) finish(r, true); else if (r.left <= 0) finish(r, false);
        return;
      }
      if ((r.drop -= dt) <= 0) X.endEvent(r.ok);   // the result card is up
    },
    tick(dt) {   // every frame: the night's count, and the club's dressing
      const n = X.isNight(); if (n !== wasNight) { wasNight = n; if (n) used = false; }
      if (!run) { if (D) undress(); return; }
      const dist = Math.hypot(car.x - CX, car.z - CZ);
      if (!D) { if (dist < DRESS_R) dress(); } else if (dist > DRESS_R + DRESS_OUT) undress();
      if (D) listen(D, dist, dt);
    },
    stop() {
      const r = run; if (!r) return; run = null;
      X.scene.remove(r.mesh); r.g.dispose(); r.m.dispose();
      for (const id of r.mate) pedestrians.remove(id);
      undress(); beacon.show(false); if (r.marker) X.dropMarker(r.marker); X.guide.off();
    },
  };
  addEventListener('pd-drowned', () => { if (run && run.phase === 'ride') finish(run, false); });   // the sea ends the run like the clock

  // the case lies on the tarp over the seats, across the bed (src/jobs/job-delivery.js place)
  function place(r) {
    const vs = X.vehicle && X.vehicle.seats, sv = vs && vs.length ? vs[0] : null, sn = Math.sin(car.th), cs = Math.cos(car.th), sz = (sv ? sv.z : -1.1) - CASE_DZ, sy = (sv ? sv.y : 1.04) + CASE_DY;
    r.mesh.position.set(car.x + sn * sz, groundAt(car.x, car.z) + car.lift + sy, car.z + cs * sz); r.mesh.rotation.y = car.th;
  }
  function finish(r, ok) {
    r.phase = 'drop'; r.ok = ok; r.drop = ok ? DROP_T : 3.2; X.setPhase('drop');
    beacon.show(false); if (r.marker) { X.dropMarker(r.marker); r.marker = null; } X.guide.off(); X.aim(0, 0, false);
    r.mesh.visible = false;
    if (!ok) { hud.result(`<h3>${esc(tx(L.late))}</h3><div class="row"><span>${esc(tx(L.lateSub))}</span></div>`, 3); return; }
    const bonus = Math.round(r.base * 0.9 * clamp(r.left / r.limit, 0, 1) * 2) / 2, k = GUITAR_FLOOR + (1 - GUITAR_FLOOR) * r.cond / 100, total = Math.round((r.base + bonus) * k * 2) / 2;
    r.total = total; X.addFare(total);
    if (D) {
      const p = at(DOOR_U - 0.9,1.7), id = pedestrians.spawnScripted('metal_leather',p[0],p[1]);
      if (id >= 0) { D.guitarist = id; pedestrians.face(id,car.x,car.z); }
      const host = D.prince;
      say(r.cond >= 90
        ? ['Grazzi! Ora sì ca si sona!','Thanks! Now we can play!']
        : ['A chitarra arrivau… e i cordi?','The guitar made it… what about the strings?'], () => host, .15, 2.8);
    }
    const good = r.cond >= 90 && bonus >= r.base * 0.5;
    hud.result(`<h3>${esc(CLUB.name)}</h3>
      <div class="row"><span>${esc(tx(L.base))}</span><span>${eur(r.base)}</span></div>
      <div class="row"><span>${esc(tx(L.bonus))}</span><span>+ ${eur(bonus)}</span></div>
      <div class="row"><span>${esc(tx(L.guitar))}</span><span>${Math.round(r.cond)}%</span></div>
      ${X.boostRow(good)}
      <div class="row tot"><span>${esc(tx(L.total))}</span><span>${eur(total)}</span></div>`, 4.2);
    if (good) hud.burst();
  }
  if (X.params.has('debug')) window.__zsazsa = { slot, club: { x: CX, z: CZ, door: DOOR, front: { M, U, N } }, find, front, get run() { return run; }, get dressed() { return !!D; }, get built() { return !!B; }, get used() { return used; }, get sound() { return !!(D && D.snd && D.snd.out); }, get crowdLoaded() { return !!crowdBuf; },
    offer() { used = false; const o = find(); return o ? o.slot : null; } };   // offer(): the slot the call would give, whatever the count of the night (for X.start in a test)
}
