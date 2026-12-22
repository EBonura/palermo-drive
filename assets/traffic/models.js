import { gaitPart, markMotion, rigGeometry } from '../../src/vehicles/horse-motion.js';
import { buildHorse } from '../../src/vehicles/horse.js';
// Traffic vehicle models, built in code at PS2 level (a few hundred to <3000 triangles each).
// Local frame: +z is forward, +y up, origin at the centre of the footprint on the ground,
// the driver's right is -x. Each model is one non-indexed geometry with per-vertex colour and a
// `tint` attribute: 1 = multiplied by the per-instance colour (body paint), 0 = fixed colour.
import { cyclePanel, mudguard, saddle } from '../../src/vehicles/cycle-panels.js';
import * as THREE from 'three';
import { SHARE } from '../../src/core/mat-share.js';
import { surfTraffic, SURF_TRAFFIC_KEY, SURF, VSURF, OCCUPANTS, bakeShade } from '../../src/vehicles/surface.js';
import { cabinTris, SEAT_COLOUR, FLOOR_COLOUR, CREW } from '../../src/vehicles/cabin.js';
import { Panels, drawPeriodShape } from '../../src/vehicles/period-cars.js';

const cc = new Map();
const col = h => { let c = cc.get(h); if (!c) cc.set(h, c = new THREE.Color(h)); return c; };

// What a face is made of (src/vehicles/surface.js SURF): the paint is what takes the instance colour; the rest is known by its colour (KIND: tyres, glass, lamps,
// bright metal) or by its part's name (the period cars, PART_KIND), and what says nothing is plastic. b.as(kind, fn): what fn draws is that, where its colour does not say.
const KIND = new Map(), kind = (k, ...hex) => { for (const h of hex) KIND.set(col(h), k); };
kind(SURF.rubber, '#151517'); kind(SURF.sidewall, '#2b2c2f'); kind(SURF.steel, '#a7aaae', '#9a9a96');
kind(SURF.glass, '#27343d', '#1c2730', '#36444f', '#07090c', '#161c22', '#9cc4cf');
kind(SURF.head, '#f1eedd'); kind(SURF.tail, '#9a1b1b'); kind(SURF.amber, '#e8891c', '#f0e7b8');                 // (the taxi's roof sign lights with the lamps)
kind(SURF.chrome, '#c9ccd0', '#e4e8ec', '#b9bdc2', '#b9bcc0', '#8c8f94', '#e0b64a');                             // bright metal, and the brass of the carriages
kind(SURF.paint, '#22389c', '#1b2f96', '#f0900f', '#ec6d12', '#e6e5e0', '#f7b4d3', '#e0b535', '#d8d2c0');       // painted panels in a livery's fixed colours (the buses, the coach, the taxi's band)
const SURFACE = { ao: 0.7, grad: 0.14, top: 0.16, dust: 0.22, dustTop: 0.5, fade: 0.04, age: 0.15 };            // a model's own knobs (new MB({ .. })) go over these
class MB {
  constructor(surface) { this.p = []; this.c = []; this.t = []; this.s = []; this.kind = 0; this.surface = surface || null; }
  as(k, fn) { const was = this.kind; this.kind = k; try { fn(); } finally { this.kind = was; } return this; }
  // Convex planar face given in boundary order; winding is corrected to face away from ctr.
  face(vs, ctr, c, tint) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < vs.length; i++) { // Newell normal
      const a = vs[i], b = vs[(i + 1) % vs.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const a = vs[0];
    const o = nx * (a[0] - ctr[0]) + ny * (a[1] - ctr[1]) + nz * (a[2] - ctr[2]) < 0 ? vs.slice().reverse() : vs;
    for (let i = 1; i < o.length - 1; i++) for (const v of [o[0], o[i], o[i + 1]]) {
      this.p.push(v[0], v[1], v[2]); this.c.push(c.r, c.g, c.b); this.t.push(tint);
    }
    let k = KIND.get(c) || this.kind || (tint ? SURF.paint : SURF.plastic);
    if (k === SURF.glass && this.cab) k = SURF.pane;   // a model whose cabin shows (the Apes, the buses): its glass is drawn deeper, as a car's is
    for (let i = 0, n = (o.length - 2) * 3; i < n; i++) this.s.push(k);
  }
  // Hexahedron: P[0..3] bottom ring, P[4..7] top ring in the same order.
  hexa(P, c, tint = 0) {
    const ctr = [0, 1, 2].map(k => P.reduce((s, q) => s + q[k], 0) / 8);
    for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]])
      this.face(f.map(i => P[i]), ctr, c, tint);
  }
  box(x0, x1, y0, y1, z0, z1, c, tint = 0) { this.prism([x0, x1, z0, z1], y0, [x0, x1, z0, z1], y1, c, tint); }
  // Rectangles r = [x0, x1, z0, z1] at heights y0 (bottom) and y1 (top).
  prism(r, y0, s, y1, c, tint = 0) {
    this.hexa([[r[0], y0, r[2]], [r[1], y0, r[2]], [r[1], y0, r[3]], [r[0], y0, r[3]],
      [s[0], y1, s[2]], [s[1], y1, s[2]], [s[1], y1, s[3]], [s[0], y1, s[3]]], c, tint);
  }
  // Box whose top slopes from height yA at zA to yB at zB (hoods, boot lids, wedges).
  wedge(x0, x1, yBase, zA, yA, zB, yB, c, tint = 0, inset = 0) {
    this.hexa([[x0, yBase, zA], [x1, yBase, zA], [x1, yBase, zB], [x0, yBase, zB],
      [x0 + inset, yA, zA], [x1 - inset, yA, zA], [x1 - inset, yB, zB], [x0 + inset, yB, zB]], c, tint);
  }
  // Cylinder along x (wheels). axis 'y' gives a vertical one (hats, poles).
  cyl(cx, cy, cz, r, len, c, tint = 0, seg = 8, axis = 'x') {
    const ring = s => {
      const out = [];
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2 + Math.PI / seg, u = Math.cos(a) * r, v = Math.sin(a) * r;
        out.push(axis === 'x' ? [cx + s * len / 2, cy + u, cz + v] : axis === 'z' ? [cx + u, cy + v, cz + s * len / 2] : [cx + u, cy + s * len / 2, cz + v]);
      }
      return out;
    };
    const A = ring(-1), B = ring(1), ctr = [cx, cy, cz];
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face([A[i], A[j], B[j], B[i]], ctr, c, tint); }
    this.face(A, ctr, c, tint); this.face(B, ctr, c, tint);
  }
  // Remember ranges until cabins have been appended. Forks follow steering
  // without spinning. Body vertices keep a zero radius.
  axle(start,x,z,r,mode=z>0?1:0) {
    if (!LITE_WHEELS) (this.axles ||= []).push([start,this.t.length,r,z,mode,x]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.t, 1));
    g.computeVertexNormals(); // non-indexed: flat shading, which is what we want
    if (VSURF) this.bake(g);
    if (this.cab) this.addCab(g);
    if (this.axles) {
      const pivot=new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*4),4);
      for (const [start,end,r,z,mode,x] of this.axles) {
        for (let i=start;i<end;i++) pivot.setXYZW(i,r,z,mode,x);
      }
      g.setAttribute('wheelPivot',pivot);
    }
    return g;
  }
  // The seats and the floor behind the glass (src/vehicles/cabin.js), added after the bake so the outside is shaded exactly as without them; the people are sprites.
  addCab(g) {
    const { floor, seat, seats } = this.cab, n0 = g.attributes.position.count, P = [...g.attributes.position.array, ...floor, ...seat], n = P.length / 3;
    const C = new Float32Array(n * 3), T = new Float32Array(n), S = new Float32Array(n * 2), f = col(FLOOR_COLOUR), s = col(SEAT_COLOUR);
    C.set(g.attributes.color.array); T.set(g.attributes.tint.array); S.set(g.attributes.surf.array);
    for (let i = n0; i < n; i++) { const c = i < n0 + floor.length / 3 ? f : s; C[i * 3] = c.r; C[i * 3 + 1] = c.g; C[i * 3 + 2] = c.b; S[i * 2] = SURF.occ; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    g.setAttribute('tint', new THREE.BufferAttribute(T, 1)); g.setAttribute('surf', new THREE.BufferAttribute(S, 2));
    g.computeVertexNormals(); g.userData.seats = seats; g.userData.crew = this.crew || 0;
  }
  // The surfaces (src/vehicles/surface.js), once a model: the class and the wear of every vertex in `surf`, the occlusion and the paint's tone in the colours. No
  // triangle is added, and the material is the one it was. A parked car's lamps are out for good: its lenses are the classes that mirror and do not glow.
  bake(g) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, C = g.attributes.color.array, K = this.s, n = K.length, S = new Float32Array(n * 2);
    const lens = k => k === SURF.head || k === SURF.tail || k === SURF.amber;
    const { dark, wear } = bakeShade(P, N, { ...SURFACE, ...this.surface }, { paint: i => K[i] === SURF.paint, clean: i => lens(K[i]), bright: i => K[i] === SURF.chrome });
    for (let i = 0; i < n; i++) {
      const k = 1 - dark[i]; C[i * 3] *= k; C[i * 3 + 1] *= k; C[i * 3 + 2] *= k;
      S[i * 2] = LITE_WHEELS && lens(K[i]) ? (K[i] === SURF.head ? SURF.steel : SURF.paint) : K[i]; S[i * 2 + 1] = K[i] === SURF.rubber || K[i] === SURF.sidewall || K[i] === SURF.steel ? Math.min(wear[i], 1) * 0.4 : wear[i];   // (a wheel turns: its dust is thin and even)
    }
    g.setAttribute('surf', new THREE.BufferAttribute(S, 2));
  }
}

const TYRE = col('#151517'), HUB = col('#a7aaae'), DARK = col('#222326'), GLASS = col('#27343d'), WHITE = col('#ffffff'),
  LAMP = col('#f1eedd'), TAIL = col('#9a1b1b'), SKIN = col('#c79a74'), BLACK = col('#161617');

let LITE_WHEELS = false;   // parked cars (buildParkedModels): the hub is only the disc on the outer face, not a second cylinder
function wheel(b, x, z, r, w = 0.2, seg = 8) {
  if (LITE_WHEELS) {
    b.cyl(x, r, z, r, w, TYRE, 0, seg);
    const xo = x + Math.sign(x) * (w / 2 + 0.012), rr = r * 0.58, ring = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2 + Math.PI / seg; ring.push([xo, r + Math.cos(a) * rr, z + Math.sin(a) * rr]); }
    b.face(ring, [x, r, z], HUB, 0);
    return;
  }
  b.cyl(x, r, z, r, w, TYRE, 0, seg);
  b.cyl(x + Math.sign(x) * 0.012, r, z, r * 0.58, w, HUB, 0, seg);
}

// ---------- cars ----------
// The cars are the hand-shaped period bodies of src/vehicles/period-cars.js (the same code draws Marco's car families), painted into this file's one coloured
// geometry: paintwork takes the instance colour, the rest is fixed. Each is a different car of the streets of Palermo:
//   panda  the tall city car of the two-thousands        punto  the square family hatchback of the late eighties
//   smart  the little rear-engined car of the sixties     taxi, polizia, carab  the three-box saloon of the nineties      van  the forward-control van of the seventies
const UNDER = col('#17191c'), ORANGE = col('#e8891c'), PLATE = col('#e9e6d8'), CHROME = col('#c9ccd0'), PLASTIC = col('#3c4046'), BRIGHT = col('#e4e8ec'), WALL = col('#2b2c2f');
const PART = { lowerHull: 1, doorPanel: 1, hoodPanel: 1, trunkPanel: 1, roofPanel: 1, frontPillar: 1, rearPillar: 1, spoiler: 1,
  underbody: UNDER, exhaust: UNDER, spareTyre: UNDER, canvas: UNDER, windshield: GLASS, rearWindshield: GLASS, doorWindow: GLASS, quarterWindow: GLASS,
  headlight_L: LAMP, headlight_R: LAMP, rearLight_L: TAIL, rearLight_R: TAIL, indicators: ORANGE, plate: PLATE, grilleBars: PLATE, spareHub: PLATE,
  sideTrim: CHROME, frontBumperBlade: CHROME, rearBumperBlade: CHROME, lampRim: CHROME };   // anything else (bumpers, grille, seams, handles, mirrors, rails) is the model's trim colour
