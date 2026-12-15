// Hand-shaped bodies for car families that are meant to be recognised (Manny, Dec 2026: "fairly realistic cars"). A family with "silhouette" in
// assets/vehicles/vehicle-families.json gets its body from here, not from the generic three-box of buildParametricCar (src/vehicles/parametric-vehicles.js).
// The body is a skin of flat panels over a dark core, in the same named groups and with the same materials as the generic one, so everything downstream
// is unchanged: the traffic bake (which panel takes the paint, the panel slots), the shell of the traffic cars, the worker prebake, the tests.
// Car frame like the rest: +z forward, +x the car's left, y up, the ground at 0. Each shape is drawn once per side and mirrored.

// What a shape draws on: flat convex polygons, each given to a named part ('group/mesh'). Skin (below) keeps them per part for the car families; the traffic's own
// hand-built cars (assets/traffic/models.js) draw the same shapes into their one coloured geometry.
export class Panels {
  // pts: a convex polygon in boundary order; out: a direction its front must face. Returns the points wound to face it.
  wound(pts, out) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    return nx * out[0] + ny * out[1] + nz * out[2] < 0 ? pts.slice().reverse() : pts;
  }
  // the same polygon on both sides of the car (x and the x of `out` mirrored)
  both(part, pts, out, partRight = part) {
    this.face(part, pts, out);
    this.face(partRight, pts.map(q => [-q[0], q[1], q[2]]), [-out[0], out[1], out[2]]);
  }
  // an axis-aligned box, all six faces or only those named in `faces` ('x+', 'y-', ...)
  box(part, x0, x1, y0, y1, z0, z1, faces) {
    const F = { 'x+': [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], 'x-': [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]],
      'y+': [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], 'y-': [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]],
      'z+': [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 'z-': [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]] };
    for (const k of faces || Object.keys(F)) this.face(part, F[k], [k[0] === 'x' ? (k[1] === '+' ? 1 : -1) : 0, k[0] === 'y' ? (k[1] === '+' ? 1 : -1) : 0, k[0] === 'z' ? (k[1] === '+' ? 1 : -1) : 0]);
  }
}

// Collects the polygons per part and turns each part into one non-indexed geometry (flat normals).
class Skin extends Panels {
  constructor(THREE) { super(); this.THREE = THREE; this.parts = new Map(); }
  face(part, pts, out) {
    const p = this.wound(pts, out);
    let list = this.parts.get(part); if (!list) this.parts.set(part, list = []);
    for (let i = 1; i < p.length - 1; i++) list.push(...p[0], ...p[i], ...p[i + 1]);
  }
  mesh(part, material) {
    const THREE = this.THREE, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.parts.get(part) || [], 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.name = part.split('/').pop().replace(/@.*/, '');
    return m;
  }
}

// The belly: what closes a car from below, so that nothing shows through it when it is seen from the road's level, in the air or on its roof. One dark sheet from
// flank to flank: level at the sill from the front of one arch to the back of the other, and under each overhang, a step higher (the foot of the nose or the tail),
// the outline of what is there: the bumper bar with its cut corners, or the nose itself. ends: [{ z0: the outer end of the well, y: the height under the overhang,
// out: [[x, z], ...] the half outline from there to the tip, x0: the half width at z0 where it is not the first of them }] for the nose and the tail. 14 triangles with cut corners, 10 without.
function belly(S, hw, y0, ends) {
  const D = [0, -1, 0], part = 'body/underbody', [F, R] = ends;
  S.face(part, [[-hw, y0, R.z0], [hw, y0, R.z0], [hw, y0, F.z0], [-hw, y0, F.z0]], D);
  for (const e of ends) {
    const x1 = e.x0 ?? e.out[0][0], o = [[x1, e.z0], ...e.out];
    S.face(part, [[-x1, y0, e.z0], [x1, y0, e.z0], [x1, e.y, e.z0], [-x1, e.y, e.z0]], [0, 0, e.z0 - o[o.length - 1][1] > 0 ? -1 : 1]);
    S.face(part, [...o.map(([x, z]) => [x, e.y, z]), ...o.slice().reverse().map(([x, z]) => [-x, e.y, z])], D);
  }
}

