// Traffic vehicle models, built in code at PS2 level (a few hundred to ~1500 triangles each).
// Local frame: +z is forward, +y up, origin at the centre of the footprint on the ground,
// the driver's right is -x. Each model is one non-indexed geometry with per-vertex colour and a
// `tint` attribute: 1 = multiplied by the per-instance colour (body paint), 0 = fixed colour.
import * as THREE from 'three';
import { entries } from '../../src/engine/assets/compiled.js';
import { PUBLIC_TRAFFIC_BODIES_ID, SPECIAL_TRAFFIC_MODELS_ID, TRAFFIC_CAR_BODIES_ID } from './car-body-schema.js';
import { SHARE } from '../../src/mat-share.js';

const cc = new Map();
const col = h => { let c = cc.get(h); if (!c) cc.set(h, c = new THREE.Color(h)); return c; };

class MB {
  constructor(flatHubs = false) { this.p = []; this.c = []; this.t = []; this.wp = []; this.flatHubs = flatHubs; this.wheelPivot = null; }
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
      if (this.animateWheels) this.wp.push(...(this.wheelPivot || [-1, -1, 0, 0]));
    }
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
        out.push(axis === 'x' ? [cx + s * len / 2, cy + u, cz + v] : axis === 'z'
          ? [cx + u, cy + v, cz + s * len / 2] : [cx + u, cy + s * len / 2, cz + v]);
      }
      return out;
    };
    const A = ring(-1), B = ring(1), ctr = [cx, cy, cz];
    for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; this.face([A[i], A[j], B[j], B[i]], ctr, c, tint); }
    this.face(A, ctr, c, tint); this.face(B, ctr, c, tint);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.t, 1));
    if (this.animateWheels) g.setAttribute('wheelPivot', new THREE.Float32BufferAttribute(this.wp, 4));
    g.computeVertexNormals(); // non-indexed: flat shading, which is what we want
    return g;
  }
}

const TYRE = col('#151517'), HUB = col('#a7aaae'), DARK = col('#222326'), GLASS = col('#27343d'), WHITE = col('#ffffff'),
  LAMP = col('#f1eedd'), TAIL = col('#9a1b1b');

function wheel(b, x, z, r, w, seg = 8, contoured = false) {
  if (contoured) {
    // A three-band tire gives the original cars a rounded shoulder while
    // retaining a single merged, wheel-animated traffic geometry.  The tread
    // radius compensates for the polygon's flat bottom so it meets the road.
    const treadRadius = r / Math.cos(Math.PI / seg);
    const rings = [[-0.5, 0.86], [-0.38, 1], [0.38, 1], [0.5, 0.86]].map(([axial, scale]) =>
      Array.from({ length: seg }, (_, i) => {
        const angle = i * Math.PI * 2 / seg + Math.PI / seg;
        return [x + axial * w, r + Math.cos(angle) * treadRadius * scale, z + Math.sin(angle) * treadRadius * scale];
      }));
    const center = [x, r, z];
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < seg; i++) {
      const j = (i + 1) % seg;
      b.face([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], center, TYRE, 0);
    }
    b.face(rings[0], center, TYRE, 0);
    b.face(rings[rings.length - 1], center, TYRE, 0);
  } else {
    b.cyl(x, r, z, r, w, TYRE, 0, seg);
  }
  if (b.flatHubs) { // parked hubs are outer discs
    const xo = x + Math.sign(x) * (w / 2 + 0.012), rr = r * 0.58, ring = [];
    for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2 + Math.PI / seg; ring.push([xo, r + Math.cos(a) * rr, z + Math.sin(a) * rr]); }
    b.face(ring, [x, r, z], HUB, 0);
    return;
  }
  b.cyl(x + Math.sign(x) * 0.012, r, z, r * 0.58, w, HUB, 0, seg);
}

function hubSlots(b, x, z, r, w, { count, orbit, halfLength, halfWidth, offset, color }) {
  const outer = x + Math.sign(x) * (w / 2 + offset);
  for (let i = 0; i < count; i++) {
    const a = i * 2 * Math.PI / count, c = Math.cos(a), s = Math.sin(a);
    const corner = (u, v) => [outer, r + r * (c * (orbit + u) - s * v), z + r * (s * (orbit + u) + c * v)];
    b.face([corner(-halfLength, -halfWidth), corner(halfLength, -halfWidth),
      corner(halfLength, halfWidth), corner(-halfLength, halfWidth)], [x, r, z], col(color), 0);
  }
}