// what a part is made of, where its colour does not say (KIND above); `bright`: the parts that are chrome on that car and plastic on a later one (handles, mirror backs)
const PART_KIND = { underbody: SURF.cabin, exhaust: SURF.cabin, canvas: SURF.cabin, spareTyre: SURF.rubber, plate: SURF.plastic, grilleBars: SURF.chrome, spareHub: SURF.chrome };
class MBPanels extends Panels {
  constructor(b, trim, bright) { super(); this.b = b; this.trim = trim; this.bright = bright || []; }
  face(part, pts, out) {
    const name = part.slice(part.indexOf('/') + 1), m = PART[name] ?? this.trim, t = m === 1 ? 1 : 0, p = this.wound(pts, out), b = this.b;
    let k = t ? SURF.paint : this.bright.includes(name) ? SURF.chrome : PART_KIND[name] || KIND.get(m) || SURF.plastic; const c = t ? WHITE : k === SURF.chrome ? BRIGHT : m;
    if (k === SURF.glass && b.cab) k = SURF.pane;   // a car whose cabin shows: its glass is drawn deeper, so the seats and the people win in front of it
    for (let i = 1; i < p.length - 1; i++) for (const v of [p[0], p[i], p[i + 1]]) { b.p.push(v[0], v[1], v[2]); b.c.push(c.r, c.g, c.b); b.t.push(t); b.s.push(k); }
  }
}
// A car's wheel: the tread, the two walls of the tyre and the hub cap on the outer one; a parked car's has eight sides and no tread up in the arch.
function carWheel(b, x, z, r, w, n = 14) {
  const start=b.t.length;
  const seg = LITE_WHEELS ? 8 : n, s = Math.sign(x), ring = (xx, rr) => Array.from({ length: seg }, (_, i) => { const a = (i + 0.5) / seg * Math.PI * 2; return [xx, r + Math.cos(a) * rr, z + Math.sin(a) * rr]; });
  const A = ring(x - s * w / 2, r), B = ring(x + s * w / 2, r), ctr = [x, r, z];
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; if (LITE_WHEELS && A[i][1] + A[j][1] > 2 * r + r) continue; b.face([A[i], A[j], B[j], B[i]], ctr, TYRE, 0); }
  b.face(B, ctr, VSURF ? WALL : TYRE, 0);
  b.face(A, ctr, TYRE, 0);
  const lip = ring(x+s*(w/2+.012),r*.6);
  if (LITE_WHEELS) { b.face(lip,ctr,HUB,0); return; }
  const dish = ring(x+s*(w/2+.004),r*.47);
  for (let i=0; i<seg; i++) {
    const j = (i+1)%seg;
    b.face([lip[i],lip[j],dish[j],dish[i]],ctr,HUB,0);
  }
  b.face(dish,ctr,WALL,0);
  b.face(ring(x+s*(w/2+.016),r*.27),ctr,HUB,0);
  b.axle(start,x,z,r);
}
function hatch(o, trim = o.trim || DARK) {
  const b = new MB(o.surface);
  if (CABINS && o.cab && !LITE_WHEELS) b.cab = cabinTris(o.cab);   // (before the shape: its glass becomes panes)
  drawPeriodShape(o.shape, LITE_WHEELS ? { ...o, lite: true } : o, new MBPanels(b, trim, VSURF ? o.bright : null));
  for (const s of [1, -1]) for (const z of [o.wheelbase / 2, -o.wheelbase / 2]) carWheel(b, s * o.trackWidth / 2, z, o.wheelRadius, o.wheelWidth);
  return b;
}
const car = (shape, W, H, L, wheelbase, trackWidth, wheelRadius, wheelWidth, beltlineHeight, trim) => ({ shape, W, H, L, dimensions: [W, H, L], wheelbase, trackWidth, wheelRadius, wheelWidth, beltlineHeight, trim, exhaust: false });
const PANDA = car('city-tall', 1.64, 1.55, 3.65, 2.3, 1.42, 0.29, 0.19, 0.9, PLASTIC);
const PUNTO = car('family-hatch', 1.69, 1.48, 4.06, 2.54, 1.46, 0.3, 0.2, 0.88, PLASTIC);
const SMART = { ...car('cinquino', 1.36, 1.3, 2.75, 1.8, 1.14, 0.25, 0.14, 0.78), bright: ['doorHandle', 'mirror_L', 'mirror_R'], surface: { age: 0.45, fade: 0.1 } };   // chrome handles and mirror backs, as in the sixties
const SEDAN = car('saloon', 1.78, 1.46, 4.5, 2.66, 1.56, 0.31, 0.2, 0.9);
const VAN = { ...car('forward-van', 1.82, 1.92, 4.45, 2.5, 1.6, 0.32, 0.21, 1.02, col('#b9bcc0')), surface: { age: 0.5, dust: 0.3, dustTop: 0.6, fade: 0.1 } };
// Where the people sit in the moving ones (src/vehicles/cabin.js; the parked ones are empty): the driver on the left, the eyes 0.35 m behind the top of the screen (zWT of the
// shape in src/vehicles/period-cars.js) and at two thirds of the glass, as src/vehicles/vehicle-construction.js puts a family's. front: the two front seats only.
const cabOf = (o, zWT, front = false, z1 = o.wheelbase / 2 - 0.3) => ({ front, z1, z0: -o.L / 2 + 0.12, halfWidth: o.W / 2 - 0.12, yFoot: o.beltlineHeight - 0.06,
  eye: [o.W * 0.18, Math.min(o.H - 0.18, o.beltlineHeight + 0.02 + (o.H - 0.08 - o.beltlineHeight) * 0.64), zWT - 0.35] });
PANDA.cab = cabOf(PANDA, 0.45); PUNTO.cab = cabOf(PUNTO, 0.37); SMART.cab = cabOf(SMART, 0.33, true); SEDAN.cab = cabOf(SEDAN, 0.29);
VAN.cab = cabOf(VAN, 1.22, true, 1.55);   // the driver behind the short bonnet (src/vehicles/street-body.js), the load behind
// The cabins are built only for the traffic's own pools (src/traffic/traffic.js), not for the races, the parked cars or a car the player has taken: withCabins(build).
let CABINS = false;
// The hand-built ones get their cabin the same way, before their first face (so their glass becomes panes): the driver alone, as on the taxi between fares.
// cab: the cabinTris box (src/vehicles/cabin.js) in the model's own axes, +x the driver's side
// (a parked one, buildParkedModels, has no cabin: its glass is painted, as a parked car's)
function seat(b, cab, crew = CREW.driver) { if (CABINS && !LITE_WHEELS) { b.cab = cabinTris(cab); b.crew = crew; } return b; }
const APE_CAB = { front: true, eye: [0, 1.36, 0.22], halfWidth: 0.46, yFoot: 0.89, z0: -0.08, z1: 0.8 };   // the Ape: one seat in the middle, behind the handlebar
const BUS_CAB = { front: true, eye: [0.68, 2.04, 4.9], halfWidth: 1.1, yFoot: 1.24, z0: -5.6, z1: 5.3 };    // the city bus: the driver high on the left, behind the screen
const COACH_CAB = { front: true, eye: [0.68, 2.46, 4.95], halfWidth: 1.1, yFoot: 1.74, z0: -5.6, z1: 5.3 }; // the coach: higher again
export function withCabins(build) { CABINS = OCCUPANTS && VSURF; try { return build(); } finally { CABINS = false; } }

function taxi() {
  const b = hatch(SEDAN); b.crew = CREW.driver;
  b.box(-0.27, 0.27, SEDAN.H, SEDAN.H + 0.17, -0.12, 0.2, col('#f0e7b8'));
  b.box(-0.28, 0.28, SEDAN.H + 0.05, SEDAN.H + 0.1, -0.125, 0.205, BLACK);
  // a pale band along the doors so it reads as a taxi from a distance
  for (const s of [1, -1]) b.box(s * 0.875 - 0.005, s * 0.875 + 0.005, 0.71, 0.8, -2.0, 1.7, col('#d8d2c0'));
  return b;
}

const van = () => hatch(VAN);

// The city bus of AMAT, twelve metres, low floor, after photographs of the fleet. bus(): the present one (the Citymood class): an orange face and front corners, a deep
// blue bumper and skirt, white flanks (the instance colour) over the blue, one band of black bonded glass, the black destination display in the top of a deep screen,
// lamp clusters in silver housings, three double doors on the kerb side only (the driver's right, -x): ahead of the front axle, between the axles, behind the rear one.
// bus({ old: true }): the one before it, as it ran on the 806 to Mondello: cream flanks and roof (the instance colour), the whole front end orange back to the first
// door, a blue band along the sill whose top rolls in waves and rises to the tail, an orange strip under it, two doors (front and middle), the engine's louvres low on
// the driver's side. Both: axles 2.7 m from the nose and 3.1 m from the tail, big wheels in their arches, mirrors hanging from their arms, the engine tower closing
// the driver's side rear corner, a short high rear window over the engine cover, lamps up the corners, the air conditioning and the tanks' fairing on the roof.
function bus(o = {}) {
  const old = !!o.old, rig = !!o.rig, b = new MB({ cell: 0.12, grad: 0.08, dust: old ? 0.26 : 0.16, dustTop: 0.6, age: old ? 0.4 : 0.1 }), hw = 1.25, f = 5.9, C = [0, 1.6, 0], body = [WHITE, 1], blue = [col(old ? '#22389c' : '#1b2f96'), 0], org = [col(old ? '#f0900f' : '#ec6d12'), 0], roof = old ? body : [col('#e6e5e0'), 0];
  seat(b, BUS_CAB);
  const q = (pts, [c, t], ctr = C) => b.face(pts, ctr, c, t), glass = [col('#1c2730'), 0], blk = [BLACK, 0], dark = [DARK, 0], dg = [col('#36444f'), 0];
  const R = 0.5, wz = [3.2, -2.82], y0 = 0.32, yS = 0.46, yB = 0.74, yL = 1.1, yW = 1.3, yT = 2.46, yE = 2.86, H = 3.0, zc = f - 0.3, xn = hw - 0.14, zo = 4.05;   // wheel radius and axles; sill, top of the old bus's orange strip, of the blue band, of the skirt, of the waist, of the glass, eave, roof; where the nose's cut corners start; where the orange of the front end stops
  const side = (s, z1, z2, ya, yb, m, dx = 0) => q([[s * (hw + dx), ya, z1], [s * (hw + dx), yb, z1], [s * (hw + dx), yb, z2], [s * (hw + dx), ya, z2]], m, [0, (ya + yb) / 2, (z1 + z2) / 2]);
  const ra = R + 0.07, t0 = Math.asin((y0 - R) / ra), arch = zw => Array.from({ length: 5 }, (_, i) => { const t = t0 + (Math.PI - 2 * t0) * i / 4; return [zw + ra * Math.cos(t), R + ra * Math.sin(t)]; });
  const A = wz.map(arch), xi = hw - 0.42;
  const yAt = (a, z) => { for (let i = 0; i < 4; i++) if (z <= a[i][0] + 1e-9 && z >= a[i + 1][0] - 1e-9) return a[i][1] + (a[i + 1][1] - a[i][1]) * (a[i][0] - z) / (a[i][0] - a[i + 1][0]); return y0; };
  const bot = z => { for (const a of A) if (z < a[0][0] && z > a[4][0]) return yAt(a, z); return y0; };
  const cuts = [zc, zo, -f, ...A.flatMap(a => a.map(p => p[0]))].sort((u, v) => v - u), low = old ? [[y0, yS, org], [yS, yB, blue]] : [[y0, yB, blue]];   // the bumper's colours, nose and tail
  const spans = [[zc, wz[0] + ra + 0.02], [wz[0] - ra - 0.02, wz[1] + ra + 0.02], [wz[1] - ra - 0.02, -f]], wave = z => 0.72 + 0.3 * (f - z) / (2 * f);   // the sill between the arches; the old band's top rises to the tail
  for (const s of [1, -1]) {
    const zg = s > 0 ? -f + 1.25 : -f + 0.3;                                                                               // where the glass ends: at the engine tower on the driver's side
    for (let i = 0; i < cuts.length - 1; i++) { const z1 = cuts[i], z2 = cuts[i + 1]; q([[s * hw, bot(z1 - 1e-5), z1], [s * hw, yL, z1], [s * hw, yL, z2], [s * hw, bot(z2 + 1e-5), z2]], z2 >= zo ? org : body, [0, 0.7, (z1 + z2) / 2]); }   // skirt, round the arches
    for (const a of A) { for (let i = 0; i < 4; i++) q([[s * hw, a[i][1], a[i][0]], [s * hw, a[i + 1][1], a[i + 1][0]], [s * xi, a[i + 1][1], a[i + 1][0]], [s * xi, a[i][1], a[i][0]]], dark, [s * hw, 3, (a[i][0] + a[i + 1][0]) / 2]);
      q(a.map(([z, y]) => [s * xi, y, z]), dark, [0, R, a[2][0]]); }                                                    // the wells
    for (const [z1, z2] of spans) {                                                                                       // the blue along the sill, between the arches
      if (!old) { side(s, z1, z2, y0, yB, blue, 0.005); continue; }
      side(s, z1, z2, y0, yS, org, 0.005);
      const n = Math.max(2, Math.round((z1 - z2) / 0.8)), top = i => wave(z1 + (z2 - z1) * i / n) + (i & 1 ? 0.1 : -0.06);
      for (let i = 0; i < n; i++) { const za = z1 + (z2 - z1) * i / n, zb = z1 + (z2 - z1) * (i + 1) / n; q([[s * (hw + 0.005), yS, za], [s * (hw + 0.005), top(i), za], [s * (hw + 0.005), top(i + 1), zb], [s * (hw + 0.005), yS, zb]], blue, [0, 0.6, (za + zb) / 2]); }
    }
    side(s, zc, zo, yL, yW, org); side(s, zo, -f, yL, yW, body); side(s, zc, zo, yT, yE, org); side(s, zo, -f, yT, yE, body); side(s, rig && s > 0 ? 4.25 : zc, zg, yW, yT, glass); side(s, zg, -f, yW, yT, body);   // waist, cove, the glass and its end
    // the nose's cut corner: bumper, face, the screen's wrapped end (a painted pillar on the old bus), cove
    for (const [ya, yb, m] of [...low, [yB, 1.18, org], [1.18, 2.62, old ? org : glass], [2.62, yE, org]]) if (!rig || m !== glass) q([[s * hw, ya, zc], [s * hw, yb, zc], [s * xn, yb, f], [s * xn, ya, f]], m);
    q([[s * hw, yE, zc], [s * hw, yE, -f], [s * (hw - 0.16), H, -f + 0.12], [s * (hw - 0.16), H, zc - 0.05]], roof); q([[s * hw, yE, zc], [s * xn, yE, f], [s * (hw - 0.16), H, zc - 0.05]], org);   // the roof's canted edge
    if (!old) q([[s * 0.5, 0.8, f + 0.012], [s * 1.08, 0.8, f + 0.012], [s * 1.08, 1.14, f + 0.012], [s * 0.66, 1.14, f + 0.012]], [col('#b9bdc2'), 0]);                                  // the lamp cluster's silver housing
    q(rectAt(s * 0.86 - 0.15, s * 0.86 + 0.15, 0.86, 1.06, f + 0.02), [LAMP, 0]);                                                                                                           // lamps
    q(rectAt(s * (hw - 0.13) - 0.08, s * (hw - 0.13) + 0.08, 0.78, 1.5, -f - 0.012), [TAIL, 0]); q(rectAt(s * (hw - 0.13) - 0.08, s * (hw - 0.13) + 0.08, 2.5, 2.72, -f - 0.012), [TAIL, 0]);   // lamps up the rear corners, and the high ones
    b.box(s * (hw + 0.22) - 0.05, s * (hw + 0.22) + 0.05, 1.62, 2.3, f - 0.02, f + 0.12, BLACK);                                                                                             // mirrors hanging from their arms
    q([[s * (hw - 0.1), 2.56, f + 0.05], [s * (hw + 0.26), 2.3, f + 0.05], [s * (hw + 0.26), 2.2, f + 0.05], [s * (hw - 0.1), 2.46, f + 0.05]], blk, [s * hw, 2.4, f - 1]);
    if (!rig) for (const z of wz) carWheel(b, s * (hw - 0.17), z, R, 0.3);
  }
  for (const [z1, z2] of old ? [[5.45, 4.15], [0.45, -0.85]] : [[5.45, 4.15], [0.45, -0.85], [-3.65, -4.95]]) {   // the doors (kerb side): two glazed leaves each, down to the floor
    const zm = (z1 + z2) / 2;
    side(-1, z1, zm + 0.02, 0.44, yT - 0.04, dg, 0.012); side(-1, zm - 0.02, z2, 0.44, yT - 0.04, dg, 0.012);
  }
  if (!rig) side(1, 5.3, 4.25, 1.14, yT - 0.1, dg, 0.012);                                                                        // the driver's window, deeper than the rest
  side(1, -f + 1.1, -f + 0.2, 1.5, 2.3, dark, 0.012);                                                                     // the engine tower's grille
  if (old) side(1, -0.95, -1.95, 0.9, 1.28, [col('#8f8f88'), 0], 0.012);                                                  // the engine's louvres, low on the driver's side
  // nose: bumper, face, screen, the display's housing; tail: bumper, engine cover, glass, cove
  for (const [ya, yb, m] of [...low, [yB, 1.18, org], [1.18, 2.62, glass], [2.62, H, blk]]) if (!rig || m !== glass) q(rectAt(-xn, xn, ya, yb, f), m);
  for (const [ya, yb, m] of [...low, [yB, 1.72, body], [1.72, 2.42, glass], [2.42, yE, body]]) q(rectAt(-hw, hw, ya, yb, -f), m);
  q(rectAt(-0.85, 0.85, 0.82, 1.4, -f - 0.012), dark); q(rectAt(-0.26, 0.26, 0.5, 0.64, -f - 0.012), [col('#e9e6d8'), 0]); q(rectAt(-0.26, 0.26, 0.5, 0.64, f + 0.012), [col('#e9e6d8'), 0]);
  q([[-hw + 0.16, H, zc - 0.05], [hw - 0.16, H, zc - 0.05], [hw - 0.16, H, -f + 0.12], [-hw + 0.16, H, -f + 0.12]], roof);                                                                   // roof
  q([[-xn, yE, f], [xn, yE, f], [hw - 0.16, H, zc - 0.05], [-hw + 0.16, H, zc - 0.05]], org); q([[-hw, yE, -f], [hw, yE, -f], [hw - 0.16, H, -f + 0.12], [-hw + 0.16, H, -f + 0.12]], roof);
  q([[-hw, y0, -f], [hw, y0, -f], [hw, y0, zc], [xn, y0, f], [-xn, y0, f], [-hw, y0, zc]], dark, [0, 1, 0]);                                                                                 // floor, out under the nose's cut corners
  for (const [x, y, z0, z1] of [[0.98, 3.3, 0.5, 4.9], [0.8, 3.26, -3.4, -0.9]]) b.prism([-x, x, z0, z1], H, [-x + 0.1, x - 0.1, z0 + 0.25, z1 - 0.12], y, roof[0], roof[1]);                 // the tanks' fairing, the air conditioning
  return b;
}
// The present bus as the player's own (src/player/vehicle-models.js buildAutobus), the same faces as the traffic's: bus({ rig: true }) leaves out the wheels (the rig's turn
// and steer), the screen with its wrapped ends and the driver's window (the rig glazes them, so that the driver shows). busShell() hands it over as runs of one
// colour: [{ hex, tint (1: the paint), pos }], in the frame of the traffic's models (the driver's right is -x, as the rig's).
export function busShell() {
  const b = bus({ rig: true }), by = new Map(), c = new THREE.Color();
  for (let i = 0; i < b.t.length; i++) {
    const k = b.t[i] + '|' + c.setRGB(b.c[i * 3], b.c[i * 3 + 1], b.c[i * 3 + 2]).getHexString();
    let r = by.get(k); if (!r) by.set(k, r = { hex: '#' + k.split('|')[1], tint: b.t[i], pos: [] });
    r.pos.push(b.p[i * 3], b.p[i * 3 + 1], b.p[i * 3 + 2]);
  }
  return [...by.values()];
}
const rectAt = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];