// The boxy little utility hatchback of the eighties that half of Sicily still drives: two flat boxes, upright glass all round, a near-vertical tailgate, trapezoid wheel
// arches, small wheels flush with tall narrow flanks, a broad band of grey plastic along the sills joining the two bumpers, square lamps either side of a black grille.
function utilityHatch(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, wr = f.wheelRadius;
  const hw = f.trackWidth / 2 + f.wheelWidth / 2 - 0.01;                 // the flank: the tyres sit flush with it
  const xi = f.trackWidth / 2 - f.wheelWidth / 2 - 0.035;                 // the dark core between the wheels
  const zF = L / 2 - 0.06, zR = -L / 2 + 0.06;                            // nose and tail panels (the bumpers stand 6 cm proud)
  const y0 = 0.17, yC = 0.36, yBump = 0.43, yB = f.beltlineHeight + 0.03, yNose = yB - 0.07, yRail = H - 0.06;   // sill, top of the plastic band, of the bumpers, waist, bonnet lip, cant rail
  const zS = zA - 0.29;                                                   // scuttle: the foot of the windscreen
  const gB = hw - 0.02, gT = hw - 0.1, rT = gT - 0.055;                   // half width of the glasshouse at the waist and at the cant rail, and of the flat of the roof
  const zWT = zS - 0.43, zHT = zR + 0.25, zHB = zR + 0.015;               // top of the windscreen, top and foot of the tailgate
  const zRf = zWT - 0.07, zRr = zHT + 0.06;                               // the flat of the roof
  const top = z => (z <= zS ? yB : yB - (z - zS) * ((yB - yNose) / (zF - zS)));   // the top edge of the flank: level along the waist, falling along the bonnet
  const a0 = wr + 0.05, a1 = wr - 0.1, yArch = 2 * wr + 0.055;            // wheel arch: half width at the sill and across its flat top, height of the top

  // ---- flanks, one side drawn and mirrored
  const X = [1, 0, 0];
  const flank = (part, zy, x = hw, partRight = part) => S.both(part, zy.map(([z, y]) => [x, y, z]), X, partRight);
  for (const zc of [zA, -zA]) {   // the three panels round each arch, and its dark walls
    const f0 = zc + a0, f1 = zc + a1, r1 = zc - a1, r0 = zc - a0;
    flank('body/lowerHull', [[f0, y0], [f0, top(f0)], [f1, top(f1)], [f1, yArch]]);
    flank('body/lowerHull', [[f1, yArch], [f1, top(f1)], [r1, top(r1)], [r1, yArch]]);
    flank('body/lowerHull', [[r1, yArch], [r1, top(r1)], [r0, top(r0)], [r0, y0]]);
    for (const [za, ya, zb, yb, out] of [[f0, y0, f1, yArch, [0, -0.5, -1]], [f1, yArch, r1, yArch, [0, -1, 0]], [r1, yArch, r0, y0, [0, -0.5, 1]]])
      S.both('body/underbody', [[hw, ya, za], [hw, yb, zb], [xi, yb, zb], [xi, ya, za]], out);
  }
  const zDf = zA - a0, zDr = zDf - 1.04, zQ = -zA + a0;                   // door front and rear edges, front of the rear arch
  flank('frontLeftDoor/doorPanel', [[zDf, yC], [zDf, yB], [zDr, yB], [zDr, yC]], hw, 'frontRightDoor/doorPanel');
  flank('body/lowerHull', [[zDr, yC], [zDr, yB], [zQ, yB], [zQ, yC]]);                                   // rear quarter
  flank('body/sideCladding', [[zDf, y0], [zDf, yC], [zQ, yC], [zQ, y0]]);                                 // the plastic band along the sill
  flank('body/lowerHull', [[zA + a0, yBump], [zA + a0, top(zA + a0)], [zF, yNose], [zF, yBump]]);         // front wing ahead of the arch
  flank('body/lowerHull', [[-zA - a0, yBump], [-zA - a0, yB], [zR, yB], [zR, yBump]]);                    // tail corner behind the arch
  // door shut lines and handle, the side repeater, the waist ledge
  for (const z of [zDf - 0.012, zDr]) flank('body/doorSeam', [[z, yC], [z, yB], [z + 0.012, yB], [z + 0.012, yC]], hw + 0.003);
  flank('frontLeftDoor/doorHandle', [[zDr + 0.07, yB - 0.13], [zDr + 0.07, yB - 0.09], [zDr + 0.2, yB - 0.09], [zDr + 0.2, yB - 0.13]], hw + 0.004, 'frontRightDoor/doorHandle');
  flank('body/indicators', [[zF - 0.02, yNose - 0.2], [zF - 0.02, yNose - 0.08], [zF - 0.13, yNose - 0.08], [zF - 0.13, yNose - 0.2]], hw + 0.004);
  S.both('body/lowerHull', [[hw, yB, zS], [gB, yB, zS], [gB, yB, zHB], [hw, yB, zR]], [0, 1, 0]);

  // ---- glasshouse: the side plane leans in from the waist (gB) to the cant rail (gT)
  const side = (part, zy, partRight = part) => S.both(part, zy.map(([z, y]) => [gB + (gT - gB) * (y - yB) / (yRail - yB), y, z]), X, partRight);
  const lean = (zb, zt, y) => zb + (zt - zb) * (y - yB) / (yRail - yB);    // z along a raked edge at height y
  const zAp = 0.075, zBp = zDr + 0.05, zCb = zHB + 0.3, zCt = zHT + 0.2, yG = yB + 0.035;   // A post width, B post, the front edge of the C post; the glass starts a little above the waist
  side('body/frontPillar', [[zS, yB], [zWT, yRail], [zWT - zAp, yRail], [zS - zAp, yB]]);
  side('frontLeftDoor/doorPanel', [[zS - zAp, yB], [lean(zS - zAp, zWT - zAp, yG), yG], [zBp, yG], [zBp, yB]], 'frontRightDoor/doorPanel');
  side('frontLeftDoor/doorWindow', [[lean(zS - zAp, zWT - zAp, yG), yG], [zWT - zAp, yRail], [zBp, yRail], [zBp, yG]], 'frontRightDoor/doorWindow');
  side('body/rearPillar', [[zBp, yB], [zBp, yRail], [zBp - 0.06, yRail], [zBp - 0.06, yB]]);
  side('body/rearPillar', [[zBp - 0.06, yB], [zBp - 0.06, yG], [lean(zCb, zCt, yG), yG], [zCb, yB]]);
  side('body/quarterWindow', [[zBp - 0.06, yG], [zBp - 0.06, yRail], [zCt, yRail], [lean(zCb, zCt, yG), yG]]);
  side('body/rearPillar', [[zCb, yB], [zCt, yRail], [zHT, yRail], [zHB, yB]]);
  // windscreen between its posts, tailgate glass in its frame
  const wB = gB - 0.055, wT = gT - 0.05;
  S.face('body/windshield', [[-wB, yB, zS], [wB, yB, zS], [wT, yRail, zWT], [-wT, yRail, zWT]], [0, 0.6, 1]);
  S.both('body/frontPillar', [[wB, yB, zS], [gB, yB, zS], [gT, yRail, zWT], [wT, yRail, zWT]], [0, 0.6, 1]);
  const hy = y => zHB + (zHT - zHB) * (y - yB) / (yRail - yB), hx = y => gB + (gT - gB) * (y - yB) / (yRail - yB), yH = yB + 0.07;
  S.face('body/rearWindshield', [[-hx(yH) + 0.07, yH, hy(yH)], [hx(yH) - 0.07, yH, hy(yH)], [gT - 0.07, yRail, zHT], [-gT + 0.07, yRail, zHT]], [0, 0.4, -1]);
  S.both('trunk/trunkPanel', [[hx(yH) - 0.07, yH, hy(yH)], [hx(yH), yH, hy(yH)], [gT, yRail, zHT], [gT - 0.07, yRail, zHT]], [0, 0.4, -1]);
  S.face('trunk/trunkPanel', [[-gB, yB, zHB], [gB, yB, zHB], [hx(yH), yH, hy(yH)], [-hx(yH), yH, hy(yH)]], [0, 0.4, -1]);
  // roof: a flat lid with canted edges all round
  S.face('roof/roofPanel', [[-rT, H, zRf], [rT, H, zRf], [rT, H, zRr], [-rT, H, zRr]], [0, 1, 0]);
  S.face('roof/roofPanel', [[-gT, yRail, zWT], [gT, yRail, zWT], [rT, H, zRf], [-rT, H, zRf]], [0, 1, 1]);
  S.face('roof/roofPanel', [[-gT, yRail, zHT], [gT, yRail, zHT], [rT, H, zRr], [-rT, H, zRr]], [0, 1, -1]);
  S.both('roof/roofPanel', [[gT, yRail, zWT], [gT, yRail, zHT], [rT, H, zRr], [rT, H, zRf]], [1, 1, 0]);

  // ---- bonnet, nose, tail
  S.face('hood/hoodPanel', [[-hw, yB, zS], [hw, yB, zS], [hw, yNose, zF], [-hw, yNose, zF]], [0, 1, 0]);
  S.face('body/lowerHull', [[-hw, yBump, zF], [hw, yBump, zF], [hw, yNose, zF], [-hw, yNose, zF]], [0, 0, 1]);
  const yL0 = yNose - 0.21, yL1 = yNose - 0.05, zf = zF + 0.006;
  S.face('body/grille', [[-hw + 0.015, yL0 - 0.012, zf], [hw - 0.015, yL0 - 0.012, zf], [hw - 0.015, yL1 + 0.012, zf], [-hw + 0.015, yL1 + 0.012, zf]], [0, 0, 1]);   // the black band the lamps sit in
  for (const k of [1, 2]) S.face('body/grilleBars', [[-0.4, yL0 + k * 0.053 - 0.008, zf + 0.004], [0.4, yL0 + k * 0.053 - 0.008, zf + 0.004], [0.4, yL0 + k * 0.053 + 0.008, zf + 0.004], [-0.4, yL0 + k * 0.053 + 0.008, zf + 0.004]], [0, 0, 1]);
  S.face('body/headlight_L', [[0.43, yL0, zf + 0.004], [hw - 0.03, yL0, zf + 0.004], [hw - 0.03, yL1, zf + 0.004], [0.43, yL1, zf + 0.004]], [0, 0, 1]);
  S.face('body/headlight_R', [[-0.43, yL0, zf + 0.004], [-hw + 0.03, yL0, zf + 0.004], [-hw + 0.03, yL1, zf + 0.004], [-0.43, yL1, zf + 0.004]], [0, 0, 1]);
  S.face('trunk/trunkPanel', [[-hw, yBump, zR], [hw, yBump, zR], [hw, yB, zR], [-hw, yB, zR]], [0, 0, -1]);
  const zr = zR - 0.008;
  S.both('body/grille', [[hw - 0.265, yB - 0.315, zR - 0.004], [hw - 0.015, yB - 0.315, zR - 0.004], [hw - 0.015, yB - 0.025, zR - 0.004], [hw - 0.265, yB - 0.025, zR - 0.004]], [0, 0, -1]);   // lamp bezels
  S.face('body/rearLight_L', [[hw - 0.25, yB - 0.3, zr], [hw - 0.03, yB - 0.3, zr], [hw - 0.03, yB - 0.04, zr], [hw - 0.25, yB - 0.04, zr]], [0, 0, -1]);
  S.face('body/rearLight_R', [[-hw + 0.25, yB - 0.3, zr], [-hw + 0.03, yB - 0.3, zr], [-hw + 0.03, yB - 0.04, zr], [-hw + 0.25, yB - 0.04, zr]], [0, 0, -1]);
  S.both('body/indicators', [[hw - 0.25, yB - 0.3, zr - 0.002], [hw - 0.03, yB - 0.3, zr - 0.002], [hw - 0.03, yB - 0.22, zr - 0.002], [hw - 0.25, yB - 0.22, zr - 0.002]], [0, 0, -1]);
  S.face('body/plate', [[-0.24, yBump + 0.05, zr], [0.24, yBump + 0.05, zr], [0.24, yBump + 0.16, zr], [-0.24, yBump + 0.16, zr]], [0, 0, -1]);
  S.face('body/plate', [[-0.2, yBump - 0.14, L / 2 + 0.004], [0.2, yBump - 0.14, L / 2 + 0.004], [0.2, yBump - 0.04, L / 2 + 0.004], [-0.2, yBump - 0.04, L / 2 + 0.004]], [0, 0, 1]);

  // ---- bumpers of grey plastic: a bar with cut corners, and a return along the flank to the wheel arch
  for (const [part, s, zP, zArch] of [['frontBumper/frontBumperMain', 1, zF, zA + a0], ['rearBumper/rearBumperMain', -1, zR, -zA - a0]]) {
    const zo = zP + s * 0.06, xb = hw + 0.015, yb = y0 + 0.04, out = [0, 0, s];
    S.face(part, [[-xb + 0.07, yb, zo], [xb - 0.07, yb, zo], [xb - 0.07, yBump, zo], [-xb + 0.07, yBump, zo]], out);
    S.both(part, [[xb - 0.07, yb, zo], [xb, yb, zP - s * 0.02], [xb, yBump, zP - s * 0.02], [xb - 0.07, yBump, zo]], [1, 0, s]);
    S.both(part, [[xb, yb, zP - s * 0.02], [xb, yb, zArch], [xb, yBump, zArch], [xb, yBump, zP - s * 0.02]], X);
    S.face(part, [[-xb + 0.07, yBump, zo], [xb - 0.07, yBump, zo], [xb, yBump, zP - s * 0.02], [-xb, yBump, zP - s * 0.02]], [0, 1, 0]);
    S.both(part, [[xb, yBump, zP - s * 0.02], [xb, yBump, zArch], [hw, yBump, zArch], [hw, yBump, zP - s * 0.02]], [0, 1, 0]);
    S.both(part, [[xb, yb, zArch], [xb, yBump, zArch], [hw, yBump, zArch], [hw, yb, zArch]], [0, 0, -s]);
  }
  // ---- dark core (wheel wells, floor), mirrors, exhaust
  S.box('body/underbody', -xi, xi, y0, yB - 0.1, -zA - a0, zA + a0, ['x+', 'x-', 'z+', 'z-']);   // (from arch to arch: under the overhangs the belly is a step higher)
  belly(S, hw, y0, [1, -1].map(s => ({ z0: s * (zA + a0), y: y0 + 0.04, out: [[hw + 0.015, (s > 0 ? zF : zR) - s * 0.02], [hw - 0.055, (s > 0 ? zF : zR) + s * 0.06]] })));
  S.box('mirrors/mirror_L', hw - 0.01, hw + 0.1, yB + 0.03, yB + 0.13, zS - 0.2, zS - 0.14);
  S.box('mirrors/mirror_R', -hw - 0.1, -hw + 0.01, yB + 0.03, yB + 0.13, zS - 0.2, zS - 0.14);
  const [ex, ey] = f.exhaust?.position || [0.4, 0.2];
  S.box('body/exhaust', ex - 0.03, ex + 0.03, ey - 0.03, ey + 0.03, zR - 0.09, zR + 0.1, ['x+', 'x-', 'y+', 'y-', 'z-']);
}