function endPanel(b, z, x0, x1, y0, y1, color) {
  b.face([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, 0], col(color), 0);
}

// ---------- cars ----------
function hatch(body, flatHubs) {
  const b = new MB(flatHubs), hw = body.width / 2, f = body.length / 2, belt = body.beltHeight, H = body.height, a = hw - 0.04;
  b.animateWheels = !flatHubs;
  const shellFloor = 0.3, shellInset = 0.03;
  b.box(-hw + 0.1, hw - 0.1, 0.16, 0.36, -f + 0.2, f - 0.2, DARK);
  b.prism([-hw, hw, -f, f], shellFloor, [-hw + shellInset, hw - shellInset, -f + 0.04, f - 0.04], belt, WHITE, 1);
  const { hoodRise, trunkRise, seam: lidSeam } = profile.lids;
  function lid(z0, z1, [rise0, rise1], reverse = false) {
    b.wedge(-a, a, belt, z0, belt + rise0, z1, belt + rise1, WHITE, 1, 0.03);
    const { start, end, widthRatio, clearance, color } = lidSeam;
    const w = (a - 0.03) * widthRatio;
    const point = (x, t) => {
      if (reverse) t = 1 - t;
      return [x, belt + THREE.MathUtils.lerp(rise0, rise1, t) + clearance, THREE.MathUtils.lerp(z0, z1, t)];
    };
    b.face([point(-w, start), point(w, start), point(w, end), point(-w, end)], [0, belt, 0], col(color), 0);
  }
  lid(body.cabinFront, f - 0.04, hoodRise);
  if (body.trunk) lid(-f + 0.04, body.cabinRear, trunkRise, true);
  // glasshouse: dark glass loft, body-coloured roof and pillars
  const g = hw - 0.04, ti = body.roofInset;
  b.hexa([[-g, belt, body.cabinRear], [g, belt, body.cabinRear], [g, belt, body.cabinFront], [-g, belt, body.cabinFront],
    [-g + ti, H - 0.04, body.roofRear], [g - ti, H - 0.04, body.roofRear], [g - ti, H - 0.04, body.roofFront], [-g + ti, H - 0.04, body.roofFront]], GLASS, 0);
  b.prism([-g + ti - 0.02, g - ti + 0.02, body.roofRear - 0.03, body.roofFront + 0.03], H - 0.06, [-g + ti + 0.02, g - ti - 0.02, body.roofRear - 0.03, body.roofFront + 0.03], H, WHITE, 1);
  for (const s of [1, -1]) for (const [zb, zt] of [[body.cabinFront, body.roofFront], [body.cabinRear, body.roofRear]]) {
    const xb = s * (g + 0.01), xt = s * (g - ti + 0.01), xi = s * 0.06;
    b.hexa([[xb, belt, zb - 0.05], [xb - xi, belt, zb - 0.05], [xb - xi, belt, zb + 0.05], [xb, belt, zb + 0.05],
      [xt, H - 0.05, zt - 0.05], [xt - xi, H - 0.05, zt - 0.05], [xt - xi, H - 0.05, zt + 0.05], [xt, H - 0.05, zt + 0.05]], WHITE, 1);
  }
  // bumpers, lamps, grille, plates
  b.box(-hw + 0.02, hw - 0.02, 0.3, 0.56, f - 0.14, f + 0.03, DARK);
  b.box(-hw + 0.02, hw - 0.02, 0.3, 0.56, -f - 0.03, -f + 0.14, DARK);
  for (const s of [1, -1]) {
    b.box(s * 0.5 - 0.17, s * 0.5 + 0.17, belt - 0.26, belt - 0.06, f - 0.02, f + 0.03, LAMP);
    b.box(s * (hw - 0.22) - 0.17, s * (hw - 0.22) + 0.17, belt - 0.28, belt - 0.04, -f - 0.03, -f + 0.02, TAIL);
    b.box(s * (hw + 0.08) - 0.04, s * (hw + 0.08) + 0.04, belt + 0.1, belt + 0.22, body.cabinFront - 0.2, body.cabinFront - 0.02, DARK); // mirrors
  }
  b.box(-0.26, 0.26, belt - 0.2, belt - 0.07, f - 0.02, f + 0.04, DARK);
  b.box(-0.25, 0.25, 0.32, 0.4, -f - 0.04, -f + 0.01, col('#e9e6d8'));
  const wz = f - body.wheelOverhang, wheelWidth = 0.2;
  for (const s of [1, -1]) for (const z of [wz, -wz]) {
    const wx = s * (hw - 0.1);
    if (b.animateWheels) b.wheelPivot = [body.wheelRadius, z, z > 0 ? 1 : 0, wx];
    wheel(b, wx, z, body.wheelRadius, wheelWidth, 8, true);
    b.wheelPivot = null;
  }
  if (body.doors) {
    const { doors: { ends, split: splitRatio, clearance, seam, handle, pillar }, mirrorArm, markers, plates, hubSlots: slots, exhaust } = profile.hatchTrim;
    const rear = body.cabinRear + ends[0], front = body.cabinFront - ends[1];
    const split = rear + (front - rear) * splitRatio, fourDoors = body.doors === 4;
    const sideX = y => hw - shellInset * (y - shellFloor) / (belt - shellFloor) + clearance;
    for (const s of [1, -1]) {
      const sidePanel = (y0, y1, z0, z1, color) => b.face([
        [s * sideX(y0), y0, z0], [s * sideX(y0), y0, z1],
        [s * sideX(y1), y1, z1], [s * sideX(y1), y1, z0],
      ], [0, (y0 + y1) / 2, (z0 + z1) / 2], col(color), 0);
      for (const z of fourDoors ? [rear, split, front] : [rear, front]) {
        sidePanel(seam.sill, belt - seam.beltGap, z - seam.halfWidth, z + seam.halfWidth, seam.color);
      }
      sidePanel(seam.sill, seam.sill + seam.thickness, rear, front, seam.color);
      for (const z of fourDoors ? [rear + handle.starts[0], split + handle.starts[1]] : [rear + handle.starts[0]]) {
        sidePanel(belt + handle.height[0], belt + handle.height[1], z, z + handle.length, handle.color);
      }
      if (fourDoors) {
        const topZ = body.roofRear + (body.roofFront - body.roofRear) * splitRatio, w = pillar.halfWidth;
        b.face([[s * (g + clearance), belt, split - w], [s * (g + clearance), belt, split + w],
          [s * (g - ti + clearance), H - 0.04, topZ + w], [s * (g - ti + clearance), H - 0.04, topZ - w]],
        [0, (belt + H) / 2, split], col(pillar.color), pillar.tint);
      }
      const [x0, x1, y0, y1, z0, z1] = mirrorArm.bounds;
      b.box(s * (hw + (s > 0 ? x0 : x1)), s * (hw + (s > 0 ? x1 : x0)), belt + y0, belt + y1,
        body.cabinFront + z0, body.cabinFront + z1, col(mirrorArm.color));
      for (const [direction, x, [left, right, bottom, top]] of [[1, s * 0.5, markers.front], [-1, s * (hw - 0.22), markers.rear]]) {
        endPanel(b, direction * (f + markers.offset), x + left, x + right, belt + bottom, belt + top, markers.color);
      }
      for (const z of [wz, -wz]) {
        const wx = s * (hw - 0.1);
        if (b.animateWheels) b.wheelPivot = [body.wheelRadius, z, z > 0 ? 1 : 0, wx];
        hubSlots(b, wx, z, body.wheelRadius, wheelWidth, slots);
        b.wheelPivot = null;
      }
    }
    endPanel(b, f + plates.front.offset, ...plates.front.bounds, plates.front.color);
    const z = -f - 0.035, [x, y] = exhaust.at;
    b.cyl(x, y, z + exhaust.length / 2, exhaust.radius, exhaust.length, col(exhaust.color), 0, exhaust.segments, 'z');
    b.cyl(x, y, z, exhaust.radius * 0.7, 0.001, col(exhaust.opening), 0, exhaust.segments, 'z');
  }
  return b;
}
const profile = entries.find(({ definition }) => definition.id === TRAFFIC_CAR_BODIES_ID)?.definition;
if (!profile) throw new Error('Missing compiled traffic car bodies. Regenerate the asset catalog.');
const { panda: PANDA, punto: PUNTO, smart: SMART, sedan: SEDAN } = profile.models;