// The team's coach, after photographs of the one Palermo travels in: a high-floor touring coach twelve metres long, matt black all over (the instance colour), the
// glass a black band high along the flanks that drops at the cab, a tall raked screen between painted pillars, the mirrors hanging ahead of it from long arms off the
// roof's corners, one door on the kerb side (the driver's right, -x) behind the screen, luggage flaps low between the axles and the engine's louvres behind the rear
// one, polished hub caps. The livery: three pale pink slashes that lean back across the rear half of each flank, the first right up to the eave, and the team's name
// in gold under the windows ahead of them, as a row of seven gold blocks (no letters, no crest, no maker's badge).
function coach(touring = false) {
  const b = new MB({ cell: 0.12, grad: 0.08, dust: 0.1, dustTop: 0.5, age: 0, fade: 0 }), hw = 1.25, f = 5.9, C = [0, 1.8, 0], body = [WHITE, 1], flap = [col('#cfcfcf'), 1], glass = [col('#07090c'), 0], dark = [col('#0e0e10'), 0], dg = [col('#161c22'), 0], pink = [col('#f7b4d3'), 0], gold = [col('#e0b535'), 0];
  seat(b, COACH_CAB);
  const q = (pts, [c, t], ctr = C) => b.face(pts, ctr, c, t);
  const R = 0.52, wz = [3.2, -2.7], y0 = 0.34, yL = 1.3, yW = 1.8, yT = 3.0, yE = 3.2, H = 3.44, zc = f - 0.28, xn = hw - 0.16, xr = hw - 0.3, rk = y => Math.max(0, y - yL) * 0.36, zR = f - rk(H) - 0.22;   // wheels; sill, foot of the screen, of the side glass, its top, eave, roof; the nose's cut corners; the screen leans 0.36 m back per metre
  const sp = (s, pts, m, dx = 0) => q(pts.map(([z, y]) => [s * (hw + dx), y, z]), m, [0, pts[0][1], pts[0][0]]);          // a flat piece of a flank, as [z, y] corners
  const ra = R + 0.07, t0 = Math.asin((y0 - R) / ra), arch = zw => Array.from({ length: 5 }, (_, i) => { const t = t0 + (Math.PI - 2 * t0) * i / 4; return [zw + ra * Math.cos(t), R + ra * Math.sin(t)]; });
  const A = wz.map(arch), xi = hw - 0.44;
  const yAt = (a, z) => { for (let i = 0; i < 4; i++) if (z <= a[i][0] + 1e-9 && z >= a[i + 1][0] - 1e-9) return a[i][1] + (a[i + 1][1] - a[i][1]) * (a[i][0] - z) / (a[i][0] - a[i + 1][0]); return y0; };
  const bot = z => { for (const a of A) if (z < a[0][0] && z > a[4][0]) return yAt(a, z); return y0; };
  const cuts = [zc, -f, ...A.flatMap(a => a.map(p => p[0]))].sort((u, v) => v - u);
  for (const s of [1, -1]) {
    for (let i = 0; i < cuts.length - 1; i++) { const z1 = cuts[i], z2 = cuts[i + 1]; sp(s, [[z1, bot(z1 - 1e-5)], [z1, yL], [z2, yL], [z2, bot(z2 + 1e-5)]], body); }   // the lower flank, round the arches
    for (const a of A) { for (let i = 0; i < 4; i++) q([[s * hw, a[i][1], a[i][0]], [s * hw, a[i + 1][1], a[i + 1][0]], [s * xi, a[i + 1][1], a[i + 1][0]], [s * xi, a[i][1], a[i][0]]], dark, [s * hw, 3, (a[i][0] + a[i + 1][0]) / 2]);
      q(a.map(([z, y]) => [s * xi, y, z]), dark, [0, R, a[2][0]]); }                                                    // the wells
    sp(s, [[zc, yL], [4.9, yL], [4.4, yW], [4.4, yT], [zc - rk(yT), yT]], glass); sp(s, [[4.9, yL], [4.4, yL], [4.4, yW]], body);   // the cab's deep glass, stepping up to the saloon's
    sp(s, [[4.4, yL], [4.4, yW], [-f, yW], [-f, yL]], body); sp(s, [[4.4, yW], [4.4, yT], [-f + 0.45, yT], [-f + 0.45, yW]], glass); sp(s, [[-f + 0.45, yW], [-f + 0.45, yT], [-f, yT], [-f, yW]], body);
    sp(s, [[zc - rk(yT), yT], [zc - rk(yE), yE], [-f, yE], [-f, yT]], body);                                              // cove
    q([[s * hw, yE, zc - rk(yE)], [s * hw, yE, -f], [s * xr, H, -f + 0.1], [s * xr, H, zR]], body); q([[s * xn, yE, f - rk(yE)], [s * hw, yE, zc - rk(yE)], [s * xr, H, zR]], body);   // the roof's canted edge, the dome's corner
    for (const [ya, yb, m] of [[y0, 0.62, dark], [0.62, yL, body]]) q([[s * hw, ya, zc], [s * hw, yb, zc], [s * xn, yb, f], [s * xn, ya, f]], m);                     // the nose's cut corner, and the screen's pillar over it
    q([[s * hw, yL, zc], [s * hw, yE, zc - rk(yE)], [s * xn, yE, f - rk(yE)], [s * xn, yL, f]], body);
    for (let i = 0; i < 3; i++) sp(s, [[2.47 - i * 1.5, 0.46], [2.47 - i * 1.5, 1.22], [1.01 - i * 1.5, 1.22], [1.01 - i * 1.5, 0.46]], flap, 0.006);                   // luggage flaps
    for (const z of [-3.5, -4.6]) sp(s, [[z, 0.7], [z, 1.26], [z - 1, 1.26], [z - 1, 0.7]], dark, 0.006);                                                              // the engine's louvres
    if (touring) {
      // Two waves below the panoramic windows and luggage-bay seams.
      for (const [y,ink] of [[.91,'#175376'],[1.12,'#e29336']]) {
        const wave = z => y + .33*Math.sin(z*.54);
        for(let j=0;j<14;j++){
          const a=4.36-j*.64,b=a-.64;
          sp(s,[[a,wave(a)],[b,wave(b)],[b,wave(b)+.15],[a,wave(a)+.15]],[col(ink),0],.015);
        }
      }
      for(const z of [-1.85,-.42,1.01,2.44])sp(s,[[z,.36],[z+.022,.36],[z+.022,1.28],[z,1.28]],dg,.018);
    } else {
    for (let i = 0; i < 7; i++) sp(s, [[3.3 - i * 0.35, 1.38], [3.3 - i * 0.35, 1.68], [3.03 - i * 0.35, 1.68], [3.03 - i * 0.35, 1.38]], gold, 0.008);              // the name in gold
    for (const P of [[[0.8, y0], [-0.1, y0], [-1.25, 2.2], [-0.25, 2.2]], [[-0.25, 2.2], [-1.25, 2.2], [-2.5, 3.0], [-0.95, yE]],                                      // the three pink slashes, each bending back at its top
      [[-0.4, y0], [-1.2, y0], [-2.1, 1.6], [-1.25, 1.6]], [[-1.25, 1.6], [-2.1, 1.6], [-3.3, 2.3], [-1.9, 2.5]],
      [[-1.45, y0], [-2.08, y0], [-2.2, 0.9], [-1.84, 0.9]], [[-1.84, 0.9], [-2.2, 0.9], [-2.72, 1.16], [-3.6, 1.65], [-2.3, 1.55]]]) sp(s, P, pink, 0.012);
    }
    q(rectAt(s * 0.84 - 0.2, s * 0.84 + 0.2, 0.72, 0.92, f + 0.012), [LAMP, 0]);                                                                                           // lamps
    q(rectAt(s * (hw - 0.17) - 0.09, s * (hw - 0.17) + 0.09, 1.0, 1.72, -f - 0.012), [TAIL, 0]);
    const ax = s * (hw - 0.02), ay = 3.08, az = zc - rk(3.08), mx = s * (hw + 0.34), my = 2.84, mz = f + 0.22, t = 0.045, ring = (x, y, z) => [[x - t, y - t, z], [x + t, y - t, z], [x + t, y + t, z], [x - t, y + t, z]];
    b.hexa([...ring(ax, ay, az), ...ring(mx, my, mz)], dark[0]); b.box(mx - 0.07, mx + 0.07, 2.2, 2.86, mz - 0.07, mz + 0.07, dark[0]);                                   // the mirror on its long arm
    for (const z of wz) carWheel(b, s * (hw - 0.17), z, R, 0.32);
  }
  sp(-1, [[5.45, 0.44], [5.45, 1.72], [4.95, yT - 0.04], [4.5, yT - 0.04], [4.5, 0.44]], dg, 0.012);                       // the door (kerb side)
  // nose: bumper, face, the raked screen, the dome; tail: bumper, engine cover, glass, cove
  for (const [ya, yb, m] of [[y0, 0.62, dark], [0.62, yL, body]]) q(rectAt(-xn, xn, ya, yb, f), m);
  q([[-xn, yL, f], [xn, yL, f], [xn, yE, f - rk(yE)], [-xn, yE, f - rk(yE)]], glass); q([[-xn, yE, f - rk(yE)], [xn, yE, f - rk(yE)], [xr, H, zR], [-xr, H, zR]], body);
  q(rectAt(-0.98, -0.34, 1.06, 1.2, f + 0.012), gold); q(rectAt(-0.26, 0.26, 0.42, 0.56, f + 0.012), [col('#e9e6d8'), 0]); q(rectAt(-0.26, 0.26, 0.42, 0.56, -f - 0.012), [col('#e9e6d8'), 0]);
  for (const [ya, yb, m] of [[y0, 0.62, dark], [0.62, 2.0, body], [2.0, yT, glass], [yT, yE, body]]) q(rectAt(-hw, hw, ya, yb, -f), m);
  q(rectAt(-0.8, 0.8, 0.76, 1.3, -f - 0.012), dark);
  q([[-xr, H, zR], [xr, H, zR], [xr, H, -f + 0.1], [-xr, H, -f + 0.1]], body); q([[-hw, yE, -f], [hw, yE, -f], [xr, H, -f + 0.1], [-xr, H, -f + 0.1]], body);          // roof
  q([[-hw, y0, -f], [hw, y0, -f], [hw, y0, zc], [xn, y0, f], [-xn, y0, f], [-hw, y0, zc]], dark, [0, 1, 0]);                                                             // floor, out under the nose's cut corners
  b.prism([-0.8, 0.8, 0.1, 2.5], H, [-0.7, 0.7, 0.3, 2.3], H + 0.15, dark[0]);                                                                                           // the air conditioning
  return b;
}