// =====================================================================================================================================================
// THE GENERAL BODY. A car is its side view swept across its width: the shoulder line `sh` (the top edge of the flank from the nose to the tail: bonnet, waist,
// boot), the cant rail `rail` (the edge of the roof over the side glass), the posts between the panes, the two wheel arches. Polylines are [[z, y], ...] with z
// falling (nose first). shaped() draws the flanks in strips between every corner of those lines, the wells behind the arches, the bonnet, nose, deck and tail across
// the car, the glasshouse leaning in to the roof, the roof with canted edges, bumpers, mirrors, door seams and handles, and hands back what a shape needs to place
// its lamps and grille. `lite` (the cars parked along the kerbs) leaves out what is not seen from the road.
const at = (pl, z) => {
  if (z >= pl[0][0]) return pl[0][1];
  for (let i = 0; i < pl.length - 1; i++) { const [za, ya] = pl[i], [zb, yb] = pl[i + 1]; if (z >= zb) return ya + (yb - ya) * (za - z) / (za - zb || 1); }
  return pl[pl.length - 1][1];
};
const rectZ = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];

function shaped(S, f, o) {
  const zA = f.wheelbase / 2, wr = f.wheelRadius, lite = !!f.lite;
  const hw = f.trackWidth / 2 + f.wheelWidth / 2 - 0.01, xi = f.trackWidth / 2 - f.wheelWidth / 2 - 0.035;   // the flank (the tyres sit flush with it) and the back of the wheel wells
  const { zF, zR, y0, yB, sh, rail, zS, zHB } = o, zWT = rail[0][0], zHT = rail[rail.length - 1][0], X = [1, 0, 0];
  const [cF, cFx] = o.chamferF || [0, 0], [cR, cRx] = o.chamferR || [0, 0];                                   // the corners cut in plan: from how far back, and how much of the half width
  const hwAt = z => (cF && z > zF - cF ? hw - (z - zF + cF) / cF * cFx : cR && z < zR + cR ? hw - (zR + cR - z) / cR * cRx : hw);
  // ---- wheel arches: a trapezoid, or n chords of a circle a little larger than the tyre
  const archPts = zc => {
    if (o.arch === 'trap') { const a0 = wr + 0.05, a1 = wr - 0.1, ya = 2 * wr + 0.055; return [[zc + a0, y0], [zc + a1, ya], [zc - a1, ya], [zc - a0, y0]]; }
    const n = lite ? o.arch || 4 : Math.max(8,o.arch || 4), ra = wr + ((o.arch || 4) > 4 ? 0.055 : 0.07), t0 = Math.asin((y0 - wr) / ra), pts = [];
    for (let i = 0; i <= n; i++) { const t = t0 + (Math.PI - 2 * t0) * i / n; pts.push([zc + ra * Math.cos(t), wr + ra * Math.sin(t)]); }
    return pts;
  };
  const fa = archPts(zA), ra = archPts(-zA), zf0 = fa[0][0], zf1 = fa[fa.length - 1][0], zr0 = ra[0][0], zr1 = ra[ra.length - 1][0];
  const yBF = o.yBF ?? y0 + 0.04, yBR = o.yBR ?? y0 + 0.04, yC = o.yC ?? y0;                                   // where the flank ends below: ahead of the front arch, behind the rear one, between them
  const bot = z => (z > zf0 ? yBF : z > zf1 ? at(fa, z) : z > zr0 ? yC : z > zr1 ? at(ra, z) : yBR);
  // ---- flanks: a strip between every two corners of the outline
  const zDf = o.zDf ?? zf1 - 0.02, zDr = zDf - o.door, zD2 = o.door2 ? zDr - o.door2 : null;
  const cuts = [zF, zR, zF - cF, zR + cR, zDf, zDr, ...sh.map(p => p[0]), ...fa.map(p => p[0]), ...ra.map(p => p[0])].filter(z => z <= zF + 1e-6 && z >= zR - 1e-6).sort((a, b) => b - a).filter((z, i, a) => !i || a[i - 1] - z > 1e-4);
  for (let i = 0; i < cuts.length - 1; i++) {
    const z1 = cuts[i], z2 = cuts[i + 1], zm = (z1 + z2) / 2, door = zm < zDf && zm > zDr, b1 = bot(z1 - 1e-5), b2 = bot(z2 + 1e-5), t1 = at(sh, z1), t2 = at(sh, z2);
    if (t1 - b1 < 0.004 && t2 - b2 < 0.004) continue;
    S.both(door ? 'frontLeftDoor/doorPanel' : 'body/lowerHull', [[hwAt(z1), b1, z1], [hwAt(z1), t1, z1], [hwAt(z2), t2, z2], [hwAt(z2), b2, z2]], X, door ? 'frontRightDoor/doorPanel' : 'body/lowerHull');
  }
  if (o.yC) S.both('body/sideCladding', [[hw, y0, zf1], [hw, yC, zf1], [hw, yC, zr0], [hw, y0, zr0]], X);
  // ---- wheel wells (dark), closed at the back by a wall the shape of the arch; the floor
  for (const [k, a] of [fa, ra].entries()) {
    const zc = k ? -zA : zA;
    for (let i = 0; i < a.length - 1; i++) { const [za, ya] = a[i], [zb, yb] = a[i + 1]; S.both('body/underbody', [[hwAt(za), ya, za], [hwAt(zb), yb, zb], [xi, yb, zb], [xi, ya, za]], [0, wr - (ya + yb) / 2, zc - (za + zb) / 2]); }
    S.both('body/underbody', a.map(([z, y]) => [xi, y, z]), X);
  }
  // the belly (a parked car has it too: it is seen when one is thrown into the air)
  const under = (s, zP, z0, st, yEnd, c) => {   // (a cut corner may begin behind the arch's end, on the smallest cars)
    const zc = zP - s * (st && !st.blade ? Math.max(c, 0.02) : c), mid = (zc - z0) * s > 1e-3;
    if (st && !st.blade) { const d = 0.015; return { z0, y: y0 + 0.04, out: [...(mid ? [[hw + d, zc]] : []), [c ? hwAt(zP) + d : hw + d - 0.07, zP + s * 0.06]], x0: mid ? hw + d : hwAt(z0) + d }; }
    return { z0, y: yEnd, out: [...(c && mid ? [[hw, zc]] : []), [hwAt(zP), zP]], x0: hwAt(z0) };
  };
  belly(S, hw, y0, [under(1, zF, Math.max(...fa.map(p => p[0])), o.bumperF, yBF, cF), under(-1, zR, Math.min(...ra.map(p => p[0])), o.bumperR, yBR, cR)]);   // (a round arch bulges past its foot)
  // ---- across the car: nose, bonnet, the ledge of the waist, deck, tail
  const brk = [zF - cF, zR + cR];
  for (let i = 0; i < sh.length - 1; i++) {
    const [za, ya] = sh[i], [zb, yb] = sh[i + 1], front = zb >= zS - 1e-6; if (!front && za > zHB + 1e-6) continue;
    const zs = [za, ...brk.filter(z => z < za - 1e-4 && z > zb + 1e-4), zb], steep = Math.abs(ya - yb) > Math.abs(za - zb) * 1.2;
    for (let k = 0; k < zs.length - 1; k++) { const z1 = zs[k], z2 = zs[k + 1], y1 = at(sh, z1), y2 = at(sh, z2);
      S.face(front ? (steep ? 'body/lowerHull' : 'hood/hoodPanel') : 'trunk/trunkPanel', [[-hwAt(z1), y1, z1], [hwAt(z1), y1, z1], [hwAt(z2), y2, z2], [-hwAt(z2), y2, z2]], [0, z1 - z2, y2 - y1]); }
  }
  const yn = sh[0][1], yt = sh[sh.length - 1][1];
  if (yn > yBF + 0.004) S.face('body/lowerHull', rectZ(-hwAt(zF), hwAt(zF), yBF, yn, zF), [0, 0, 1]);
  if (yt > yBR + 0.004) S.face('trunk/trunkPanel', rectZ(-hwAt(zR), hwAt(zR), yBR, yt, zR), [0, 0, -1]);
  const gB = o.gB ?? hw - 0.02, gT = o.gT ?? hw - 0.1, yTop = Math.max(...rail.map(p => p[1]));                 // half width of the glasshouse at the waist and at the top of the cant rail
  S.both('body/lowerHull', [[hwAt(zS), yB, zS], [gB, yB, zS], [gB, yB, zHB], [hwAt(zHB), yB, zHB]], [0, 1, 0]);
  // ---- glasshouse sides: posts and panes between edges that run from the waist to the cant rail; the side plane leans in
  const xs = y => gB + (gT - gB) * (y - yB) / (yTop - yB), yG = yB + (o.sill ?? 0.035), P3 = (z, y) => [xs(y), y, z];
  const edge = (zb, zt) => { const yt2 = at(rail, zt); return { zt, yt: yt2, z: y => zb + (zt - zb) * (y - yB) / (yt2 - yB) }; };
  const wA = o.wA ?? 0.075, E = [edge(zS, zWT), edge(zS - wA, zWT - wA)];
  for (const p of o.posts || []) { const zb = p.at === 'B' ? zDr + 0.05 : p.at === 'C' ? zD2 + 0.05 : p.zb, zt = p.zt ?? zb; E.push(edge(zb, zt), edge(zb - p.w, zt - p.w)); }
  E.push(edge(o.tailPost.zb, o.tailPost.zt), edge(zHB, zHT));
  S.both('body/rearPillar', [P3(zS, yB), P3(E[0].z(yG), yG), P3(E[E.length - 1].z(yG), yG), P3(zHB, yB)], X);
  for (let k = 0; k < E.length - 1; k++) {
    const a = E[k], b = E[k + 1], pane = k % 2 === 1, j = (k - 1) / 2;
    if (Math.abs(a.zt - b.zt) < 1e-4 && Math.abs(a.z(yG) - b.z(yG)) < 1e-4) continue;
    const pts = [P3(a.z(yG), yG), P3(a.zt, a.yt), ...rail.filter(([z]) => z < a.zt - 1e-4 && z > b.zt + 1e-4).map(([z, y]) => P3(z, y)), P3(b.zt, b.yt), P3(b.z(yG), yG)];
    const glass = pane && !(o.blankFrom != null && j >= o.blankFrom), part = !glass ? (k ? 'body/rearPillar' : 'body/frontPillar') : j === 0 ? 'frontLeftDoor/doorWindow' : 'body/quarterWindow';
    S.both(part, pts, X, part === 'frontLeftDoor/doorWindow' ? 'frontRightDoor/doorWindow' : part);
  }
  // ---- windscreen between its posts; the rear glass in its frame (or a blank panel: the vans)
  const pw = 0.055, yR0 = rail[0][1], yRN = rail[rail.length - 1][1], wB = gB - pw, wT = xs(yR0) - pw, ws = [0, zS - zWT, yR0 - yB];
  S.face('body/windshield', [[-wB, yB, zS], [wB, yB, zS], [wT, yR0, zWT], [-wT, yR0, zWT]], ws);
  S.both('body/frontPillar', [[wB, yB, zS], [gB, yB, zS], [xs(yR0), yR0, zWT], [wT, yR0, zWT]], ws);
  const rs = [0, zHT - zHB, yB - yRN], rp = o.hatch ? 'trunk/trunkPanel' : 'body/rearPillar', hz = y => zHB + (zHT - zHB) * (y - yB) / (yRN - yB);
  if (o.rearGlass === false) S.face('trunk/trunkPanel', [[-gB, yB, zHB], [gB, yB, zHB], [xs(yRN), yRN, zHT], [-xs(yRN), yRN, zHT]], rs);
  else {
    const fw = o.rearFrame ?? 0.07, yH = yB + (o.rearSill ?? 0.07), zH = hz(yH), xH = xs(yH), xN = xs(yRN);
    S.face('body/rearWindshield', [[-xH + fw, yH, zH], [xH - fw, yH, zH], [xN - fw, yRN, zHT], [-xN + fw, yRN, zHT]], rs);
    S.both(o.pillarLamps ? 'body/rearLight_L' : rp, [[xH - fw, yH, zH], [xH, yH, zH], [xN, yRN, zHT], [xN - fw, yRN, zHT]], rs, o.pillarLamps ? 'body/rearLight_R' : rp);
    S.face(rp, [[-gB, yB, zHB], [gB, yB, zHB], [xH, yH, zH], [-xH, yH, zH]], rs);
  }
  // ---- roof: a lid a little above the rails, with canted edges all round
  const crown = o.crown ?? 0.06, rT = o.rT ?? gT - 0.055, n = rail.length, zi = i => rail[i][0] + (i === 0 ? -0.07 : i === n - 1 ? 0.06 : 0);
  // Pressed roof shoulders and a shallow transverse crown. The same sections close
  // against both screens. Parked cars keep the two original folds.
  const ribs = rail.map(([z,y],i) => {
    const x = xs(y), end = zi(i);
    const rim = [x,y,z], top = [rT,y+crown,end];
    if (lite) return [rim,top];
    return [rim, [x+(rT-x)*.33,y+crown*.61,z+(end-z)*.42],
      [rT,y+crown*.86,end], [rT*.66,y+crown,end], [0,y+crown*1.14,end]];
  });
  for (let i = 0; i < n-1; i++) {
    const a = ribs[i], b = ribs[i+1];
    for (let j=1; j<a.length; j++)
      S.both('roof/roofPanel',[a[j-1],b[j-1],b[j],a[j]],[1,1,0]);
    if (lite) S.face('roof/roofPanel',[a[1],b[1],[-rT,b[1][1],b[1][2]],[-rT,a[1][1],a[1][2]]],[0,1,0]);
  }
  for (const i of [0,n-1]) {
    const row = ribs[i], base = [0,rail[i][1],rail[i][0]], dir = [0,1,i ? -1 : 1];
    if (lite) {
      S.face('roof/roofPanel',[row[0],row[1],[-rT,row[1][1],row[1][2]],[-row[0][0],row[0][1],row[0][2]]],dir);
      continue;
    }
    for (let j=1; j<row.length; j++) S.both('roof/roofPanel',[base,row[j-1],row[j]],dir);
  }
  // ---- bumpers: a bar of plastic with cut corners and a return along the flank to the wheel arch, or a thin blade
  const bumper = (part, s, zP, zArch, st, yt) => {
    if (!st) return;
    if (st.blade) { const [ya, yb] = st.blade, xN = hwAt(zP) + 0.03; S.box(part.replace('Main', 'Blade'), -xN, xN, ya, yb, s > 0 ? zP - 0.02 : zP - 0.07, s > 0 ? zP + 0.07 : zP + 0.02, ['x+', 'x-', 'y+', 'y-', s > 0 ? 'z+' : 'z-']); return; }
    const c = s > 0 ? cF : cR, yb = y0 + 0.04, zo = zP + s * 0.06, xb = hw + 0.015, zc = zP - s * Math.max(c, 0.02), xN = c ? hwAt(zP) + 0.015 : xb - 0.07;
    S.face(part, [[-xN, yb, zo], [xN, yb, zo], [xN, yt, zo], [-xN, yt, zo]], [0, 0, s]);
    S.both(part, [[xN, yb, zo], [xb, yb, zc], [xb, yt, zc], [xN, yt, zo]], [1, 0, s]);
    S.both(part, [[xb, yb, zc], [xb, yb, zArch], [xb, yt, zArch], [xb, yt, zc]], X);
    S.face(part, [[-xN, yt, zo], [xN, yt, zo], [xb, yt, zc], [-xb, yt, zc]], [0, 1, 0]);
    if (!lite) { S.both(part, [[xb, yt, zc], [xb, yt, zArch], [hw, yt, zArch], [hw, yt, zc]], [0, 1, 0]); S.both(part, [[xb, yb, zArch], [xb, yt, zArch], [hw, yt, zArch], [hw, yb, zArch]], [0, 0, -s]); }
  };
  bumper('frontBumper/frontBumperMain', 1, zF, zf0, o.bumperF, yBF); bumper('rearBumper/rearBumperMain', -1, zR, zr1, o.bumperR, yBR);
  // ---- mirrors, exhaust, door shut lines and handles
  const flank = (part, z1, z2, ya, yb, partR = part, dx = 0.006) => S.both(part, [[hw + dx, ya, z1], [hw + dx, yb, z1], [hw + dx, yb, z2], [hw + dx, ya, z2]], X, partR);
  const mz = o.zMirror ?? zS - 0.2, my = yB + 0.03;
  S.box('mirrors/mirror_L', hw - 0.01, hw + 0.1, my, my + 0.1, mz, mz + 0.06, lite && ['x+', 'y+', 'y-', 'z+', 'z-']); S.box('mirrors/mirror_R', -hw - 0.1, -hw + 0.01, my, my + 0.1, mz, mz + 0.06, lite && ['x-', 'y+', 'y-', 'z+', 'z-']);
  if (!lite && f.exhaust !== false) for (const [ex, ey] of o.exhausts || [f.exhaust?.position || [0.4, 0.2]]) S.box('body/exhaust', ex - 0.03, ex + 0.03, ey - 0.03, ey + 0.03, zR - 0.09, zR + 0.1, ['x+', 'x-', 'y+', 'y-', 'z-']);
  const seam = (z, top = at(sh, z)) => flank('body/doorSeam', z, z - 0.014, Math.max(bot(z - 0.007), yC), top);
  if (!lite) {
    seam(zDf); seam(zDr); if (zD2 != null) seam(zD2);
    flank('frontLeftDoor/doorHandle', zDr + 0.07, zDr + 0.2, yB - 0.13, yB - 0.09, 'frontRightDoor/doorHandle');
    if (zD2 != null) flank('body/doorHandle', zD2 + 0.07, zD2 + 0.2, yB - 0.13, yB - 0.09);
  }
  // ---- what a shape places its lamps with: the nose and the tail as z at a height, rectangles and discs lying on them
  const noseZ = y => { if (y <= yn) return zF; for (let i = 0; i < sh.length - 1; i++) if (y <= sh[i + 1][1] || sh[i + 1][0] <= zS) return sh[i][0] + (sh[i + 1][0] - sh[i][0]) * (y - sh[i][1]) / (sh[i + 1][1] - sh[i][1] || 1); return zS; };
  const tailZ = y => { if (y <= yt) return zR; for (let i = sh.length - 1; i > 0; i--) if (y <= sh[i - 1][1] || sh[i - 1][0] >= zHB) return sh[i][0] + (sh[i - 1][0] - sh[i][0]) * (y - sh[i][1]) / (sh[i - 1][1] - sh[i][1] || 1); return zHB; };
  const on = (zf, s) => ({
    rect: (part, x0, x1, ya, yb, d = 0.006) => S.face(part, [[x0, ya, zf(ya) + s * d], [x1, ya, zf(ya) + s * d], [x1, yb, zf(yb) + s * d], [x0, yb, zf(yb) + s * d]], [0, 0.2, s]),
    pair: (part, x0, x1, ya, yb, d = 0.006, partR = part) => S.both(part, [[x0, ya, zf(ya) + s * d], [x1, ya, zf(ya) + s * d], [x1, yb, zf(yb) + s * d], [x0, yb, zf(yb) + s * d]], [0, 0.2, s], partR),
    disc: (part, cx, cy, r, sides = 6, d = 0.008) => { const pts = []; for (let i = 0; i < sides; i++) { const a = (i + 0.5) / sides * Math.PI * 2, y = cy + r * Math.sin(a); pts.push([cx + r * Math.cos(a), y, zf(y) + s * d]); } S.face(part, pts, [0, 0.2, s]); },
  });
  const upper = (part, z1, z2, ya, yb, d = 0.006) => S.both(part, [[xs(ya) + d, ya, z1], [xs(yb) + d, yb, z1], [xs(yb) + d, yb, z2], [xs(ya) + d, ya, z2]], X);   // a rectangle on the side of the glasshouse
  return { hw, hwAt, xi, zA, wr, fa, ra, zf0, zf1, zr0, zr1, zDf, zDr, zD2, yBF, yBR, bot, xs, yG, flank, upper, seam, nose: on(noseZ, 1), tail: on(tailZ, -1), noseZ, tailZ, hz, lite, top: z => at(sh, z) };
}