const { definition: { models: publicBodies, busDetails, busSigns, scooter: scooterProfile, ape, horseDrawn } } = entries.find(({ definition }) =>
  definition.id === PUBLIC_TRAFFIC_BODIES_ID);

function emitTrafficParts(builder, parts, roofHeight, jacket) {
  for (const piece of parts) {
    const { kind, tint } = piece;
    const color = piece.color === 'jacket' ? jacket : piece.color;
    if (kind === 'wheel') {
      const prev = builder.wheelPivot;
      if (builder.animateWheels) builder.wheelPivot = [piece.radius, piece.at[1], piece.at[1] > 0 ? 1 : 0, piece.at[0]];
      wheel(builder, ...piece.at, piece.radius, piece.width, piece.segments);
      builder.wheelPivot = prev;
    } else if (kind === 'cylinder') {
      builder.cyl(...piece.at, piece.radius, piece.length, col(color), tint, piece.segments, piece.axis);
    } else if (kind === 'loudspeaker') {
      emitShiftedParts(builder, ape.loudspeaker, piece.at);
    } else if (kind === 'cart-wheel') {
      cartWheel(builder, ...piece.at, piece.radius, col(piece.rim), col(piece.spokes));
    } else if (kind === 'wedge') {
      builder.wedge(...piece.bounds, col(color), tint, piece.inset);
    } else if (kind === 'prism') {
      builder.prism(piece.bottom, piece.floor, piece.top, piece.ceiling, col(color), tint);
    } else if (kind === 'quad') {
      builder.face(piece.vertices, [0, 0, 0], col(color), tint ?? 0);
    } else if (kind === 'hexa') {
      builder.hexa(piece.vertices, col(color), tint);
    } else {
      const [x0, x1, y0, y1, z0, z1] = piece.bounds;
      const y = piece.roofRelative ? roofHeight : 0, c = col(color);
      builder.box(x0, x1, y + y0, y + y1, z0, z1, c, tint);
      if (piece.mirrorX) builder.box(-x1, -x0, y + y0, y + y1, z0, z1, c, tint);
    }
  }
  return builder;
}