// ---------- two and three wheelers ----------
// A wheel on the centre line, seen from both sides: the tyre and a hub that shows on each face of it.
function midWheel(b, z, r, w, seg = 8) {
  const start=b.t.length;
  b.cyl(0, r, z, r, w, TYRE, 0, seg); b.cyl(0, r, z, r * 0.55, w + 0.024, HUB, 0, 6);
  b.axle(start,0,z,r);
}
// Open wooden wheel. Join continuous hoops without internal segment walls.
function coachWheel(b,x,r,z,paint,hub,festa=false) {
  const first=b.t.length;
  const n=festa?20:18, t=festa ? .05 : .033, inner=r*(festa ? .898 : .917), iron=col('#242025');
  const at=(dx,rad,i)=>[x+dx,r+rad*Math.cos(i*2*Math.PI/n),z+rad*Math.sin(i*2*Math.PI/n)];
  for(let i=0;i<n;i++){
    const colour=festa && i%2 ? col('#ef971a') : paint;
    for(const d of [-t,t])b.face([at(d,inner,i),at(d,r,i),at(d,r,i+1),at(d,inner,i+1)],[x,r,z],colour,0);
    for(const rad of [r,inner]) b.face([at(-t,rad,i),at(t,rad,i),at(t,rad,i+1),at(-t,rad,i+1)],
      rad===r?[x,r,z]:at(0,r,i+.5),rad===r?iron:colour,0);
  }
  const count=festa?12:10;
  for(let i=0;i<count;i++){
    const a=i*n/count+.27;
    tube(b,at(0,.065,a),at(0,inner+.009,a),festa ? .043 : .027,festa ? .027 : .017,3,festa?hub:paint);
  }
  b.cyl(x,r,z,festa ? .11 : .078,.173,hub,0,8);
  b.cyl(x+Math.sign(x)*.093,r,z,.052,.038,festa?paint:col('#e0b64a'),0,6);
  markMotion(b,first,gaitPart.wheel,r,z);
}

// The traffic Vespa: feet on the floor and hands on the
// handlebar (1.0 up, 0.48 ahead of the middle). The classic shape: a leg shield leaning back from the front mudguard to the headset with its lamp, a flat floor, and
// behind it the pear of the body with a bulging cowl each side of the rear wheel, a long saddle on top.
// Clustering the thin fork and floorboard independently can leave the
// two wheels floating at phone sizes. Keep a connected side profile and
// the original wheel axes in the three smallest screen tiers.
const farScooters = new Map();
export function scooterLevel(tier) {
  if (farScooters.has(tier)) return farScooters.get(tier);
  const b = new MB({ dust: .1, dustTop: .3, cell: .05, age: .3 });
  for (const z of [-.58,.62]) {
    if (tier===3) midWheel(b,z,.22,.12);
    else {
      const n=tier===4?6:4, start=b.t.length;
      b.cyl(0,.22,z,.22/Math.cos(Math.PI/n),.12,TYRE,0,n);
      b.axle(start,0,z,.22);
    }
  }
  b.prism([-.18,.18,-.91,-.13],.33,[-.16,.16,-.8,-.035],.78,WHITE,1);
  b.box(-.19,.19,.32,.4,-.24,.49,WHITE,1);
  b.prism([-.21,.21,.335,.57],.32,[-.17,.17,.33,.47],1.04,WHITE,1);
  if (tier<5) {
    b.box(-.15,.15,.78,.87,-.76,-.065,DARK);
    b.box(-.32,.32,.99,1.065,.38,.49,DARK);
    b.box(-.092,.092,.97,1.1,.42,.58,WHITE,1);
    b.face([[-.06,1,.581],[.06,1,.581],[.06,1.085,.581],[-.06,1.085,.581]],[0,1,.5],LAMP,0);
    b.box(-.09,.09,.405,.48,.47,.765,WHITE,1);
    if(tier===3) for(const s of [-1,1]) {
      b.box(s*.20-.012,s*.20+.012,1.04,1.22,.43,.46,DARK);
      b.cyl(s*.2,1.22,.45,.05,.032,HUB,0,6,'z');
      b.prism([s*.19-.024,s*.19+.024,-.81,-.22],.39,[s*.18-.026,s*.18+.026,-.73,-.27],.65,WHITE,1);
    }
  }
  const g=b.geometry();
  farScooters.set(tier,g);
  return g;
}

function scooter() {
  const b = new MB({ dust: 0.1, dustTop: 0.3, cell: 0.05, age: 0.3 }), T = 1, sad = col('#2a2a2c');
  midWheel(b, 0.62, 0.22, 0.1); midWheel(b, -0.58, 0.22, 0.11);
  b.box(-0.2, 0.2, 0.33, 0.4, -0.2, 0.5, WHITE, T);                                                                       // floor
  b.hexa([[-0.22, 0.33, 0.46], [0.22, 0.33, 0.46], [0.22, 0.4, 0.56], [-0.22, 0.4, 0.56], [-0.19, 1.0, 0.34], [0.19, 1.0, 0.34], [0.16, 0.98, 0.44], [-0.16, 0.98, 0.44]], WHITE, T);   // leg shield
  function skin(g,x,y,z,c,tint){
    const p=g.attributes.position.array;
    for(const i of g.index.array){
      b.p.push(p[3*i]+x,p[3*i+1]+y,p[3*i+2]+z);
      b.c.push(c.r,c.g,c.b);b.t.push(tint);b.s.push(tint?SURF.paint:SURF.plastic);
    }
    g.dispose();
  }
  const guard=b.t.length;
  skin(mudguard(.22,.188),0,.22,.62,WHITE,T);
  b.axle(guard,0,.62,.22,2);
  skin(cyclePanel([[.393,.755,.045,.095],[.465,.694,.056,.154],[.523,.599,.057,.126],[.552,.576,.049,.085]]),0,0,0,WHITE,T);
  for(const x of [-.11,-.054,.054,.11]) b.box(x-.008,x+.008,.4,.411,-.106,.426,DARK);
  for(const s of [-1,1]){
    b.box(s*.202-.009,s*.202+.009,1.049,1.216,.46,.476,DARK);
    b.cyl(s*.202,1.22,.46,.049,.026,col('#c9ccd0'),0,10,'z');
    const fork=b.t.length;
    b.box(s*.072-.011,s*.072+.011,.22,.474,.59,.628,DARK);
    b.axle(fork,0,.62,.22,2);
  }
  b.hexa([[-0.1, 0.98, 0.34], [0.1, 0.98, 0.34], [0.07, 0.98, 0.6], [-0.07, 0.98, 0.6], [-0.1, 1.1, 0.36], [0.1, 1.1, 0.36], [0.07, 1.1, 0.58], [-0.07, 1.1, 0.58]], WHITE, T);       // headset
  b.face([[-0.06, 0.995, 0.602], [0.06, 0.995, 0.602], [0.06, 1.085, 0.582], [-0.06, 1.085, 0.582]], [0, 1, 0], LAMP, 0);
  b.box(-0.36, 0.36, 1.02, 1.06, 0.44, 0.5, DARK);                                                                         // handlebar
  b.hexa([[-0.13, 0.33, -0.95], [0.13, 0.33, -0.95], [0.16, 0.33, -0.12], [-0.16, 0.33, -0.12], [-0.09, 0.66, -0.98], [0.09, 0.66, -0.98], [0.13, 0.76, -0.16], [-0.13, 0.76, -0.16]], WHITE, T);   // body
  for(const s of [-1,1]){
    skin(cyclePanel([[-.921,.481,.026,.082],[-.814,.486,.082,.15],[-.621,.499,.101,.188],[-.437,.497,.097,.178],[-.291,.49,.067,.132],[-.217,.469,.019,.068]],12,.89),s*.146,0,0,WHITE,T);
    for(let i=0;i<4;i++) b.box(s*.243-.006,s*.243+.006,.461,.539,-.661+i*.054,-.649+i*.054,DARK);
  }
  skin(saddle(.302,.121,.678),0,.79,-.413,sad,0);
  b.face([[-0.05, 0.5, -0.972], [0.05, 0.5, -0.972], [0.05, 0.58, -0.98], [-0.05, 0.58, -0.98]], [0, 0.5, 0], TAIL, 0);
  return b;
}