// A pair of rectangular lamps on the nose in their dark bezels, the indicator the inner (ind > 0) or outer (ind < 0) part of each.
function lamps(c, x0, x1, ya, yb, ind = 0) {
  c.nose.pair('body/grille', x0 - 0.015, x1 + 0.012, ya - 0.015, yb + 0.015, 0.004);
  const xa = ind > 0 ? x0 + ind : x0, xb = ind < 0 ? x1 + ind : x1;
  c.nose.pair('body/headlight_L', xa, xb, ya, yb, 0.008, 'body/headlight_R');
  if (ind) c.nose.pair('body/indicators', ind > 0 ? x0 : xb, ind > 0 ? xa : x1, ya, yb, 0.008);
}
// A pair of round lamps in chrome rims.
function roundLamps(c, x, y, r, sides = 8) {   // (six sides: the little ones)
  for (const sx of [1, -1]) { c.nose.disc('body/lampRim', sx * x, y, r + 0.018, sides, 0.004); c.nose.disc(sx > 0 ? 'body/headlight_L' : 'body/headlight_R', sx * x, y, r, sides, 0.009); }
}
// Two rails and three bars on the roof.
function roofRack(S, x, y, z0, z1, lite) {
  for (const sx of [1, -1]) S.box('roof/roofRails', sx * x - 0.02, sx * x + 0.02, y + 0.03, y + 0.065, z1, z0, ['x+', 'x-', 'y+', 'y-']);
  if (!lite) for (const k of [0.08, 0.5, 0.92]) { const z = z0 + (z1 - z0) * k; S.box('roof/roofRails', -x, x, y + 0.04, y + 0.06, z - 0.02, z + 0.02, ['y+', 'z+', 'z-']); }
}