const taxi = () => emitTrafficParts(hatch(SEDAN), publicBodies.taxi, SEDAN.height);
function van(flatHubs) {
  const b = new MB(flatHubs);
  b.animateWheels = !flatHubs;
  const wheels = publicBodies.van.filter(piece => piece.kind === 'wheel');
  for (const piece of publicBodies.van) {
    if (b.animateWheels && piece.kind === 'cylinder' && piece.axis === 'x') {
      const match = wheels.find(w => Math.abs(w.radius - piece.at[1]) < 1e-4 &&
        Math.abs(w.at[1] - piece.at[2]) < 1e-4 && Math.sign(w.at[0]) === Math.sign(piece.at[0]));
      if (match) b.wheelPivot = [match.radius, match.at[1], match.at[1] > 0 ? 1 : 0, match.at[0]];
    }
    emitTrafficParts(b, [piece]);
    b.wheelPivot = null;
  }
  return b;
}
function bus() {
  const b = new MB(); b.animateWheels = true;
  emitTrafficParts(b, publicBodies.bus);
  const { seats, occupants, fittings, hubSlots: slots, hubCap, plate } = busDetails;
  // Seats and occupants are part of the opaque batch, not separate animated objects.
  for (const [x, z] of seats.positions) emitShiftedParts(b, seats.parts, [x, 0, z]);
  for (const { at: [x, z], shirt } of [occupants.driver, ...occupants.passengers]) {
    emitShiftedParts(b, [{ kind: 'box', bounds: occupants.torso, color: shirt }, ...occupants.parts], [x, 0, z]);
  }
  emitTrafficParts(b, fittings);
  for (const { kind, at, radius, width } of publicBodies.bus) if (kind === 'wheel') {
    const [x, z] = at;
    b.wheelPivot = [radius, z, z > 0 ? 1 : 0, x];
    hubSlots(b, x, z, radius, width, slots);
    b.cyl(x + Math.sign(x) * (width / 2 + hubCap.offset), radius, z, hubCap.radius, hubCap.length, col(hubCap.color), 0, hubCap.segments);
    b.wheelPivot = null;
  }
  busDoors(b);
  // No registration existed in the source: BUS is a neutral placeholder, not a fabricated plate number.
  const { glyphs, bounds: [x0, x1, y0, y1, z0, z1], pitch: [dx, dy], halfPixel: [px, py] } = plate;
  for (const s of [-1, 1]) {
    b.box(x0, x1, y0, y1, s > 0 ? z0 : -z1, s > 0 ? z1 : -z0, col(plate.color));
    for (let k = 0; k < glyphs.length; k++) for (let row = 0; row < 5; row++) {
      const y = plate.top - row * dy;
      const x = c => (x0 + x1) / 2 + s * (k * 4 + c - (glyphs.length * 4 - 1) / 2) * dx;
      for (let c = 0; c < 3;) {
        if (glyphs[k][row * 3 + c] !== '1') { c++; continue; }
        const start = x(c++);
        while (c < 3 && glyphs[k][row * 3 + c] === '1') c++;
        const end = x(c - 1);
        endPanel(b, s * (z1 + plate.clearance), Math.min(start, end) - px, Math.max(start, end) + px, y - py, y + py, plate.ink);
      }
    }
  }
  return b;
}