// The Ape of the traffic and of the vendors, the cab of the garage's lape in a few panels: a tub that narrows to a blunt prow with one lamp, the front wheel in the
// open under it, a raked screen, glazed doors, a lid of a roof. Everything behind the cab (z < -0.12) is each model's own.
function apeBase(b, cabBody) {
  seat(b, APE_CAB);
  const zb = -0.12, zm = 0.8, zs = 0.92, zn = 1.25, yw = 0.95, yr = 1.57, T = 1;
  b.surface = { dust: 0.28, dustTop: 0.5, age: 0.5, fade: 0.1 };   // a working Ape
  b.box(-0.5, 0.5, 0.22, 0.38, -1.55, 0.78, DARK);
  midWheel(b, 1.05, 0.23, 0.12);
  for (const s of [1, -1]) carWheel(b, s * 0.7, -0.95, 0.25, 0.14, 8);
  const hw = z => 0.6 - (z - zb) * 0.1 / (zs - zb);
  b.hexa([[-0.6, 0.36, zb], [0.6, 0.36, zb], [hw(zm), 0.36, zm], [-hw(zm), 0.36, zm], [-0.6, yw, zb], [0.6, yw, zb], [hw(zm), yw, zm], [-hw(zm), yw, zm]], cabBody, T);            // tub
  b.hexa([[-hw(zm), 0.52, zm], [hw(zm), 0.52, zm], [0.5, 0.52, zs], [-0.5, 0.52, zs], [-hw(zm), yw, zm], [hw(zm), yw, zm], [0.5, yw, zs], [-0.5, yw, zs]], cabBody, T);              // over the wheel
  b.hexa([[-0.5, 0.52, zs], [0.5, 0.52, zs], [0.2, 0.56, zn], [-0.2, 0.56, zn], [-0.5, yw, zs], [0.5, yw, zs], [0.2, 0.9, zn], [-0.2, 0.9, zn]], cabBody, T);                          // prow
  const G = [[-0.6, yw, zb], [0.6, yw, zb], [0.5, yw, zs], [-0.5, yw, zs], [-0.56, yr, zb + 0.02], [0.56, yr, zb + 0.02], [0.44, yr, 0.52], [-0.44, yr, 0.52]];
  const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const GC = [0, (yw + yr) / 2, (zb + zs) / 2];
  const pane = (a, c, d, e, u0, u1, t0, t1, off, c2 = GLASS) => {   // a rectangle let into the face a c d e (bottom pair, then top pair)
    const P = (u, t) => { const q = mix(mix(a, c, u), mix(e, d, u), t); return [q[0] + off[0], q[1] + off[1], q[2] + off[2]]; };
    b.face([P(u0, t0), P(u1, t0), P(u1, t1), P(u0, t1)], GC, c2, 0);
  };
  const SIDES = [[G[3], G[2], G[6], G[7], 0.07, 0.93, 0.08, 0.93, [0, 0.004, 0.008]],   // windscreen
    [G[2], G[1], G[5], G[6], 0.1, 0.9, 0.1, 0.92, [0.008, 0, 0]], [G[0], G[3], G[7], G[4], 0.1, 0.9, 0.1, 0.92, [-0.008, 0, 0]],   // door glass
    [G[1], G[0], G[4], G[5], 0.2, 0.8, 0.25, 0.85, [0, 0, -0.008]]];   // rear window
  if (b.cab) {   // the cabin shows (the traffic's own, withCabins): the glasshouse is a frame round real glass, so the driver inside is seen through it (a box with panes painted on it hid him)
    b.face([G[0], G[1], G[2], G[3]], GC, cabBody, T); b.face([G[4], G[5], G[6], G[7]], GC, cabBody, T);
    for (const [a, c, d, e, u0, u1, t0, t1] of SIDES) {
      for (const [ua, ub, ta, tb] of [[0, 1, 0, t0], [0, 1, t1, 1], [0, u0, t0, t1], [u1, 1, t0, t1]]) pane(a, c, d, e, ua, ub, ta, tb, [0, 0, 0], cabBody);
      pane(a, c, d, e, u0, u1, t0, t1, [0, 0, 0]);
    }
  } else {
    b.hexa(G, cabBody, T);                                                                                                  // glasshouse
    for (const S of SIDES) pane(...S);
  }
  b.prism([-0.58, 0.58, zb - 0.02, 0.6], yr, [-0.5, 0.5, zb + 0.04, 0.48], yr + 0.045, cabBody, T);                         // roof
  b.box(-0.085, 0.085, 0.46, 0.52, 0.8, 1.32, cabBody, T);                                                                  // front mudguard
  b.face([[-0.15, 0.6, zn + 0.004], [0.15, 0.6, zn + 0.004], [0.15, 0.76, zn + 0.004], [-0.15, 0.76, zn + 0.004]], [0, 0.7, 0], DARK, 0);
  b.face([[-0.12, 0.63, zn + 0.01], [0.12, 0.63, zn + 0.01], [0.12, 0.73, zn + 0.01], [-0.12, 0.73, zn + 0.01]], [0, 0.7, 0], LAMP, 0);
  b.box(-0.28, 0.28, 0.5, 0.57, zn - 0.04, zn + 0.05, DARK);
}
// The fruit seller: crates stepped up towards the back with oranges, lemons, tomatoes and melons on top, a striped parasol, a chalkboard.
function apeFrutta() {
  const b = new MB(); apeBase(b, WHITE);
  b.box(-0.72, 0.72, 0.4, 0.46, -1.58, -0.12, col('#6a5a45'));
  const wood = col('#a9783a'), fruit = [col('#e8892a'), col('#e9d23a'), col('#c8372a'), col('#5e9a3a'), col('#f0a32e'), col('#d6c136')];
  const tiers = [[-0.28, 0.46, 0.3], [-0.78, 0.46, 0.5], [-1.28, 0.46, 0.7]];   // z centre, y0, height of the stack
  let k = 0;
  for (const [z, y0, h] of tiers) for (const x of [-0.37, 0.37]) {
    b.box(x - 0.33, x + 0.33, y0, y0 + h, z - 0.22, z + 0.22, wood);                      // the crates
    b.box(x - 0.34, x + 0.34, y0 + h * 0.5 - 0.02, y0 + h * 0.5 + 0.02, z - 0.23, z + 0.23, col('#7a5226'));   // a slat
    for (const dz of [-0.11, 0.11]) for (const dx of [-0.17, 0.17]) b.box(x + dx - 0.12, x + dx + 0.12, y0 + h, y0 + h + 0.13, z + dz - 0.09, z + dz + 0.09, fruit[(k++) % fruit.length]);
  }
  b.box(-0.18, 0.18, 0.46, 0.78, -1.5, -1.42, col('#c9b7a0'));
  for (const sx of [-1, 1]) b.box(sx * 0.7 - 0.02, sx * 0.7 + 0.02, 0.46, 1.9, -1.5, -1.46, col('#6e5a3c'));   // poles
  b.cyl(0, 2.2, -0.85, 1.25, 0.06, col('#d8372a'), 0, 12, 'y'); b.cyl(0, 2.25, -0.85, 0.8, 0.06, col('#f1ece0'), 0, 12, 'y'); b.cyl(0, 2.3, -0.85, 0.35, 0.06, col('#d8372a'), 0, 12, 'y');   // the parasol
  b.box(-0.03, 0.03, 0.46, 2.2, -0.88, -0.82, col('#6e5a3c'));                                           // its pole
  b.box(0.745, 0.76, 0.75, 1.2, -1.2, -0.45, col('#2d3a2f'));                                            // chalkboard (kerb side)
  return b;
}
// Sfincione and pane e panelle: a cream kitchen box, a stack of trays under a glass lid, a red and yellow awning, a loudspeaker on the roof.
function apeSfincione() {
  const b = new MB(); apeBase(b, WHITE);
  b.box(-0.72, 0.72, 0.4, 0.46, -1.58, -0.12, DARK);
  b.prism([-0.73, 0.73, -1.58, -0.14], 0.46, [-0.7, 0.7, -1.55, -0.16], 1.5, col('#f4ecd6'), 1);
  b.box(-0.74, 0.74, 1.5, 1.58, -1.6, -0.1, col('#e0a82a'));
  b.box(-0.6, 0.6, 1.58, 1.62, -1.5, -0.2, col('#9cc4cf'));                                               // glass lid
  // Three shallow sheet pans with a rolled edge, portions on the top tray.
  for(let i=0;i<3;i++){
    const y=1.622+i*.113;
    b.box(-.566,.566,y,y+.026,-1.47,-.23,col('#999997'));
    b.prism([-.546,.546,-1.45,-.25],y+.026,[-.53,.53,-1.434,-.266],y+.098,col('#cf8834'));
    b.box(-.572,.572,y+.022,y+.049,-1.48,-1.451,col('#d5d6ce'));
  }
  for(let i=0;i<3;i++)for(let j=0;j<4;j++){
    const x=(i-1)*.353,z=-1.284+j*.291;
    b.prism([x-.172,x+.172,z-.14,z+.14],1.945,[x-.158,x+.158,z-.132,z+.132],1.968,col((i+j)%2?'#b0401d':'#c14f23'));
  }
  b.box(0.74, 0.745, 0.95, 1.4, -1.45, -0.3, col('#2b2e2a'));                                             // hatch
  for (let i = 0; i < 5; i++) b.hexa([[-0.74, 1.4, -1.45 + i * 0.28], [-0.74, 1.4, -1.2 + i * 0.28], [-0.74, 1.38, -1.2 + i * 0.28], [-0.74, 1.38, -1.45 + i * 0.28],
    [-1.35, 1.14, -1.45 + i * 0.28], [-1.35, 1.14, -1.2 + i * 0.28], [-1.35, 1.12, -1.2 + i * 0.28], [-1.35, 1.12, -1.45 + i * 0.28]], i % 2 ? col('#e0a82a') : col('#c42a2a'), 0);   // the awning
  b.box(-1.15, -0.74, 0.92, 0.97, -1.3, -0.4, col('#9a9a96'));                                           // counter
  horn(b, 0, 1.98, -0.9);
  return b;
}
function apePick(load) {
  const b = new MB(); apeBase(b, WHITE);
  b.box(-0.72, 0.72, 0.4, 0.46, -1.58, -0.12, col('#6a5a45'));
  b.box(-0.74, -0.7, 0.46, 0.88, -1.58, -0.12, WHITE, 1); b.box(0.7, 0.74, 0.46, 0.88, -1.58, -0.12, WHITE, 1);
  b.box(-0.74, 0.74, 0.46, 0.88, -1.6, -1.56, WHITE, 1);
  b.box(-0.74, 0.74, 0.46, 1.15, -0.16, -0.12, WHITE, 1);
  if (load === 'crates') {
    const cs = ['#c9822a', '#b8442a', '#6d8a3a', '#d8b04a'];
    let i = 0;
    for (const z of [-1.25, -0.62]) for (const x of [-0.37, 0.37]) {
      const h = i % 3 === 0 ? 2 : 1; i++;
      for(let l=0;l<h;l++){
        const y=.46+l*.3, tint=col(cs[(i+l)%4]);
        // Open, stackable produce crates. The rim is wider than the base.
        b.prism([x-.302,x+.302,z-.245,z+.245],y,[x-.33,x+.33,z-.28,z+.28],y+.263,tint);
        b.box(x-.333,x+.333,y+.263,y+.293,z-.283,z+.283,tint);
        b.box(x-.301,x+.301,y+.293,y+.297,z-.251,z+.251,col('#342a1d'));
      }
    }
  } else if (load === 'tarp') {
    b.wedge(-0.7, 0.7, 0.46, -1.5, 1.05, -0.2, 1.25, col('#4a6f8c'), 0, 0.18);
  }
  return b;
}
// U bummularu, the man who sells the gas: bottles (bùmmuli) of the gas for the kitchen, 10 to 15 kilos, about 0.3 m across and 0.6 m tall, painted by the company
// (teal, grey, orange, blue in the Palermo photos), a dark foot ring, a domed shoulder and a ring that guards the valve. Lying or standing, seen from both ends.
const GAS = ['#3d9aa0', '#858b91', '#d9672a', '#2f62a8'], GAS_DK = col('#2e3033');
function bombola(b, x, y, z, c, lying, h = 0.46) {
  // A single continuous profile replaces the buried cylinder caps.
  // The recessed brass centre sits below a hollow painted protective rim.
  const C=col(c), centre=lying?[x+.31,y,z]:[x,y+.31,z];
  const profile=[[.118,0],[.15,.072],[.15,h+.025],[.128,h+.075],
    [.073,h+.106],[.073,h+.2],[.054,h+.2],[.046,h+.13],[0,h+.143]];
  const ring=(j,i)=>{
    const [r,t]=profile[j],a=i*Math.PI/4, u=r*Math.sin(a),v=r*Math.cos(a);
    return lying?[x+t,y+u,z+v]:[x+u,y+t,z+v];
  };
  for(let j=0;j<profile.length-1;j++) for(let i=0;i<8;i++){
    const pts=[ring(j,i),ring(j,i+1),ring(j+1,i+1)];
    if(j<7)pts.push(ring(j+1,i));
    b.face(pts,j===6?ring(6,i).map((v,k)=>k===(lying?0:1)?v:centre[k]):centre,
      j===0||j===6?GAS_DK:j===7?col('#c69654'):j===5?col('#aaa89c'):C,0);
  }
  if(lying)b.face(Array.from({length:8},(_,i)=>ring(0,i)),centre,GAS_DK,0);
}
// The vespa of the bummularu: the traffic's vespa with a rack over the tail and one bottle strapped across it, the way they go round the quarters (the rider is the
// crowd's sprite, as on every vespa), and a little loudspeaker on the headset that calls out (src/traffic/vendors.js).
function scooterGas(c) {
  const b = scooter(), ch = col('#b9bdc2'), strap = col('#1a1a1c');
  for (const s of [1, -1]) { b.box(s * 0.17 - 0.012, s * 0.17 + 0.012, 0.86, 0.885, -1.08, -0.7, ch); b.box(s * 0.13 - 0.012, s * 0.13 + 0.012, 0.66, 0.87, -1.0, -0.97, ch); }   // the rack's rails and legs
  for (const z of [-1.06, -0.9, -0.74]) b.box(-0.18, 0.18, 0.86, 0.885, z - 0.012, z + 0.012, ch);
  bombola(b, -0.31, 1.035, -0.9, c, true);
  for (const x of [-0.12, 0.12]) b.cyl(x, 1.035, -0.9, 0.156, 0.035, strap, 0, 16, 'x');                         // the straps
  const g = col('#a7abb0'), d = col('#26272a'), y = 1.12, z = 0.5;                                                // the loudspeaker on a stalk over the lamp
  b.box(-0.02, 0.02, 1.1, y + 0.06, z - 0.02, z + 0.02, d);
  b.box(-0.05, 0.05, y + 0.02, y + 0.14, z - 0.1, z, d);
  b.hexa([[-0.035, y + 0.045, z], [0.035, y + 0.045, z], [0.035, y + 0.115, z], [-0.035, y + 0.115, z], [-0.13, y - 0.02, z + 0.26], [0.13, y - 0.02, z + 0.26], [0.13, y + 0.18, z + 0.26], [-0.13, y + 0.18, z + 0.26]], g, 0);
  b.box(-0.11, 0.11, y, y + 0.16, z + 0.26, z + 0.27, d);
  b.box(-.031,.031,y+.055,y+.105,z+.27,z+.293,g);
  return b;
}
// The bummularu's Ape: the pick-up's bed full of bottles standing three abreast, a loudspeaker on the cab and the orange danger plate on the tailgate (Sicily, Bari:
// the photos in the project files, bummularu/refs).
function apeGas() {
  const b = apePick(''), mix = [0, 1, 0, 0, 2, 1, 0, 1, 0, 0, 1, 3];
  let k = 0;
  for (const z of [-1.4, -1.06, -0.72, -0.38]) for (const x of [-0.46, 0, 0.46]) bombola(b, x + (k % 2 ? 0.02 : -0.02), 0.46, z, GAS[mix[k++]], false, 0.6);
  horn(b, 0, 1.615, 0.15);
  b.box(-0.2, 0.2, 0.55, 0.8, -1.615, -1.6, col('#e57a1e'));
  b.box(-0.2, 0.2, 0.672, 0.678, -1.618, -1.614, DARK);
  return b;
}
// A roof loudspeaker: a post, a driver box and a horn flaring towards the front (the vendors' Apes call out of it, src/traffic/vendors.js)
function horn(b, x, y, z) {
  const g = col('#8c8f94'), d = col('#26272a');
  b.box(x - 0.04, x + 0.04, y, y + 0.14, z - 0.04, z + 0.04, d);
  b.box(x - 0.12, x + 0.12, y + 0.14, y + 0.34, z - 0.22, z - 0.02, d);
  b.hexa([[x - 0.1, y + 0.16, z - 0.02], [x + 0.1, y + 0.16, z - 0.02], [x + 0.1, y + 0.32, z - 0.02], [x - 0.1, y + 0.32, z - 0.02],
    [x - 0.28, y + 0.06, z + 0.5], [x + 0.28, y + 0.06, z + 0.5], [x + 0.28, y + 0.42, z + 0.5], [x - 0.28, y + 0.42, z + 0.5]], g, 0);
  b.box(x - 0.22, x + 0.22, y + 0.12, y + 0.36, z + 0.5, z + 0.52, d);
}
function apeFood() {
  const b = new MB(); apeBase(b, WHITE);
  b.box(-0.72, 0.72, 0.4, 0.46, -1.58, -0.12, DARK);
  b.prism([-0.73, 0.73, -1.58, -0.14], 0.46, [-0.7, 0.7, -1.55, -0.16], 1.95, col('#efe3c8'), 1);   // kitchen box
  b.box(-0.74, 0.74, 1.95, 2.03, -1.6, -0.1, col('#9a1b22'));
  b.box(0.74, 0.745, 1.1, 1.65, -1.4, -0.4, DARK);                                                   // hatch (left side, kerb side is the right)
  for (let i = 0; i < 6; i++) b.hexa([[-0.74, 1.62, -1.45 + i * 0.26], [-0.74, 1.62, -1.2 + i * 0.26], [-0.74, 1.6, -1.2 + i * 0.26], [-0.74, 1.6, -1.45 + i * 0.26],
    [-1.4, 1.38, -1.45 + i * 0.26], [-1.4, 1.38, -1.2 + i * 0.26], [-1.4, 1.36, -1.2 + i * 0.26], [-1.4, 1.36, -1.45 + i * 0.26]], i % 2 ? WHITE : col('#c42a2a'), 0);
  b.box(-1.2, -0.74, 0.95, 1.0, -1.35, -0.4, col('#9a9a96'));                                     // counter
  horn(b, 0, 2.03, -1.05);   // roof loudspeaker
  b.box(0.745, 0.76, 1.0, 1.5, -1.35, -0.45, col('#2d3a2f'));                                       // menu board
  return b;
}