// The rounded supermini of the nineties: a short nose that falls away between slim lamps, a raked screen, a roof in one gentle arc, and the tail lamps standing
// tall up the rear posts either side of the tailgate glass. Bumpers in the body's colour, a dark strip let into them.
function supermini(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.03, y0 = 0.17, zF = L / 2 - 0.02, zR = -L / 2 + 0.02, yR = H - 0.06;
  const zS = zA - 0.3, zWT = zS - 0.62, zHT = zR + 0.4, zHB = zR + 0.04;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 4, door: 1.0, door2: 0.86, hatch: true, pillarLamps: true, rearFrame: 0.13, rearSill: 0.1,
    sh: [[zF, 0.6], [zF - 0.09, 0.73], [zS, yB], [zHB, yB], [zR, yB - 0.05]],
    rail: [[zWT, yR - 0.035], [zWT - 0.5, yR], [zHT + 0.4, yR - 0.01], [zHT, yR - 0.06]],
    chamferF: [0.24, 0.13], chamferR: [0.16, 0.08], posts: [{ at: 'B', w: 0.07 }], tailPost: { zb: zHB + 0.5, zt: zHT + 0.32 } });
  const xn = c.hwAt(zF), xt = c.hwAt(zR);
  lamps(c, 0.3, xn - 0.02, 0.625, 0.715, 0.09); c.nose.rect('body/grille', -0.2, 0.2, 0.645, 0.685);
  c.nose.rect('frontBumper/frontBumperMain', -xn + 0.08, xn - 0.08, y0 + 0.08, 0.34); c.nose.rect('body/plate', -0.2, 0.2, 0.4, 0.5);
  c.tail.rect('rearBumper/rearBumperMain', -xt + 0.02, xt - 0.02, 0.4, 0.46); c.tail.rect('body/plate', -0.24, 0.24, yB - 0.3, yB - 0.19);
}