export function busGlassGeometry() {
  const b = emitTrafficParts(new MB(), busDetails.glass), doors = busDetails.doors;
  const openings = doors.openings.slice().sort((a, b) => a.z[0] - b.z[0]);
  let cursor = -5.4;
  const pane = (x, y0, y1, z0, z1) => b.face([[x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]], [0, 0, 0], WHITE, 0);
  for (const door of openings) {
    const [z0, z1] = door.z;
    if (z0 > cursor) pane(doors.sideX, 1.5, 2.4, cursor, z0);
    const mid = (z0 + z1) / 2, halfGap = doors.leafGap / 2, [y0, y1] = doors.paneY;
    const glassX = doors.sideX - doors.frameWidth / 2 - 0.006;
    pane(glassX, y0 + doors.bottomRail, y1, z0 + doors.frameWidth, mid - halfGap);
    pane(glassX, y0 + doors.bottomRail, y1, mid + halfGap, z1 - doors.frameWidth);
    cursor = z1;
  }
  if (cursor < 5.2) pane(doors.sideX, 1.5, 2.4, cursor, 5.2);
  return b.geometry();
}

export function buildBusPreviewGeometry() { return bus().geometry(); }

function busDoors(b) {
  const d = busDetails.doors, [zMin, zMax] = d.panelRange, [panelLow, panelHigh] = d.panelY;
  const [frameX0, frameX1] = [d.sideX - d.frameWidth / 2, d.sideX + d.frameWidth / 2];
  const openings = d.openings.slice().sort((a, b) => a.z[0] - b.z[0]);
  let cursor = zMin;
  for (const door of openings) {
    const [z0, z1] = door.z;
    if (z0 > cursor) b.box(-1.25, -1.13, panelLow, panelHigh, cursor, z0, WHITE, 1);
    const mid = (z0 + z1) / 2, halfGap = d.leafGap / 2, [paneLow, paneHigh] = d.paneY;
    const railTop = paneLow + d.bottomRail;
    const frame = (y0, y1, a, c, color = d.frameColor) => b.box(frameX0, frameX1, y0, y1, a, c, col(color));
    frame(railTop, paneHigh, z0, z0 + d.frameWidth);
    frame(railTop, paneHigh, z1 - d.frameWidth, z1);
    frame(railTop, paneHigh, mid - halfGap, mid + halfGap, d.sealColor);
    frame(paneHigh, paneHigh + d.frameWidth, z0, z1);
    frame(panelLow, railTop, z0, z1, d.frameColor);
    for (const z of [z0 + (mid - z0) * 0.82, mid + halfGap + (z1 - mid - halfGap) * 0.18]) {
      b.box(frameX0 - 0.004, frameX0, paneLow + 0.075, paneLow + 0.115, z, z + 0.14, col(d.sealColor));
    }
    for (const z of [
      (z0 + d.frameWidth + mid - halfGap) / 2,
      (mid + halfGap + z1 - d.frameWidth) / 2,
    ]) {
      if (door.role === 'board') {
        const s = d.iconSize, x = d.sideX - d.frameWidth / 2 - 0.018;
        b.face([[x, 1.9 + s * 0.48, z - s * 0.13], [x, 1.9 + s * 0.08, z - s * 0.13],
          [x, 1.9 + s * 0.08, z - s * 0.29], [x, 1.9 - s * 0.48, z],
          [x, 1.9 + s * 0.08, z + s * 0.29], [x, 1.9 + s * 0.08, z + s * 0.13],
          [x, 1.9 + s * 0.48, z + s * 0.13]], [0, 1.9, z], col(d.entryColor), 0);
      } else {
        const x = d.sideX - d.frameWidth / 2 - 0.018, y = 1.9, r = d.iconSize * 0.48;
        b.cyl(x, y, z, r, 0.012, col(d.exitColor), 0, 12, 'x');
        b.box(x - 0.008, x + 0.008, y - 0.026, y + 0.026, z - r * 0.72, z + r * 0.72, col(d.barColor));
      }
    }
    cursor = z1;
  }
  if (cursor < zMax) b.box(-1.25, -1.13, panelLow, panelHigh, cursor, zMax, WHITE, 1);
}