// The Ape Calessino, the tourists' Ape taxi that waits in the piazze of the centre (src/props/props.js): the Ape's cab, and behind it an open tub with a low step
// each side, a bench for two facing forward, and a burgundy canvas top on four posts that reaches over the cab, a cream valance hanging round its edge.
function apeCalessino() {
  const b = new MB(); apeBase(b, WHITE);
  const T = 1, red = col('#7b2230'), redDk = col('#5e1a25'), cream = col('#efe3c8'), post = col('#b9bdc2'), z0 = -1.58, zc = -0.12;
  b.box(-0.72, 0.72, 0.4, 0.46, z0, zc, col('#6a5a45'));                                                                    // the floor
  for (const s of [1, -1]) {
    b.hexa([[s * 0.7, 0.46, z0], [s * 0.74, 0.46, z0], [s * 0.74, 0.46, -0.62], [s * 0.7, 0.46, -0.62], [s * 0.7, 0.98, z0], [s * 0.74, 0.98, z0], [s * 0.74, 0.98, -0.86], [s * 0.7, 0.98, -0.86]], WHITE, T);   // the rear quarter, cut away towards the step
    b.box(Math.min(s * 0.7, s * 0.74), Math.max(s * 0.7, s * 0.74), 0.46, 0.6, -0.62, zc, WHITE, T);                        // the sill of the step
    b.box(s * 0.72 - 0.02, s * 0.72 + 0.02, 0.98, 1.9, z0, z0 + 0.04, post); b.box(s * 0.72 - 0.02, s * 0.72 + 0.02, 0.6, 1.9, zc - 0.05, zc - 0.01, post);   // the posts
    b.box(s * 0.36 - 0.015, s * 0.36 + 0.015, 1.6, 1.9, 0.4, 0.43, post);                                                   // the struts on the cab's roof
    b.face([[s * 0.42, 0.62, z0 - 0.024], [s * 0.62, 0.62, z0 - 0.024], [s * 0.62, 0.74, z0 - 0.024], [s * 0.42, 0.74, z0 - 0.024]], [0, 0.7, 0], TAIL, 0);
  }
  b.box(-0.74, 0.74, 0.46, 0.98, z0 - 0.02, z0 + 0.02, WHITE, T);                                                           // the tail panel
  b.box(-0.2, 0.2, 0.52, 0.64, z0 - 0.028, z0 - 0.02, col('#e9e6d8'));                                                      // the plate
  b.box(-0.3, 0.3, 0.36, 0.44, z0 - 0.06, z0 + 0.02, DARK);                                                                 // the bumper
  b.as(VSURF ? SURF.cabin : 0, () => {   // canvas and cushions: cloth, not paint
    b.box(-0.66, 0.66, 0.46, 0.72, -1.4, -0.84, redDk);                                                                     // the bench's box
    b.box(-0.67, 0.67, 0.72, 0.83, -1.42, -0.8, red);                                                                       // the cushion
    b.hexa([[-0.67, 0.83, -1.5], [0.67, 0.83, -1.5], [0.67, 0.83, -1.36], [-0.67, 0.83, -1.36], [-0.67, 1.38, -1.56], [0.67, 1.38, -1.56], [0.67, 1.38, -1.45], [-0.67, 1.38, -1.45]], red);   // the back, leaning
    b.prism([-0.8, 0.8, -1.7, 0.72], 1.9, [-0.68, 0.68, -1.54, 0.58], 2.03, red);                                           // the top
    b.box(-0.8, 0.8, 1.86, 1.9, -1.7, 0.72, redDk);                                                                         // its hem
    for (const s of [1, -1]) for (let i = 0; i < 8; i++) { const za = -1.7 + i * 0.3025, c = i % 2 ? red : cream;          // the valance: scallops, cream and burgundy in turn
      b.face([[s * 0.802, 1.86, za], [s * 0.802, 1.86, za + 0.3025], [s * 0.802, 1.74, za + 0.25], [s * 0.802, 1.7, za + 0.151], [s * 0.802, 1.74, za + 0.05]], [0, 1.8, za + 0.15], c, 0);
      b.face([[s * 0.798, 1.86, za], [s * 0.798, 1.86, za + 0.3025], [s * 0.798, 1.74, za + 0.25], [s * 0.798, 1.7, za + 0.151], [s * 0.798, 1.74, za + 0.05]], [s * 2, 1.8, za + 0.15], c, 0); }
    for (let i = 0; i < 5; i++) { const xa = -0.8 + i * 0.32, c = i % 2 ? red : cream;
      for (const [z, zi] of [[-1.702, 2], [-1.698, -2]]) b.face([[xa, 1.86, z], [xa + 0.32, 1.86, z], [xa + 0.27, 1.74, z], [xa + 0.16, 1.7, z], [xa + 0.05, 1.74, z]], [xa + 0.16, 1.8, zi], c, 0); }
  });
  return b;
}