// The family estate of the seventies: a long flat bonnet behind four round lamps in a black grille, thin chrome bumpers, an upright glasshouse with three panes a
// side, a long roof with a rack, a tailgate that leans a little.
function estate(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.18, zF = L / 2 - 0.07, zR = -L / 2 + 0.07, yR = H - 0.06;
  const zS = zA - 0.42, zWT = zS - 0.46, zHT = zR + 0.34, zHB = zR + 0.03;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 5, door: 1.05, door2: 0.93, hatch: true,
    sh: [[zF, yB - 0.1], [zS, yB], [zHB, yB], [zR, yB - 0.03]], rail: [[zWT, yR], [zHT, yR]],
    posts: [{ at: 'B', w: 0.07 }, { at: 'C', w: 0.09 }], tailPost: { zb: zHB + 0.2, zt: zHT + 0.14 }, bumperF: { blade: [0.4, 0.5] }, bumperR: { blade: [0.4, 0.5] } });
  const hw = c.hw, yn = yB - 0.1;
  c.nose.rect('body/grille', -hw + 0.03, hw - 0.03, yn - 0.24, yn - 0.03);
  for (const x of [hw - 0.16, hw - 0.37]) { c.nose.disc('body/headlight_L', x, yn - 0.135, 0.085); c.nose.disc('body/headlight_R', -x, yn - 0.135, 0.085); }
  c.nose.rect('body/grilleBars', -hw + 0.5, hw - 0.5, yn - 0.145, yn - 0.125, 0.008); c.nose.pair('body/indicators', hw - 0.3, hw - 0.08, 0.3, 0.36); c.nose.rect('body/plate', -0.2, 0.2, 0.26, 0.36);
  c.tail.pair('body/rearLight_L', hw - 0.3, hw - 0.03, yB - 0.25, yB - 0.09, 0.006, 'body/rearLight_R'); c.tail.pair('body/indicators', hw - 0.4, hw - 0.3, yB - 0.25, yB - 0.09);
  c.tail.rect('body/plate', -0.24, 0.24, yB - 0.24, yB - 0.13);
  c.flank('body/sideTrim', c.zf1 - 0.04, c.zr0 + 0.04, 0.55, 0.575);
  if (f.hasRoofRails !== false) roofRack(S, hw - 0.22, H, zWT - 0.5, zHT + 0.25, c.lite);
}

// The small four-by-four that climbs to the country house: tall on its wheels, a flat bonnet, an upright screen, round lamps in a black grille, black arches and
// sills, a square tail with the spare wheel hung on it.
function small4x4(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.3, zF = L / 2 - 0.08, zR = -L / 2 + 0.22, yR = H - 0.06, wr = f.wheelRadius;
  const zS = zA - 0.42, zWT = zS - 0.3, zHT = zR + 0.1, zHB = zR + 0.02;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 'trap', door: 1.0, door2: 0.84, hatch: true, yC: 0.45, yBF: 0.58, yBR: 0.58,
    sh: [[zF, yB - 0.07], [zS, yB], [zHB, yB], [zR, yB]], rail: [[zWT, yR], [zHT, yR]],
    posts: [{ at: 'B', w: 0.07 }, { at: 'C', w: 0.09 }], tailPost: { zb: zHB + 0.13, zt: zHT + 0.1 }, bumperF: {}, bumperR: {} });
  const hw = c.hw, yn = yB - 0.07;
  for (const a of [c.fa, c.ra]) { const zc = (a[0][0] + a[3][0]) / 2, out = ([z, y]) => [hw + 0.012, y0 + (y - y0) * 1.13, zc + (z - zc) * 1.17];   // the black flares round the arches
    for (let i = 0; i < 3; i++) S.both('body/archFlare', [[hw + 0.012, a[i][1], a[i][0]], out(a[i]), out(a[i + 1]), [hw + 0.012, a[i + 1][1], a[i + 1][0]]], [1, 0, 0]); }
  c.nose.rect('body/grille', -hw + 0.04, hw - 0.04, yn - 0.27, yn - 0.03);
  c.nose.disc('body/headlight_L', hw - 0.2, yn - 0.15, 0.1, 8); c.nose.disc('body/headlight_R', -hw + 0.2, yn - 0.15, 0.1, 8);
  for (const k of [-0.2, -0.1]) c.nose.rect('body/grilleBars', -hw + 0.38, hw - 0.38, yn + k - 0.008, yn + k + 0.008, 0.008);
  c.nose.pair('body/indicators', hw - 0.16, hw - 0.04, yn - 0.34, yn - 0.29);
  c.tail.pair('body/rearLight_L', hw - 0.12, hw - 0.02, 0.64, 0.96, 0.006, 'body/rearLight_R'); c.tail.pair('body/indicators', hw - 0.12, hw - 0.02, 0.9, 0.96, 0.008);
  S.face('body/plate', rectZ(-hw + 0.14, -hw + 0.56, 0.38, 0.5, zR - 0.067), [0, 0, -1]);
  // the spare wheel: an eight-sided tyre flat against the tailgate and its cover
  { const r = wr * 0.92, cy = yB - 0.1, t = 0.19, ring = (rr, z) => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * Math.PI * 2; return [rr * Math.cos(a), cy + rr * Math.sin(a), z]; });
    const A = ring(r, zR), B = ring(r, zR - t);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; S.face('trunk/spareTyre', [A[i], A[j], B[j], B[i]], [A[i][0] + A[j][0], A[i][1] + A[j][1] - 2 * cy, 0]); }
    S.face('trunk/spareTyre', B, [0, 0, -1]); S.face('trunk/spareHub', ring(r * 0.62, zR - t - 0.008), [0, 0, -1]); }
  if (f.hasRoofRails !== false) roofRack(S, hw - 0.24, H, zWT - 0.3, zHT + 0.2, c.lite);
}

// The wedge coupé of the seventies: a low pointed nose with slim lamps in a black slot, a long bonnet rising to a steep screen, a short roof and a long glass
// fastback down to a cut-off tail with a lip, the lamps in a black band across it.
function wedgeCoupe(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.15, zF = L / 2 - 0.06, zR = -L / 2 + 0.06, yR = H - 0.06;
  const zS = zA - 0.62, zWT = zS - 0.66, zHT = zWT - 0.6, zHB = zR + 0.4, hwf = f.trackWidth / 2 + f.wheelWidth / 2 - 0.01;
  const [ex, ey] = f.exhaust?.position || [0.46, 0.19];
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 5, door: 1.15, hatch: true, rearFrame: 0.1, rearSill: 0.05, yBF: 0.4, yBR: 0.44,
    sh: [[zF, 0.57], [zS, yB], [zHB, yB], [zR, yB]], rail: [[zWT, yR - 0.02], [zWT - 0.3, yR], [zHT, yR - 0.03]],
    chamferF: [0.34, 0.1], chamferR: [0.12, 0.05], posts: [{ at: 'B', w: 0.06 }], tailPost: { zb: zHB + 0.62, zt: zHT + 0.1 }, bumperF: {}, bumperR: {},
    exhausts: [[ex - 0.07, ey], [ex + 0.07, ey]] });
  const xn = c.hwAt(zF), xt = c.hwAt(zR);
  c.nose.rect('body/grille', -xn + 0.02, xn - 0.02, 0.42, 0.555);
  c.nose.pair('body/headlight_L', 0.36, xn - 0.05, 0.445, 0.535, 0.01, 'body/headlight_R'); c.nose.pair('body/indicators', 0.26, 0.34, 0.445, 0.535, 0.01);
  S.face('body/plate', rectZ(-0.2, 0.2, 0.25, 0.35, zF + 0.067), [0, 0, 1]);
  c.tail.rect('body/grille', -xt + 0.02, xt - 0.02, 0.52, yB - 0.04);
  c.tail.pair('body/rearLight_L', 0.3, xt - 0.2, 0.55, yB - 0.07, 0.01, 'body/rearLight_R'); c.tail.pair('body/indicators', xt - 0.2, xt - 0.06, 0.55, yB - 0.07, 0.01);
  c.tail.rect('body/plate', -0.24, 0.24, 0.56, 0.67, 0.01);
  S.box('trunk/spoiler', -hwf + 0.05, hwf - 0.05, yB, yB + 0.05, zR, zR + 0.1, ['x+', 'x-', 'y+', 'z+', 'z-']);
}