// ---------- two and three wheelers ----------
function scooter(helmet) {
  const { jacket, head } = helmet ? scooterProfile.helmeted : scooterProfile.open;
  const builder = emitTrafficParts(new MB(), scooterProfile.body, 0, jacket);
  return emitTrafficParts(builder, [head]);
}

export function apePick(load) {
  const builder = emitTrafficParts(new MB(), ape.cab);
  emitTrafficParts(builder, ape.pickup);
  return load === 'crates' || load === 'tarp' ? emitTrafficParts(builder, ape.loads[load]) : builder;
}

function apeVendor(name) {
  return emitTrafficParts(emitTrafficParts(new MB(), ape.cab), ape.vendors[name]);
}

function emitShiftedParts(builder, parts, [x, y, z]) {
  for (const piece of parts) {
    if (piece.kind === 'hexa') {
      builder.hexa(piece.vertices.map(([dx, dy, dz]) => [x + dx, y + dy, z + dz]), col(piece.color), piece.tint);
    } else if (piece.kind === 'prism') {
      const offset = ([x0, x1, z0, z1]) => [x + x0, x + x1, z + z0, z + z1];
      builder.prism(offset(piece.bottom), y + piece.floor, offset(piece.top), y + piece.ceiling, col(piece.color), piece.tint);
    } else {
      const [x0, x1, y0, y1, z0, z1] = piece.bounds;
      builder.box(x + x0, x + x1, y + y0, y + y1, z + z0, z + z1, col(piece.color), piece.tint);
    }
  }
}

// ---------- horse-drawn ----------
function horse(builder, z, plumage) {
  const { body, plume } = horseDrawn.horse;
  const origin = [0, 0, z];
  emitShiftedParts(builder, body, origin);
  if (plumage) emitShiftedParts(builder, plume, origin);
}

function carrozza(tour = false) {
  const { horseOffset, centerOffset, cabin, running } = horseDrawn.carriage;
  const builder = new MB();
  horse(builder, horseOffset, tour);
  emitTrafficParts(builder, cabin);
  emitTrafficParts(builder, tour ? horseDrawn.carriage.tour : horseDrawn.carriage.normal);
  emitTrafficParts(builder, running);
  return builder.geometry().translate(0, 0, centerOffset);
}

const CT = horseDrawn.cart.dimensions;
function ringSeg(b, x, cy, cz, r0, r1, a0, a1, t, c) {   // a piece of a wheel's rim, between radii r0 and r1 and angles a0 and a1, 2t thick across x
  const pt = (xx, r, a) => [xx, cy + Math.cos(a) * r, cz + Math.sin(a) * r];
  b.hexa([pt(x - t, r0, a0), pt(x - t, r0, a1), pt(x - t, r1, a1), pt(x - t, r1, a0), pt(x + t, r0, a0), pt(x + t, r0, a1), pt(x + t, r1, a1), pt(x + t, r1, a0)], c, 0);
}
function spoke(b, x, cy, cz, r0, r1, a, w, t, c) {   // a straight spoke from radius r0 to r1 at angle a, w wide, 2t thick
  const ca = Math.cos(a), sa = Math.sin(a), tx = -sa * w, tz = ca * w, pt = (xx, r, k) => [xx, cy + ca * r + tx * k, cz + sa * r + tz * k];
  b.hexa([pt(x - t, r0, -1), pt(x - t, r0, 1), pt(x - t, r1, 1), pt(x - t, r1, -1), pt(x + t, r0, -1), pt(x + t, r0, 1), pt(x + t, r1, 1), pt(x + t, r1, -1)], c, 0);
}
function cartWheel(b, x, cy, cz, r, yel, red) {
  const n = 10, ink = col('#16161a');
  for (let i = 0; i < n; i++) { const a0 = i / n * Math.PI * 2, a1 = (i + 1) / n * Math.PI * 2; ringSeg(b, x, cy, cz, r * 0.86, r, a0, a1 + 0.02, 0.05, yel); ringSeg(b, x, cy, cz, r * 0.78, r * 0.86, a0, a1 + 0.02, 0.03, red); }
  for (let i = 0; i < 6; i++) spoke(b, x, cy, cz, 0.08, r * 0.82, i / 6 * Math.PI * 2 + 0.26, 0.032, 0.03, red);
  b.cyl(x, cy, cz, 0.1, 0.2, yel, 0, 8); b.cyl(x + Math.sign(x) * 0.1, cy, cz, 0.05, 0.05, red, 0, 6); b.cyl(x, cy, cz, 0.03, 0.4, ink, 0, 5);
}
function carretto() {
  const builder = new MB();
  horse(builder, CT.HZ, true);
  emitTrafficParts(builder, horseDrawn.cart.parts);
  return builder.geometry().translate(0, 0, CT.SH);
}
// Where the painted boards go: the two sides, the dashboard facing the horse and the back board. uv rects (u0, v0, u1, v1) of the 512 x 256 texture, v up.
const CARRETTO_UV = { side: [0, 0.5, 1, 1], front: [0, 0, 0.5, 0.5], back: [0.5, 0, 1, 0.5] };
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
export const HORSE_DRAWN_SEATS = horseDrawn.seats;
export const carrettoModel = () => carretto();   // the cart and its horse as one geometry (the standing one, src/carretto.js, uses it too)
export const carriageModel = () => carrozza();