// ---------- horse-drawn ----------
const HORSE_DRAWN = { dust: 0, fade: 0, age: 0, grad: 0.08 };   // the surface knobs of what a horse pulls: no dust line up a horse's legs
// The carrozze's horse (Dec 2026): the carretto's round body (horseBody, below) in a plain dark harness, no plumes: collar, saddle pad and girth, breeching round the
// quarters, traces back to the shafts, bridle with noseband and blinkers, all in black leather with a few brass fittings.
function horse(b, z0) {
  const zf = z0 + 1.6, zm = z0 + 0.85, tack = col('#1d1612'), brass = col('#e0b64a');
  const harness=horseBody(b, z0);
  loft(b, [slice(zf - 0.16, 1.6, 0.2, 0.25), slice(zf - 0.04, 1.62, 0.19, 0.24)], tack, 0);                                                                       // collar
  loft(b, [slice(zm - .06,1.238,.327,.396), slice(zm + .04,1.238,.34,.406)], tack, 0);                                                                      // girth
  loft(b,[slice(zm-.22,1.534,.181,.078),slice(zm,1.55,.231,.087),slice(zm+.104,1.561,.194,.076)],tack,0,'ab');                                                                                                      // saddle pad
  for (const sx of [1, -1]) {
    tube(b, [sx * 0.25, 1.42, zf - 0.12], [sx * 0.28, 1.36, z0 + 0.25], 0.018, 0.018, 4, tack);                                                                  // the trace along the flank
    tube(b, [sx * 0.24, 1.38, z0 + 0.25], [sx * 0.12, 1.2, z0 - 0.06], 0.02, 0.02, 4, tack);                                                                     // breeching round the quarters
    b.box(sx * 0.132 - 0.012, sx * 0.132 + 0.012, 1.924, 2.05, zf + 0.305, zf + 0.413, tack);                                                                            // blinkers
    pom(b, sx * 0.205, 1.62, zf - 0.1, 0.03, brass);                                                                                                             // the collar's brass knobs
  }
  loft(b, [slice(zf + 0.584, 1.87, 0.112, 0.125, 8), slice(zf + 0.646, 1.82, 0.106, 0.118, 8)], tack, 0);                                                               // noseband
  loft(b, [slice(zf + 0.3, 2.06, 0.1, 0.14, 6), slice(zf + 0.34, 2.05, 0.1, 0.14, 6)], tack, 0);                                                                 // headpiece behind the ears
  markMotion(b,harness,gaitPart.upper,0,z0);
}
// Nobody is modelled on it: the coachman is a sprite of the crowd on the box (src/traffic/carrozze.js, src/events/races.js), like every person in every vehicle.
// tour: the carrozza of the tourist loop (src/traffic/carrozze.js): the hood folded behind the seat so the passengers sit in the open, red plume, brass lamps
function carrozza(tour = false) {
  const b = new MB(HORSE_DRAWN), blk = col('#17171a'), red = col('#6e1a22'), brass = col('#e0b64a'), LACQUER = VSURF ? SURF.paint : 0, HIDE = VSURF ? SURF.cabin : 0;   // coach lacquer mirrors as paint does; leather and cloth do not
  b.as(HIDE, () => horse(b, 2.55));
  // the body: a shallow boat between the wheels, deeper at the passengers' feet, rising to the coachman's box in front
  b.kind = LACQUER; b.hexa([[-0.42, 0.62, -0.95], [0.42, 0.62, -0.95], [0.42, 0.62, 0.3], [-0.42, 0.62, 0.3], [-0.55, 1.18, -1.2], [0.55, 1.18, -1.2], [0.55, 1.18, 0.5], [-0.55, 1.18, 0.5]], blk, 0);
  b.kind = HIDE; b.hexa([[-0.4, 0.9, 0.5], [0.4, 0.9, 0.5], [0.34, 0.86, 1.32], [-0.34, 0.86, 1.32], [-0.46, 1.5, 0.5], [0.46, 1.5, 0.5], [0.42, 1.42, 1.12], [-0.42, 1.42, 1.12]], col('#2d2118'), 0);   // the box and its footboard
  b.box(-0.5, 0.5, 1.18, 1.42, -1.0, -0.25, red);                               // passenger seat
  b.hexa([[-0.5, 1.18, -1.2], [0.5, 1.18, -1.2], [0.5, 1.18, -1.02], [-0.5, 1.18, -1.02], [-0.52, 1.86, -1.3], [0.52, 1.86, -1.3], [0.52, 1.86, -1.16], [-0.52, 1.86, -1.16]], red, 0);   // back rest
  const piping=col('#d7a65b'),leather=col('#431b20'),steel=col('#343136');
  b.box(-.45,.45,1.42,1.51,.528,1.113,leather);
  b.box(-.476,.476,1.44,1.57,.452,.55,blk);
  b.box(-.46,.46,.858,.914,1.18,1.525,steel);
  for(const [y,z] of [[.66,-.55],[.46,.98]]){
    tube(b,[-.64,y,z],[.64,y,z],.044,.044,6,steel);
    b.box(-.38,.38,y,y+.113,z-.092,z+.092,blk);
  }
  // Folding landau hood, open for the sightseeing tour. Follow the same
  // hoops with the contrasting welt and the stays on both sides.
  const bow=tour?[[-1.1,1.385],[-1.437,1.528],[-1.572,1.682],[-1.528,1.827],[-1.22,1.861]]:
    [[-1.124,1.35],[-1.376,1.704],[-1.406,2.028],[-1.262,2.232],[-.96,2.324],[-.512,2.333],[-.062,2.268]];
  const point=(i,x)=>[x,bow[i][1],bow[i][0]];
  for(let i=1;i<bow.length;i++){
    const panel=[point(i-1,-.56),point(i-1,.56),point(i,.56),point(i,-.56)];
    b.face(panel,[0,1.29,-.55],blk,0);
    b.face(panel,[0,2*bow[i][1]-1.29,2*bow[i][0]+.55],steel,0);
  }
  b.kind=LACQUER;
  for(const s of [1,-1]){
    const edge=s*.56, pivot=[edge,1.355,tour?-.864:-.53];
    for(let i=1;i<bow.length;i++){
      const strip=[pivot,point(i-1,edge),point(i,edge)];
      b.face(strip,[0,1.6,-.86],i%2?blk:col('#212026'),0);
      b.face(strip,[s,1.6,-.86],leather,0);
      tube(b,point(i-1,edge),point(i,edge),.016,.016,3,piping);
      if(i%2===0)tube(b,pivot,point(i,edge),.016,.013,3,steel);
    }
    tube(b,pivot,point(bow.length-1,edge),.019,.019,4,piping);
    pom(b,...pivot,.055,brass);
    coachWheel(b,s*.64,.66,-.55,red,blk);
    coachWheel(b,s*.6,.46,.98,red,blk);
    // Leaf springs, step and tapered traces to the breast collar.
    tube(b,[s*.39,.49,.985],[s*.39,.76,.353],.04,.04,4,steel);
    tube(b,[s*.39,.49,.985],[s*.39,.918,1.329],.04,.04,4,steel);
    b.box(s*.591-.14,s*.591+.14,.496,.556,.102,.475,blk);
    tube(b,[s*.404,.826,.281],[s*.61,.521,.281],.033,.033,4,steel);
    tube(b,[s*.45,.88,1.258],[s*.356,1.251,3.756],.034,.025,5,blk);
    tube(b,[s*.356,1.251,3.756],[s*.247,1.492,3.933],.019,.019,4,leather);
    tube(b,[s*.556,1.167,-1.201],[s*.556,1.167,.506],.019,.019,4,piping);
    b.box(s*.496-.055,s*.496+.055,1.28,1.356,-.86,-.123,red);
    tube(b,[s*.505,1.185,-.18],[s*.505,1.326,-.18],.023,.023,4,brass);
    const x=s*.503;
    tube(b,[s*.41,1.224,.56],[x,1.581,.56],.024,.024,4,brass);
    tube(b,[x,1.534,.56],[x,1.719,.56],.094,.068,6,LAMP);
    tube(b,[x,1.719,.56],[x,1.79,.56],.023,.104,6,brass,0,'ab');
  }
  if(tour) {
    const plume=b.t.length;
    ball(b,0,2.23,4.44,.099,red);
    for(const k of [-1,0,1])feather(b,[0,2.284,4.445],.358,k*.268,-.42,.072,k?red:brass);
    markMotion(b,plume,gaitPart.upper,0,2.55);
  }
  return rigGeometry(b,b.geometry().translate(0,0,-1.9),-1.9);
}
// ---------- the carretto siciliano (c6): a painted Sicilian cart with a decorated horse ----------
// Big yellow wheels with twelve red spokes, a yellow box with its side boards, front and back painted in the decal (carrettoDecalGeometry, texture in assets/traffic/carretto-art.js),
// the cascia di fusu round the axle, and the festa horse (festaHorse): pennacchio, saddle plume, a fringed cloth down each flank. Rebuilt in December 2026 after the photos
// of Palermo's carretti on Wikimedia Commons; the box, the boards and CT are as they were, so the decal, the bench and the collisions fit. A carrettiere (LPC sprite) sits on the bench.
const CT = { y0: 0.86, z0: -1.2, z1: 1.0, hw: 0.64, wy: 0.72, wz: -0.08, wx: 0.84, HZ: 2.35, SH: -1.75 };   // floor height, body ends, half width, wheel centre and radius, horse start, the shift that centres the model
// ---- shapes for the carretto (Dec 2026 rebuild): lofted tubes instead of boxes, so the horse is round and the wheels are wheels ----
// a tube from A to B: rings of n sides across the line (r: [across, along the other axis], at A and at B), the first axis across kept level where it can be
function tubeRings(A, B, ra, rb, n, phase = 0.5) {
  const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...d) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
  const ax = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], k = ax[0] * d[0] + ax[1] * d[1] + ax[2] * d[2];
  let u = [ax[0] - d[0] * k, ax[1] - d[1] * k, ax[2] - d[2] * k]; const ul = Math.hypot(...u); u = u.map(q => q / ul);
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  const ring = (P, r) => Array.from({ length: n }, (_, i) => { const a = (i + phase) / n * Math.PI * 2, c = Math.cos(a) * r[0], s = Math.sin(a) * r[1]; return [P[0] + u[0] * c + v[0] * s, P[1] + u[1] * c + v[1] * s, P[2] + u[2] * c + v[2] * s]; });
  return [ring(A, ra), ring(B, rb)];
}
const mid = R => [0, 1, 2].map(k => R.reduce((s, p) => s + p[k], 0) / R.length);
// rings of the same count joined by quads; caps: 'a' the first ring, 'b' the last, 'ab' both
function loft(b, rings, c, t = 0, caps = '') {
  const n = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) { const m0 = mid(rings[k]), m1 = mid(rings[k + 1]), m = [(m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2, (m0[2] + m1[2]) / 2];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.face([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], m, c, t); } }
  if (caps.includes('a')) b.face(rings[0], mid(rings[1]), c, t);
  if (caps.includes('b')) b.face(rings[rings.length - 1], mid(rings[rings.length - 2]), c, t);
}
const tube = (b, A, B, ra, rb, n, c, t = 0, caps = '') => loft(b, tubeRings(A, B, typeof ra === 'number' ? [ra, ra] : ra, typeof rb === 'number' ? [rb, rb] : rb, n), c, t, caps);
// a vertical slice of a body at z: an n-gon round (cx, cy), rx across and ry up
const slice = (z, cy, rx, ry, n = 8, cx = 0) => Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z]; });
// a pompom: a six-sided double cone, 12 triangles
function pom(b, x, y, z, r, c) {
  const top = [x, y + r, z], bot = [x, y - r, z], R = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }), C = [x, y, z];
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; b.face([top, R[i], R[j]], C, c, 0); b.face([bot, R[j], R[i]], C, c, 0); }
}
// a big pompom of feathers: rounder, a ring above and below the middle, 24 triangles
function ball(b, x, y, z, r, c) {
  const R = k => Array.from({ length: 6 }, (_, i) => { const a = (i + k * 0.5) / 6 * Math.PI * 2; return [x + Math.cos(a) * r * 0.9, y + (k ? -0.45 : 0.45) * r, z + Math.sin(a) * r * 0.9]; });
  const A = R(0), B = R(1), top = [x, y + r, z], bot = [x, y - r, z], C = [x, y, z];
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; b.face([top, A[i], A[j]], C, c, 0); b.face([A[i], B[i], A[j]], C, c, 0); b.face([A[j], B[i], B[j]], C, c, 0); b.face([bot, B[j], B[i]], C, c, 0); }
}
// a feather of the plume: a blade from its foot at P, h long, leaning by (lx, lz) per metre, wide at two thirds and fine at the tip
function feather(b, P, h, lx, lz, w, c) {
  const at = k => [P[0] + lx * h * k, P[1] + h * k, P[2] + lz * h * k];
  loft(b, [slice(0, 0, 0.012, 0.012, 4).map(q => [P[0] + q[0], P[1], P[2] + q[1]]), slice(0, 0, w, w * 0.4, 4).map(q => [at(0.65)[0] + q[0], at(0.65)[1], at(0.65)[2] + q[1]]),
    slice(0, 0, 0.008, 0.008, 4).map(q => [at(1)[0] + q[0], at(1)[1], at(1)[2] + q[1]])], c, 0);
}