// The delivery van with a short sloping bonnet: a big upright screen, slab sides with a sliding door, a tall square tail with two doors and their little windows,
// tall lamps at its corners, grey plastic bumpers, square lamps either side of a black grille.
function boxVan(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.22, zF = L / 2 - 0.06, zR = -L / 2 + 0.06, yR = H - 0.05;
  const zS = zA + 0.22, zWT = zS - 0.52, zHT = zR + 0.05, zHB = zR + 0.015, hwf = f.trackWidth / 2 + f.wheelWidth / 2 - 0.01;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 'trap', zDf: zA + 0.12, door: 1.05, rearGlass: false, blankFrom: 1, gB: hwf - 0.012, gT: hwf - 0.06, crown: 0.05, yBF: 0.5, yBR: 0.5,
    sh: [[zF, 0.9], [zF - 0.06, 0.99], [zS, yB], [zHB, yB], [zR, yB]], rail: [[zWT, yR - 0.02], [zWT - 0.4, yR], [zHT, yR]],
    posts: [{ at: 'B', w: 0.08 }], tailPost: { zb: zHB, zt: zHT }, bumperF: {}, bumperR: {}, zMirror: zS - 0.45 });
  boxVanNose(c, c.hw, 0.66, 0.86);
  vanDetails(S, c, { zR, yB, yR, zSl: c.zDr - 1.1, lampY: [0.62, 0.82] });
}
// What the two vans share: the sliding door's shut line and track, the two rear doors with their windows, tall tail lamps, the plates.
function vanDetails(S, c, { zR, yB, yR, zSl, lampY }) {
  const hw = c.hw;
  if (!c.lite) { c.seam(zSl); c.upper('body/doorSeam', zSl, zSl - 0.014, yB, yR - 0.06); c.upper('body/doorSeam', c.zDr, c.zDr - 0.014, yB, yR - 0.06); c.flank('body/doorSeam', c.zDr, zSl - 0.9, yB - 0.2, yB - 0.18); }
  const rear = (part, x0, x1, ya, yb, d = 0.006) => S.face(part, [[x0, ya, c.hz(ya) - d], [x1, ya, c.hz(ya) - d], [x1, yb, c.hz(yb) - d], [x0, yb, c.hz(yb) - d]], [0, 0, -1]);
  for (const sx of [1, -1]) rear('body/rearWindshield', sx * 0.08, sx * (hw - 0.2), yB + 0.12, yR - 0.14);
  rear('body/doorSeam', -0.008, 0.008, yB, yR - 0.04); c.tail.rect('body/doorSeam', -0.008, 0.008, c.yBR, yB);
  c.tail.pair('body/rearLight_L', hw - 0.12, hw - 0.02, lampY[0], lampY[1] + 0.2, 0.006, 'body/rearLight_R'); c.tail.pair('body/indicators', hw - 0.12, hw - 0.02, lampY[1] + 0.12, lampY[1] + 0.2, 0.008);
  c.tail.rect('body/plate', -0.5, -0.06, c.yBR + 0.06, c.yBR + 0.17);
}
function boxVanNose(c, hw, y0, y1) {   // square lamps either side of a black grille
  c.nose.rect('body/grille', -hw + 0.02, hw - 0.02, y0 - 0.02, y1 + 0.02);
  c.nose.pair('body/headlight_L', 0.5, hw - 0.05, y0, y1, 0.01, 'body/headlight_R'); c.nose.pair('body/indicators', 0.4, 0.5, y0, y1, 0.01);
  for (const k of [1, 2]) { const y = y0 + (y1 - y0) * k / 3; c.nose.rect('body/grilleBars', -0.36, 0.36, y - 0.008, y + 0.008, 0.01); }
}

// ---------- the shapes of the traffic's own cars (assets/traffic/models.js draws them through the same code) ----------
// The tall city car of the two-thousands: a short nose, a big screen, a high roof with rails, five doors, the tail lamps high up the rear posts.
function cityTall(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.17, zF = L / 2 - 0.02, zR = -L / 2 + 0.02, yR = H - 0.06;
  const zS = zA - 0.2, zWT = zS - 0.5, zHT = zR + 0.17, zHB = zR + 0.03;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 4, door: 0.95, door2: 0.78, hatch: true, pillarLamps: true, rearFrame: 0.12, rearSill: 0.12,
    sh: [[zF, 0.64], [zF - 0.08, 0.8], [zS, yB], [zHB, yB], [zR, yB - 0.04]], rail: [[zWT, yR - 0.03], [zWT - 0.4, yR], [zHT, yR - 0.01]],
    chamferF: [0.2, 0.1], chamferR: [0.1, 0.05], posts: [{ at: 'B', w: 0.07 }, { at: 'C', w: 0.08 }], tailPost: { zb: zHB + 0.3, zt: zHT + 0.22 } });
  const xn = c.hwAt(zF), xt = c.hwAt(zR);
  lamps(c, 0.36, xn - 0.02, 0.665, 0.78); c.nose.rect('body/grille', -0.24, 0.24, 0.69, 0.74);
  c.nose.rect('frontBumper/frontBumperMain', -xn + 0.06, xn - 0.06, y0 + 0.08, 0.36); c.nose.rect('body/plate', -0.2, 0.2, 0.42, 0.52);
  c.tail.rect('rearBumper/rearBumperMain', -xt + 0.02, xt - 0.02, y0 + 0.06, 0.4); c.tail.rect('body/plate', -0.24, 0.24, yB - 0.3, yB - 0.19);
  roofRack(S, c.hw - 0.2, H, zWT - 0.3, zHT + 0.2, true);
}

// The family hatchback of the late eighties: two square boxes, six windows, a long roof and an abrupt tail with broad lamps, grey plastic bumpers and a rubbing strip.
function familyHatch(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.17, zF = L / 2 - 0.06, zR = -L / 2 + 0.06, yR = H - 0.06;
  const zS = zA - 0.34, zWT = zS - 0.56, zHT = zR + 0.44, zHB = zR + 0.05;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 4, door: 1.02, door2: 0.88, hatch: true, rearFrame: 0.08, yBF: 0.44, yBR: 0.46,
    sh: [[zF, 0.68], [zF - 0.04, 0.76], [zS, yB], [zHB, yB], [zR, yB - 0.03]], rail: [[zWT, yR - 0.01], [zWT - 0.3, yR], [zHT, yR - 0.02]],
    chamferF: [0.12, 0.05], posts: [{ at: 'B', w: 0.07 }, { at: 'C', w: 0.08 }], tailPost: { zb: zHB + 0.17, zt: zHT + 0.1 }, bumperF: {}, bumperR: {} });
  const xn = c.hwAt(zF), hw = c.hw;
  lamps(c, 0.36, xn - 0.02, 0.54, 0.655, -0.1); c.nose.rect('body/grille', -0.33, 0.33, 0.56, 0.635);
  S.face('body/plate', rectZ(-0.2, 0.2, 0.28, 0.38, zF + 0.067), [0, 0, 1]);
  c.tail.pair('body/rearLight_L', 0.32, hw - 0.02, yB - 0.27, yB - 0.1, 0.006, 'body/rearLight_R'); c.tail.rect('body/plate', -0.24, 0.24, yB - 0.25, yB - 0.14);
  c.flank('body/doorSeam', c.zf1 - 0.02, c.zr0 + 0.02, 0.53, 0.57);
}

// The little rear-engined car of the sixties: a round nose with two round lamps and no grille, a roof in one curve, a sloping back with a
// louvred engine lid, thin chrome bumpers. Two doors.
function cinquino(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.17, zF = L / 2 - 0.05, zR = -L / 2 + 0.05, yR = H - 0.06;
  const zS = zA - 0.27, zWT = zS - 0.3, zHB = zR + 0.22, zHT = zHB + 0.34;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 4, door: 0.86, rearFrame: 0.1, rearSill: 0.06,
    sh: [[zF, 0.48], [zF - 0.04, 0.63], [zF - 0.22, 0.75], [zS, yB], [zHB, yB], [zR + 0.07, 0.7], [zR, 0.5]],
    rail: [[zWT, yR - 0.05], [zWT - 0.35, yR], [zHT + 0.3, yR - 0.02], [zHT, yR - 0.1]],
    chamferF: [0.24, 0.15], chamferR: [0.2, 0.11], posts: [{ at: 'B', w: 0.06 }], tailPost: { zb: zHB + 0.26, zt: zHT + 0.12 },
    bumperF: { blade: [0.31, 0.37] }, bumperR: { blade: [0.31, 0.37] }, zMirror: zS - 0.12 });
  const xn = c.hwAt(zF), xt = c.hwAt(zR);
  roundLamps(c, xn - 0.1, 0.56, 0.07, 6);
  c.nose.pair('body/indicators', xn - 0.16, xn - 0.06, 0.42, 0.46); c.nose.rect('body/grilleBars', -0.18, 0.18, 0.555, 0.57);
  c.tail.pair('body/rearLight_L', xt - 0.12, xt - 0.02, 0.53, 0.65, 0.006, 'body/rearLight_R'); c.tail.rect('body/plate', -0.16, 0.16, 0.53, 0.63);
  if (!c.lite) for (const y of [0.72, 0.75]) c.tail.rect('body/grille', -0.22, 0.22, y, y + 0.015);
}