// The same hatch and van builders produce moving and parked variants.
export function buildParkedModels() {
  return buildStreetCars(true);
}

function buildStreetCars(flatHubs) {
  return {
    panda: hatch(PANDA, flatHubs).geometry(), punto: hatch(PUNTO, flatHubs).geometry(),
    smart: hatch(SMART, flatHubs).geometry(), van: van(flatHubs).geometry(),
  };
}

export function buildModels() {
  const { panda, punto, smart, van } = buildStreetCars(false);
  return {
    panda, punto, smart, taxi: taxi().geometry(), van, bus: bus().geometry(),
    vespa: scooter(true).geometry(), vespaB: scooter(false).geometry(),
    apePick: apePick('').geometry(), apeCrate: apePick('crates').geometry(),
    apeFood: apeVendor('food').geometry(), apeFrutta: apeVendor('fruit').geometry(), apeSfincione: apeVendor('sfincione').geometry(),
    carrozza: carriageModel(), carrozzaTour: carrozza(true), carretto: carrettoModel(),
  };
}

// One material for every vehicle. Vertex colour gives the fixed parts; the instance colour only
// multiplies vertices whose `tint` attribute is 1 (the paintwork), so glass and tyres stay put.
const V4 = !THREE.ShaderChunk.color_pars_vertex.includes('vec3 vColor');
let SHARED = null;   // the parked cars (src/props.js), the traffic, the carretto and the races asked for one each: four materials with every parameter the same, so four runs
export function makeMaterial() {
  if (SHARE && SHARED) return SHARED;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25 });
  m.defaultAttributeValues = { wheelPivot: [-1, -1, 0, 0], wheelSpin: [0], wheelSteer: [0], panelSlot: [0], panelOverride: [0, 0, 0, 0] };
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float tint;\nattribute vec4 wheelPivot;\nattribute float wheelSpin;\nattribute float wheelSteer;\nattribute float panelSlot;\nattribute vec4 panelOverride;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (wheelPivot.x >= 0.0) {
          if (wheelPivot.z < 1.5) {
            float cs = cos(wheelSpin), sn = sin(wheelSpin);
            vec2 radial = vec2(transformed.y - wheelPivot.x, transformed.z - wheelPivot.y);
            transformed.y = wheelPivot.x + cs * radial.x - sn * radial.y;
            transformed.z = wheelPivot.y + sn * radial.x + cs * radial.y;
          }
          if (wheelPivot.z > 0.5) {
            float st = sin(wheelSteer), ct = cos(wheelSteer);
            vec2 steer = vec2(transformed.x - wheelPivot.w, transformed.z - wheelPivot.y);
            transformed.x = wheelPivot.w + ct * steer.x + st * steer.y;
            transformed.z = wheelPivot.y - st * steer.x + ct * steer.y;
          }
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        if (wheelPivot.x >= 0.0) {
          if (wheelPivot.z < 1.5) {
            float cs = cos(wheelSpin), sn = sin(wheelSpin);
            objectNormal.yz = mat2(cs, sn, -sn, cs) * objectNormal.yz;
          }
          if (wheelPivot.z > 0.5) {
            float st = sin(wheelSteer), ct = cos(wheelSteer);
            objectNormal.xz = mat2(ct, -st, st, ct) * objectNormal.xz;
          }
        }`)
      .replace('#include <color_vertex>',
        // vColor became a vec4 in r180: initialise it as one when this three.js has the vec4 chunk
        `${V4 ? 'vColor = vec4(1.0);' : 'vColor = vec3(1.0);'}\n#ifdef USE_COLOR\nvColor.rgb *= color.rgb;\n#endif\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.0), instanceColor.xyz, tint);\n#endif\nif (panelSlot > 0.5 && abs(panelSlot - panelOverride.w) < 0.25) vColor.rgb = panelOverride.rgb;`);
  };
  m.customProgramCacheKey = () => 'traffic-tint-wheel-spin-panel-v3';
  if (SHARE) SHARED = m;
  return m;
}