function cascia(b, y0, wy, wz, red, yel, grn) {
  const yt = y0 - 0.07, yb = wy - 0.16, hw0 = 0.6, hw1 = 0.42;
  for (const zz of [wz - 0.26, wz + 0.26]) {
    tube(b, [-hw0, yt, zz], [hw0, yt, zz], 0.025, 0.025, 4, red); tube(b, [-hw1, yb, zz], [hw1, yb, zz], 0.025, 0.025, 4, red);
    for (const sx of [1, -1]) { tube(b, [sx * hw0, yt, zz], [sx * hw1, yb, zz], 0.022, 0.022, 4, red); tube(b, [sx * 0.12, yt, zz], [sx * 0.34, yb, zz], 0.018, 0.018, 4, yel); pom(b, sx * 0.3, (yt + yb) / 2, zz, 0.035, grn); }
  }
  for (const sx of [1, -1]) tube(b, [sx * hw1, yb, wz - 0.26], [sx * hw1, yb, wz + 0.26], 0.022, 0.022, 4, red);   // the bottom rails, front to back
}
// The horse of the festa: a round coat (the instance colour) in lofted slices, jointed legs at a walk, and the bardatura of the carretto's day out: a tall pennacchio of
// feathers over a red pompom on the poll, a saddle pad with its own plume, a red cloth down each flank fringed with pompoms, a collar with brass bells, blinkers.
// The horse's body, shared by the carretto's and the carrozze's: the coat (the instance colour) in lofted slices from rump to chest, neck and head, ears, mane, tail,
// and four legs at a walk, the near pair a little ahead of the off pair, the hind hocks behind the line. Rump at z0, chest at z0 + 1.6.
function horseBody(b,z0,festa=false) {
  const palette={coat:WHITE,hoof:col('#312926'),muzzle:col('#473630'),hair:col('#191413')};
  buildHorse((part,key,g)=>{
    const first=b.t.length;
    const a=g.attributes.position.array,c=palette[key];
    for(const i of g.index.array){
      b.p.push(a[i*3],a[i*3+1],a[i*3+2]+z0);
      b.c.push(c.r,c.g,c.b);b.t.push(key==='coat'?1:0);b.s.push(b.kind);
    }
    markMotion(b,first,gaitPart[part] ?? gaitPart.upper,0,z0);
    g.dispose();
  });
  const harness=b.t.length;
  const strap=col('#382319'), gold=col('#e0b64a');
  for(const s of [-1,1]){
    tube(b,[s*.128,2.12,z0+1.916],[s*.098,1.785,z0+2.234],.016,.016,4,strap);
    tube(b,[s*.095,1.783,z0+2.229],[s*.325,1.428,z0+1.29],.009,.009,4,strap);
    const hand=[s*.19,festa?1.454:1.82,z0-1.51];
    tube(b,[s*.325,1.428,z0+1.29],hand,.009,.009,4,strap);
    tube(b,hand,[s*.206,festa?1.305:1.49,z0-1.443],.011,.011,4,strap);
    pom(b,s*.099,1.783,z0+2.229,.026,gold);
  }
  return harness;
}
function festaHorse(b, z0) {
  const zf = z0 + 1.6, zm = z0 + 0.85;
  const red = col('#c0262c'), yel = col('#eab81c'), grn = col('#2c7a45'), blu = col('#274f94'), wht = col('#f3efe2'), blk = col('#17171a'), brass = col('#e0b64a');
  const harness=horseBody(b, z0);
  // the bardatura
  loft(b, [slice(zf - 0.16, 1.6, 0.2, 0.25), slice(zf - 0.04, 1.62, 0.19, 0.24)], red, 0);                                                                       // collar
  for (const sx of [1, -1]) pom(b, sx * 0.21, 1.42, zf - 0.08, 0.06, brass);                                                                                      // bells
  loft(b, [slice(zf + 0.584, 1.87, 0.112, 0.125, 8), slice(zf + 0.646, 1.82, 0.106, 0.118, 8)], red, 0);                                                                // noseband
  for (const sx of [1, -1]) b.box(sx * 0.132 - 0.012, sx * 0.132 + 0.012, 1.924, 2.05, zf + 0.305, zf + 0.413, blk);                                                    // blinkers
  b.box(-0.06, 0.06, 2.14, 2.22, zf + 0.22, zf + 0.34, yel);                                                                                                     // the plinth on the poll
  ball(b, 0, 2.38, zf + 0.28, 0.2, red);                                                                                                                          // the big red pompom
  [[red, 0.6, -0.3, 0.12], [yel, 0.68, 0.12, 0.16], [grn, 0.56, 0.36, -0.06], [wht, 0.72, -0.08, -0.14], [blu, 0.52, -0.38, -0.1], [red, 0.64, 0.28, 0.24], [yel, 0.58, -0.14, 0.3], [grn, 0.62, 0.05, -0.32]].forEach(([c, h, lx, lz]) => feather(b, [lx * 0.12, 2.48, zf + 0.28 + lz * 0.1], h, lx, lz, 0.121, c));   // the pennacchio
  for (let i = 0; i < 3; i++) pom(b, 0, 2.0 - i * 0.15, zf + 0.12 - i * 0.12, 0.075, [yel, grn, red][i]);                                                        // pompoms down the crest
  loft(b,[slice(zm-.26,1.557,.198,.085),slice(zm-.093,1.594,.246,.103),slice(zm+.156,1.586,.219,.084)],red,0,'ab');                                          // saddle pad
  tube(b, [0, 1.66, zm - 0.1], [0, 1.92, zm - 0.1], 0.03, 0.03, 4, brass); ball(b, 0, 2.06, zm - 0.1, 0.16, red);                                                  // its plume
  [[yel, 0.5, -0.25], [grn, 0.55, 0.22], [wht, 0.6, 0], [blu, 0.48, 0.05]].forEach(([c, h, lx], i) => feather(b, [0, 2.16, zm - 0.1], h, lx, i === 3 ? 0.2 : -0.18, 0.089, c));
  for (const sx of [1, -1]) {   // the cloth down each flank and its fringe of pompoms
    // Embroidered gualdrappa draped over the ribs. Alternate diamonds
    // and triangular points above the six pompons on each flank.
    const hem=[.997,.922,.883,.883,.922,.997];
    const p=(i,h,offset=0)=>[sx*(.354-.041*h+offset),hem[i]+h*(1.484-hem[i]),z0+.214+i*.235];
    const centre=[0,1.2,zm];
    for(let i=0;i<5;i++){
      const j=i+1;
      const strip=(lo,hi,c)=>b.face([p(i,lo),p(j,lo),p(j,hi),p(i,hi)],centre,c,0);
      strip(0,.145,yel);strip(.145,.719,red);strip(.719,.819,grn);strip(.819,1,red);
      const crown=k=>[sx*.112,[1.629,1.588,1.556,1.574,1.603,1.644][k],p(k,1)[2]];
      b.face([p(i,1),p(j,1),crown(j),crown(i)],centre,red,0);
      const diamond=(h,t,lift)=>{
        const a=p(i,h,lift),b=p(j,h,lift);
        return a.map((v,k)=>v+(b[k]-v)*t);
      };
      b.face([p(i,.421,.009),diamond(.194,.5,.009),p(j,.421,.009),diamond(.671,.5,.009)],centre,i%2?blu:yel,0);
      b.face([diamond(.426,.28,.016),diamond(.32,.5,.016),diamond(.426,.72,.016),diamond(.545,.5,.016)],centre,wht,0);
    }
    for(const i of [0,5]){
      b.face([p(i,0),p(i,1),[0,1.561,p(i,1)[2]],[0,1.089,p(i,1)[2]]],centre,red,0);
    }
    for(let i=0;i<6;i++)pom(b,sx*.354,hem[i]-.042,p(i,0)[2],.064,[red,grn,blu,yel][i%4]);

  }
  markMotion(b,harness,gaitPart.upper,0,z0);
}
function carretto() {
  const b = new MB(HORSE_DRAWN), yel = col('#eab81c'), red = col('#c0261c'), blue = col('#274f94'), grn = col('#2c7a45'), blk = col('#17171a'), wood = col('#7a4a26');
  const { y0, z0, z1, hw, wy, wz, wx, HZ } = CT;
  b.kind = VSURF ? SURF.cabin : 0;   // the horse and its finery: hide, cloth and feathers; the brass says so itself
  festaHorse(b, HZ);
  // body: floor, side boards that lean out (their outer faces carry the painted decal), a back board and the dashboard in front, rails on top
  b.kind = VSURF ? SURF.paint : 0;   // the cart: oil paint under varnish
  b.box(-hw, hw, y0 - 0.06, y0, z0, z1, yel);
  for (const s of [1, -1]) {
    b.hexa([[s * (hw - 0.04), y0, z0], [s * (hw - 0.04), y0, z1], [s * (hw + 0.02), y0, z1], [s * (hw + 0.02), y0, z0], [s * (hw + 0.05), y0 + 0.52, z0], [s * (hw + 0.05), y0 + 0.52, z1], [s * (hw + 0.11), y0 + 0.52, z1], [s * (hw + 0.11), y0 + 0.52, z0]], yel);
    tube(b, [s * (hw + 0.1), y0 + 0.55, z0 - 0.06], [s * (hw + 0.1), y0 + 0.55, z1 + 0.06], 0.045, 0.045, 4, red, 0, 'ab');                         // top rail, turned
    for (const z of [z0, z1]) { tube(b, [s * (hw + 0.08), y0 - 0.04, z], [s * (hw + 0.08), y0 + 0.55, z], 0.05, 0.05, 4, red); pom(b, s * (hw + 0.1), y0 + 0.64, z, 0.05, yel); }   // corner posts and their finials
    b.box(s * (hw + 0.02) - 0.02, s * (hw + 0.02) + 0.02, y0 - 0.14, y0 - 0.06, z0 + 0.1, z1 - 0.1, blue);                                          // the carved skirt under the boards
    // Flush painted diamonds along the valance.
    for(let k=0;k<9;k++){
      const x=s*(hw+.041),z=z0+.17+k*.23;
      b.face([[x,.729,z],[x,.767,z-.087],[x,.798,z],[x,.767,z+.087]],[0,.76,z],k%2?red:yel,0);
    }
    tube(b, [s * 0.4, y0 + 0.1, z1], [s * 0.36, y0 + 0.3, HZ + 0.95], [0.03, 0.035], [0.025, 0.03], 4, wood);                                        // shafts up to the collar
    coachWheel(b,s*wx,wy,wz,yel,red,true);
  }
  tube(b, [-0.4, y0 + 0.17, HZ - 0.1], [0.4, y0 + 0.17, HZ - 0.1], 0.025, 0.025, 4, wood);                                                             // the bar between the shafts behind the horse
  b.box(-hw - 0.1, hw + 0.1, y0 - 0.02, y0 + 0.5, z0 - 0.07, z0 - 0.02, yel);                                                                          // back board
  b.box(-hw - 0.1, hw + 0.1, y0 + 0.5, y0 + 0.58, z0 - 0.09, z0 - 0.0, red);
  b.box(-hw - 0.1, hw + 0.1, y0 - 0.02, y0 + 0.5, z1 + 0.02, z1 + 0.07, yel);                                                                          // dashboard
  b.box(-hw - 0.1, hw + 0.1, y0 + 0.5, y0 + 0.58, z1 + 0.0, z1 + 0.09, red);
  b.box(-0.12, 0.12, y0 - 0.16, y0 - 0.06, z0 + 0.05, z1 - 0.05, red);                                                                                 // central beam
  tube(b, [-wx, wy, wz], [wx, wy, wz], 0.035, 0.035, 6, blk);                                                                                          // axle
  cascia(b, y0, wy, wz, red, yel, grn);
  b.kind = VSURF ? SURF.cabin : 0;
  b.box(-0.5, 0.5, y0 + 0.2, y0 + 0.26, z1 - 0.5, z1 - 0.1, wood);                                                                                      // the carrettiere's plank
  b.box(-0.5, 0.5, y0 + 0.26, y0 + 0.56, z1 - 0.1, z1 - 0.05, wood);
  b.box(-0.2, 0.2, y0 + 0.02, y0 + 0.5, z0 + 0.35, z0 + 0.7, col('#b9892b')); b.box(-0.18, 0.18, y0 + 0.5, y0 + 0.62, z0 + 0.38, z0 + 0.66, col('#8a1f1a'));   // crates and a sack on the floor
  return rigGeometry(b,b.geometry().translate(0,0,CT.SH),CT.SH);
}
// Where the painted boards go: the two sides, the dashboard facing the horse and the back board. uv rects (u0, v0, u1, v1) of the 512 x 256 texture, v up.
export const CARRETTO_UV = { side: [0, 0.5, 1, 1], front: [0, 0, 0.5, 0.5], back: [0.5, 0, 1, 0.5] };
export function carrettoDecalGeometry() {
  const { y0, z0, z1, hw } = CT, p = [], uv = [], n = [];
  const quad = (a, bb, c, d, r, flip, nx, ny, nz) => {   // a b c d counter-clockwise seen from the normal side; uv from rect r (a bottom left, b bottom right ...)
    const [u0, v0, u1, v1] = r, U = flip ? [u1, u0, u0, u1] : [u0, u1, u1, u0], V = [v0, v0, v1, v1];
    for (const k of [0, 1, 2, 0, 2, 3]) { const q = [a, bb, c, d][k]; p.push(q[0], q[1], q[2] + CT.SH); uv.push(U[k], V[k]); n.push(nx, ny, nz); }
  };
  for (const s of [1, -1]) {
    const fx = h => hw + 0.02 + 0.09 * h / 0.52 + 0.012, ya = y0 + 0.04, yb = y0 + 0.46, x0 = s * fx(0.04), x1 = s * fx(0.46), e = 0, za = z0 + 0.08, zb = z1 - 0.08, nn = Math.hypot(0.09, 0.52), nx = s * 0.52 / nn, ny = -0.09 / nn;
    // the board leans out: its outer face goes from x0 (bottom) to x1 (top); looking at it from outside the front (+z) is on the left for the +x side
    if (s > 0) quad([x0 + e, ya, zb], [x0 + e, ya, za], [x1 + e, yb, za], [x1 + e, yb, zb], CARRETTO_UV.side, true, nx, ny, 0);
    else quad([x0 + e, ya, za], [x0 + e, ya, zb], [x1 + e, yb, zb], [x1 + e, yb, za], CARRETTO_UV.side, false, nx, ny, 0);
  }
  quad([-hw - 0.04, y0 + 0.02, z1 + 0.098], [hw + 0.04, y0 + 0.02, z1 + 0.098], [hw + 0.04, y0 + 0.46, z1 + 0.098], [-hw - 0.04, y0 + 0.46, z1 + 0.098], CARRETTO_UV.front, false, 0, 0, 1);
  quad([hw + 0.04, y0 + 0.02, z0 - 0.078], [-hw - 0.04, y0 + 0.02, z0 - 0.078], [-hw - 0.04, y0 + 0.46, z0 - 0.078], [hw + 0.04, y0 + 0.46, z0 - 0.078], CARRETTO_UV.back, false, 0, 0, -1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  return g;
}
export const CARRETTO = CT;
export const raceCoachModel = () => carrozza();
export const carrettoModel = () => carretto();   // the cart and its horse as one geometry (the standing one, src/traffic/carretto.js, uses it too)

// One car of buildModels on its own, without a cabin: the one the player has taken (src/traffic/traffic.js takeVehicle), whose glass is as it was.
const ONE = { panda: () => hatch(PANDA), punto: () => hatch(PUNTO), smart: () => hatch(SMART), taxi, van };
export function buildModel(name) { return ONE[name] ? ONE[name]().geometry() : null; }

export function buildModels() {
  const g = b => b.geometry ? b.geometry() : b, vespaG = g(scooter());
  return {
    panda: g(hatch(PANDA)), punto: g(hatch(PUNTO)), smart: g(hatch(SMART)), taxi: g(taxi()), van: g(van()), bus: g(bus()), busOld: g(bus({ old: true })),
    vespa: vespaG, vespaB: vespaG, bummularu: g(scooterGas(GAS[0])), bummularuB: g(scooterGas(GAS[2])), apeBummuli: g(apeGas()),
    apePick: g(apePick('')), apeCrate: g(apePick('crates')), apeFood: g(apeFood()), apeFrutta: g(apeFrutta()), apeSfincione: g(apeSfincione()),
    carrozza: carrozza(), carrozzaTour: carrozza(true), carretto: carretto(),
  };
}

// Cars, Apes and the scooter parked along the kerbs. The optional lighter hubs are for previews.
export function buildParkedModels(lite = true) {
  LITE_WHEELS = lite;
  try { const g = b => b.geometry ? b.geometry() : b; return { panda: g(hatch(PANDA)), punto: g(hatch(PUNTO)), smart: g(hatch(SMART)), van: g(van()), ape: g(apePick('')), apetaxi: g(apeCalessino()), scooter: g(scooter()) }; } finally { LITE_WHEELS = false; }
}

// One material for every vehicle. Vertex colour gives the fixed parts; the instance colour only
// multiplies vertices whose `tint` attribute is 1 (the paintwork), so glass and tyres stay put.
const V4 = !THREE.ShaderChunk.color_pars_vertex.includes('vec3 vColor');
let SHARED = null;   // the parked cars (src/props/props.js), the traffic, the carretto and the races asked for one each: four materials with every parameter the same, so four runs
export function makeMaterial() {
  if (SHARE && SHARED) return SHARED;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tint;')
      .replace('#include <color_vertex>',
        // vColor became a vec4 in r180: initialise it as one when this three.js has the vec4 chunk
        `${V4 ? 'vColor = vec4(1.0);' : 'vColor = vec3(1.0);'}\n#ifdef USE_COLOR\nvColor.rgb *= color.rgb;\n#endif\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.0), instanceColor.xyz, tint);\n#endif`);
    surfTraffic(sh);   // what each vertex is made of (src/vehicles/surface.js): a model without the `surf` attribute reads zeros and is drawn as before
  };
  m.customProgramCacheKey = () => 'traffic-tint' + SURF_TRAFFIC_KEY;
  if (SHARE) SHARED = m;
  return m;
}

// LED destination displays for the bus: front, and both sides. Each quad has uv 0..1; the shader
// picks the atlas row from the per-instance `row` attribute (see traffic.js).
// coach: the team coach's (assets/traffic/models.js coach): the front one lies on the raked screen, under its top, the side ones in the first windows of the saloon.
export function busSignGeometry(coach = false) {
  const p = [], uv = [], f = 5.9, hw = 1.25;
  const quad = (a, b, c, d) => { p.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  const [ya, yb, za, zb, y0, y1, z0, z1] = coach ? [2.82, 3.08, f - 0.52, f - 0.61, 2.72, 2.96, 2.9, 4.3] : [2.72, 2.98, f + 0.036, f + 0.036, 2.46, 2.7, 3.4, 5.2];
  quad([-0.92, ya, za], [0.92, ya, za], [0.92, yb, zb], [-0.92, yb, zb]);                                                  // front, faces +z
  quad([hw + 0.012, y0, z0], [hw + 0.012, y0, z1], [hw + 0.012, y1, z1], [hw + 0.012, y1, z0]);                            // left side (+x), faces +x
  quad([-hw - 0.012, y0, z1], [-hw - 0.012, y0, z0], [-hw - 0.012, y1, z0], [-hw - 0.012, y1, z1]);                        // right side (-x), faces -x
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export { kind, MB, col, wheel, hatch, bus, coach, apePick, SEDAN, PUNTO, PANDA, DARK, GLASS, WHITE, BLACK, LAMP, TAIL, SKIN, CREW };