// The three-box saloon of the nineties (the taxi, the patrol cars): a wedge with a high boot, slim lamps, a broad band of lamps across the tail.
function saloon(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.17, zF = L / 2 - 0.02, zR = -L / 2 + 0.02, yR = H - 0.06;
  const zS = zA - 0.42, zWT = zS - 0.62, zHB = zR + 0.68, zHT = zHB + 0.62;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 4, door: 1.0, door2: 0.9,
    sh: [[zF, 0.62], [zF - 0.08, 0.75], [zS, yB], [zHB, yB], [zR, yB + 0.02]], rail: [[zWT, yR - 0.02], [zWT - 0.45, yR], [zHT, yR - 0.03]],
    chamferF: [0.22, 0.1], chamferR: [0.14, 0.06], posts: [{ at: 'B', w: 0.07 }], tailPost: { zb: zHB + 0.38, zt: zHT + 0.2 } });
  const xn = c.hwAt(zF), xt = c.hwAt(zR);
  lamps(c, 0.38, xn - 0.02, 0.64, 0.735, -0.1); c.nose.rect('body/grille', -0.34, 0.34, 0.65, 0.725);
  c.nose.rect('frontBumper/frontBumperMain', -xn + 0.08, xn - 0.08, y0 + 0.08, 0.32); c.nose.rect('body/plate', -0.2, 0.2, 0.4, 0.5);
  c.tail.pair('body/rearLight_L', 0.3, xt - 0.01, yB - 0.2, yB - 0.04, 0.006, 'body/rearLight_R'); c.tail.rect('body/plate', -0.24, 0.24, yB - 0.19, yB - 0.08);
  c.tail.rect('rearBumper/rearBumperMain', -xt + 0.02, xt - 0.02, 0.42, 0.48);
}

// The forward-control van of the seventies that the markets still run on: a flat face with two round lamps under a big screen, the front wheels under the seats,
// slab sides, two rear doors, painted steel bumpers.
function forwardVan(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.24, zF = L / 2 - 0.07, zR = -L / 2 + 0.07, yR = H - 0.06;
  const zS = zF - 0.1, zWT = zS - 0.36, zHT = zR + 0.04, zHB = zR + 0.01, hwf = f.trackWidth / 2 + f.wheelWidth / 2 - 0.01;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 'trap', zDf: zF - 0.2, door: 1.0, rearGlass: false, blankFrom: 1, gB: hwf - 0.012, gT: hwf - 0.07,
    sh: [[zF, yB - 0.05], [zS, yB], [zHB, yB], [zR, yB]], rail: [[zWT, yR - 0.03], [zWT - 0.3, yR], [zHT, yR]],
    posts: [{ at: 'B', w: 0.08 }], tailPost: { zb: zHB, zt: zHT }, bumperF: { blade: [0.4, 0.5] }, bumperR: { blade: [0.4, 0.5] }, zMirror: zS - 0.3 });
  const hw = c.hw;
  roundLamps(c, hw - 0.26, 0.72, 0.095);
  c.nose.pair('body/indicators', hw - 0.13, hw - 0.04, 0.68, 0.76); c.nose.rect('body/grille', -0.36, 0.36, 0.82, 0.86); c.nose.rect('body/plate', -0.2, 0.2, 0.56, 0.66);
  vanDetails(S, c, { zR, yB, yR, zSl: c.zDr - 1.15, lampY: [0.6, 0.74] });
}

// The garage's own car (src/player/vehicle-models.js buildTascia): the square sporting three-door of the eighties, low on wide wheels. A flat bonnet behind four lamps in
// a black slot, a steep screen, a short roof, a glass back falling to a stub of a deck, deep bumpers and sills in the trim colour.
function hotHatch(S, f) {
  const [, H, L] = f.dimensions, zA = f.wheelbase / 2, yB = f.beltlineHeight + 0.02, y0 = 0.14, zF = L / 2 - 0.06, zR = -L / 2 + 0.06, yR = H - 0.06;
  const zS = 0.78, zWT = 0.26, zHB = zR + 0.45, zHT = zHB + 0.46;
  const c = shaped(S, f, { zF, zR, y0, yB, zS, zHB, arch: 5, door: 1.08, hatch: true, yBF: 0.44, yBR: 0.46, yC: 0.27, rearFrame: 0.08, rearSill: 0.05,
    sh: [[zF, 0.6], [zF - 0.05, 0.73], [zF - 0.13, yB - 0.01], [zS, yB], [zHB, yB], [zR, yB + 0.014]], rail: [[zWT, yR - 0.02], [zWT - 0.3, yR], [zHT, yR - 0.03]],
    chamferF: [0.13, 0.05], posts: [{ at: 'B', w: 0.07 }], tailPost: { zb: zHB + 0.4, zt: zHT + 0.12 }, bumperF: {}, bumperR: {} });
  const xn = c.hwAt(zF), hw = c.hw;
  c.nose.rect('body/grille', -xn + 0.02, xn - 0.02, 0.475, 0.59, 0.004);
  for (const [x0, x1] of [[0.44, xn - 0.05], [0.2, 0.4]]) c.nose.pair('body/headlight_L', x0, x1, 0.49, 0.575, 0.009, 'body/headlight_R');
  c.tail.pair('body/rearLight_L', 0.3, hw - 0.02, yB - 0.24, yB - 0.08, 0.006, 'body/rearLight_R'); c.tail.pair('body/indicators', hw - 0.14, hw - 0.02, yB - 0.24, yB - 0.08, 0.009);
  c.tail.rect('body/grille', -0.3, 0.3, yB - 0.24, yB - 0.08);
}

const SHAPES = { 'utility-hatch': utilityHatch, supermini, estate, 'small-4x4': small4x4, 'wedge-coupe': wedgeCoupe, 'box-van': boxVan, 'city-tall': cityTall, 'family-hatch': familyHatch, cinquino, saloon, 'forward-van': forwardVan, 'hot-hatch': hotHatch };
// Draws a shape on any Panels (the traffic's own cars, assets/traffic/models.js). f: { dimensions: [W, H, L], wheelbase, trackWidth, wheelRadius, wheelWidth, beltlineHeight, lite }
export function drawPeriodShape(name, f, panels) { SHAPES[name](panels, f); }


// Fills the car's groups with the family's hand-shaped body. mats: { body, frontLeftDoor, frontRightDoor, hood, trunk, frontBumper, rearBumper, roof, mirrors, trim, glass, headlight, rearLight, indicator, plate, under }.
export function buildPeriodBody(THREE, family, groups, mats) {
  const shape = SHAPES[family.silhouette];
  if (!shape) throw new RangeError(`Unknown silhouette: ${family.silhouette}`);
  const S = new Skin(THREE); shape(S, family);
  const paint = { frontLeftDoor: mats.frontLeftDoor, frontRightDoor: mats.frontRightDoor, hood: mats.hood, trunk: mats.trunk, frontBumper: mats.frontBumper, rearBumper: mats.rearBumper, roof: mats.roof, body: mats.body };
  const chrome = mats.chrome || mats.plate;
  const special = { underbody: mats.under, sideCladding: mats.trim, doorSeam: mats.trim, doorHandle: mats.trim, grille: mats.trim, exhaust: mats.under, grilleBars: mats.plate, plate: mats.plate, indicators: mats.indicator,
    archFlare: mats.trim, roofRails: mats.trim, lampRim: chrome, spareTyre: mats.under, spareHub: mats.plate, canvas: mats.under, sideTrim: chrome, frontBumperBlade: chrome, rearBumperBlade: chrome,
    windshield: mats.glass, rearWindshield: mats.glass, doorWindow: mats.glass, quarterWindow: mats.glass,
    headlight_L: mats.headlight, headlight_R: mats.headlight, rearLight_L: mats.rearLight, rearLight_R: mats.rearLight };
  for (const part of S.parts.keys()) {
    const [groupName, name] = part.split('/');
    if (groupName === 'mirrors') {   // a group per mirror, as the traffic bake tells left from right by it
      const unit = new THREE.Group(); unit.name = name; unit.add(S.mesh(part, mats.mirrors)); groups.mirrors.add(unit);
    } else groups[groupName].add(S.mesh(part, special[name] || paint[groupName]));
  }
}