// Two outward-facing side panels, optionally preceded by a front panel.
function vehiclePanelGeometry({ x, height: [y0, y1], length: [z0, z1] }, front) {
  const positions = [], uvs = [];
  const quad = (a, b, c, d) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  };
  if (front) {
    const { halfWidth, height: [low, high], z } = front;
    quad([-halfWidth, low, z], [halfWidth, low, z], [halfWidth, high, z], [-halfWidth, high, z]);
  }
  quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0]);
  quad([-x, y0, z1], [-x, y0, z0], [-x, y1, z0], [-x, y1, z1]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

// The shader selects the destination row from each bus instance's atlas index.
export const busSignGeometry = () => vehiclePanelGeometry(busSigns.sides, busSigns.front);

// Police variants and the team bus add parts to the same traffic bodies.
const { definition: { lightbar, decal, sedanKit, models: specialModels } } = entries.find(({ definition }) => definition.id === SPECIAL_TRAFFIC_MODELS_ID);
const baseModel = {
  sedan: () => hatch(SEDAN),
  pickup: () => apePick(''),
  'stand-up-scooter': () => new MB(),
  'city-bus': bus,
};
const heightAt = (height, roofRelative) => roofRelative ? SEDAN.height + height : height;
const lightbarMount = model => model.lightbar ?? (model.base === 'sedan' ? sedanKit.lightbar : undefined);
export const LIGHTBARS = Object.fromEntries(specialModels.map(model => [model.name, lightbarMount(model)]).filter(([, mount]) => mount).map(([name, { z, glow, roofRelative }]) =>
  [name, { y: heightAt(glow.y, roofRelative), z, x: glow.x }]));

function addLightbar(builder, { height, z, halfWidth, roofRelative }) {
  const { base, left, right, edge, baseDepth, coverDepth, baseHeight, coverTop, middle } = lightbar;
  const y = heightAt(height, roofRelative);
  builder.box(-halfWidth - edge, halfWidth + edge, y, y + baseHeight, z - baseDepth, z + baseDepth, col(base));
  builder.box(-halfWidth, -middle, y + baseHeight, y + coverTop, z - coverDepth, z + coverDepth, col(left));
  builder.box(middle, halfWidth, y + baseHeight, y + coverTop, z - coverDepth, z + coverDepth, col(right));
}

function buildModel(model) {
  const { base, parts } = model, mount = lightbarMount(model);
  const builder = baseModel[base]();
  emitTrafficParts(builder, parts, SEDAN.height);
  if (base === 'sedan') emitTrafficParts(builder, sedanKit.parts, SEDAN.height);
  if (mount) addLightbar(builder, mount);
  return builder.geometry();
}

export function buildPoliceModels() {
  return Object.fromEntries(specialModels.map(model => [model.name, buildModel(model)]));
}

export function makePoliceDecal(model, cap) {
  const { textureSize: [w, h], colors, border, label, labelY, font, roughness } = decal;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = colors.background; g.fillRect(0, 0, w, h);
  g.fillStyle = colors.border; g.fillRect(0, 0, w, border); g.fillRect(0, h - border, w, border);
  g.fillStyle = colors.text; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, w / 2, labelY);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const geometry = vehiclePanelGeometry({ x: decal.side, height: decal.heights, length: decal.length });
  geometry.computeVertexNormals();
  const m = new THREE.InstancedMesh(geometry, new THREE.MeshStandardMaterial({ map: tex, roughness, side: THREE.DoubleSide }), cap);
  m.instanceMatrix = model.instanceMatrix; m.count = 0; m.frustumCulled = false;
  return m;
}
