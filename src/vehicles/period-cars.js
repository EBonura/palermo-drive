// Hand-shaped bodies for car families that are meant to be recognised (Manny, Dec 2026: "fairly realistic cars"). A family with "silhouette" in
// assets/vehicles/vehicle-families.json gets its body from here, not from the generic three-box of buildParametricCar (src/vehicles/parametric-vehicles.js).
// The body is a skin of flat panels over a dark core, in the same named groups and with the same materials as the generic one, so everything downstream
// is unchanged: the traffic bake (which panel takes the paint, the panel slots), the shell of the traffic cars, the worker prebake, the tests.
// Car frame like the rest: +z forward, +x the car's left, y up, the ground at 0. Each shape is drawn once per side and mirrored.

// Collects flat polygons per part and turns each part into one non-indexed geometry (flat normals).
class Skin {
  constructor(THREE) { this.THREE = THREE; this.parts = new Map(); }
  // pts: a convex polygon in boundary order; out: a direction its front must face
  face(part, pts, out) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const p = nx * out[0] + ny * out[1] + nz * out[2] < 0 ? pts.slice().reverse() : pts;
    let list = this.parts.get(part); if (!list) this.parts.set(part, list = []);
    for (let i = 1; i < p.length - 1; i++) list.push(...p[0], ...p[i], ...p[i + 1]);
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
  mesh(part, material) {
    const THREE = this.THREE, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.parts.get(part) || [], 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material); m.name = part.split('/').pop().replace(/@.*/, '');
    return m;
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
  S.box('body/underbody', -xi, xi, y0, yB - 0.1, zR + 0.05, zF - 0.05, ['x+', 'x-', 'y-', 'z+', 'z-']);
  S.box('mirrors/mirror_L', hw - 0.01, hw + 0.1, yB + 0.03, yB + 0.13, zS - 0.2, zS - 0.14);
  S.box('mirrors/mirror_R', -hw - 0.1, -hw + 0.01, yB + 0.03, yB + 0.13, zS - 0.2, zS - 0.14);
  const [ex, ey] = f.exhaust?.position || [0.4, 0.2];
  S.box('body/exhaust', ex - 0.03, ex + 0.03, ey - 0.03, ey + 0.03, zR - 0.09, zR + 0.1, ['x+', 'x-', 'y+', 'y-', 'z-']);
}

const SHAPES = { 'utility-hatch': utilityHatch };

// Fills the car's groups with the family's hand-shaped body. mats: { body, frontLeftDoor, frontRightDoor, hood, trunk, frontBumper, rearBumper, roof, mirrors, trim, glass, headlight, rearLight, indicator, plate, under }.
export function buildPeriodBody(THREE, family, groups, mats) {
  const shape = SHAPES[family.silhouette];
  if (!shape) throw new RangeError(`Unknown silhouette: ${family.silhouette}`);
  const S = new Skin(THREE); shape(S, family);
  const paint = { frontLeftDoor: mats.frontLeftDoor, frontRightDoor: mats.frontRightDoor, hood: mats.hood, trunk: mats.trunk, frontBumper: mats.frontBumper, rearBumper: mats.rearBumper, roof: mats.roof, body: mats.body };
  const special = { underbody: mats.under, sideCladding: mats.trim, doorSeam: mats.trim, doorHandle: mats.trim, grille: mats.trim, exhaust: mats.under, grilleBars: mats.plate, plate: mats.plate, indicators: mats.indicator,
    windshield: mats.glass, rearWindshield: mats.glass, doorWindow: mats.glass, quarterWindow: mats.glass,
    headlight_L: mats.headlight, headlight_R: mats.headlight, rearLight_L: mats.rearLight, rearLight_R: mats.rearLight };
  for (const part of S.parts.keys()) {
    const [groupName, name] = part.split('/');
    if (groupName === 'mirrors') {   // a group per mirror, as the traffic bake tells left from right by it
      const unit = new THREE.Group(); unit.name = name; unit.add(S.mesh(part, mats.mirrors)); groups.mirrors.add(unit);
    } else groups[groupName].add(S.mesh(part, special[name] || paint[groupName]));
  }
}
