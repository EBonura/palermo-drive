import * as THREE from 'three';

// The bodies of the scooters, shared by the garage (src/player/vehicle-models.js), the traffic and the parked ones (assets/traffic/models.js) and the
// two-wheelers of src/vehicles/two-wheel-builder.js. Two shapes, after the ones parked all over Palermo:
//   vespa   the small-frame one of the seventies: one sheet of steel from the floor up into the leg shield, a pear of a body half over the rear wheel, a headset
//   high    the big-wheeled one: a slim curved shield, a dark footwell, a tail that sweeps up over the engine, the lamp in the handlebar's cowl
// scooterShell gives { tilt, bar, fork }: lists of [material, geometry] in the scooter's own frame (z forward, y 0 on the road). `bar` and `fork` turn with the
// steering; the caller moves them to its own pivots. Materials: body trim inner seat chrome steel engine lamp tail amber glass.

const curve = (v, p) => Math.sign(v) * Math.abs(v) ** p;

// Quads between rows of points. `out` is a direction the surface faces, or null for a closed shape, whose volume tells.
function skin(rows, { closed = false, caps = false, out = null } = {}) {
  const n = rows[0].length, p = [], uv = [], index = [], m = closed ? n : n - 1;
  rows.forEach((r, j) => r.forEach((q, i) => { p.push(...q); uv.push(i / n, j / Math.max(1, rows.length - 1)); }));
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < m; i++) {
    const a = (j - 1) * n + i, b = (j - 1) * n + (i + 1) % n, c = b + n, d = a + n;
    index.push(a, b, c, a, c, d);
  }
  if (caps) { const k = (rows.length - 1) * n; for (let i = 1; i < n - 1; i++) index.push(0, i + 1, i, k, k + i, k + i + 1); }
  const at = i => p.slice(3 * i, 3 * i + 3);
  const mid = [0, 1, 2].map(k => p.reduce((v, q, i) => i % 3 === k ? v + q : v, 0) * 3 / p.length);   // an open tube has no volume of its own: judged from its middle
  let sum = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [at(index[i]), at(index[i + 1]), at(index[i + 2])], u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], d = out || a.map((v, k) => v - mid[k]);
    sum += x[0] * d[0] + x[1] * d[1] + x[2] * d[2];
  }
  if (sum < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index); g.computeVertexNormals();
  return g;
}
// A closed body along z. Each row is [z, centre height, half width, half height]; `lean` narrows it towards the top.
export const hull = (rows, { sides = 12, p = .75, lean = 0, caps = true, x = 0 } = {}) => skin(rows.map(([z, y, w, h]) => Array.from({ length: sides }, (_, i) => {
  const a = i * 2 * Math.PI / sides - Math.PI / 2, s = Math.sin(a);
  return [x + w * curve(Math.cos(a), p) * (1 - lean * Math.max(0, s)), y + h * curve(s, p), z];
})), { closed: true, caps });
const block = (w, h, d, x, y, z, tilt = 0) => new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z);
function rod(a, b, r, sides = 6, r2 = r) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), sides, 1);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate(A.x + d.x / 2, A.y + d.y / 2, A.z + d.z / 2);
}
// The front mudguard: an arch over the wheel with sides that come down, wider in the middle.
export function guard(z, r, w, from = -1.2, to = 1.15, drop = .062) {
  const rows = [];
  for (let i = 0; i <= 7; i++) {
    const t = i / 7, a = from + (to - from) * t, k = w * (.55 + .45 * Math.sin(Math.PI * Math.min(1, t * 1.15 + .02)));
    rows.push([[-1, -drop], [-.97, -.014], [-.55, .012], [.55, .012], [.97, -.014], [1, -drop]].map(([x, h]) => { const R = r + .034 + h * (.4 + .6 * Math.sin(Math.PI * t)); return [x * k, r + R * Math.cos(a), z + R * Math.sin(a)]; }));
  }
  return skin(rows, { out: [0, 1, .1] });
}
// The lens and its bright rim on the end of a hull row [z, y, w, h].
export const lens = ([z, y, w, h], p, k = .86) => [
  ['chrome', skin([1.04, k].map(s => hullRing(z + (s < 1 ? .009 : 0), y, w * s, h * s, p)), { closed: true, out: [0, 0, 1] })],
  ['lamp', skin([k, .02].map(s => hullRing(z + (s < .5 ? .022 : .009), y, w * s, h * s, p)), { closed: true, out: [0, 0, 1] })],
];
const hullRing = (z, y, w, h, p, n = 12) => Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n - Math.PI / 2; return [w * curve(Math.cos(a), p), y + h * curve(Math.sin(a), p), z]; });

// The sheet of steel: floor and leg shield in one, [y, z, half width, sweep of the edges].
const SHEET = [[.285, -.27, .15, 0], [.273, -.12, .195, 0], [.271, .25, .2, 0], [.29, .36, .205, .012], [.345, .43, .216, .035], [.46, .462, .243, .066], [.63, .445, .256, .09], [.78, .408, .243, .094], [.89, .375, .196, .07], [.945, .358, .105, .025]];
const PEAR = [[-.1, .335, .085, .06], [-.15, .41, .115, .135], [-.23, .468, .148, .198], [-.35, .478, .178, .212], [-.52, .478, .216, .212], [-.68, .474, .222, .2], [-.84, .464, .184, .17], [-.96, .454, .12, .122], [-1.02, .448, .062, .072]];

function vespa(o) {
  const zf = o.front, zr = o.rear, r = o.radius, tilt = [], bar = [], fork = [], f = zf - .62, k = zr + .6;
  const us = [-1, -.76, -.3, .3, .76, 1], T = .015;
  const place = (rows, off) => rows.map(([y, z, w, s], j) => {
    const a = SHEET[Math.max(0, j - 1)], b = SHEET[Math.min(SHEET.length - 1, j + 1)], dz = b[1] - a[1], dy = b[0] - a[0], l = Math.hypot(dz, dy);
    return us.map(u => [u * w, y + off * dz / l, z - off * dy / l - s * u * u + (z > 0 ? f : z < -.2 ? k : 0)]);
  });
  const outer = place(SHEET, 0), inner = place(SHEET, T);
  tilt.push(['body', skin(outer, { out: [0, -.5, 1] })], ['body', skin(inner, { out: [0, .5, -1] })]);
  for (const i of [0, us.length - 1]) tilt.push(['chrome', skin(outer.map((q, j) => [q[i], inner[j][i]]), { out: [i ? 1 : -1, 0, 0] })]);
  tilt.push(['chrome', skin([outer.at(-1), inner.at(-1)], { out: [0, 1, 0] })]);
  for (const x of [-.13, -.065, .065, .13]) tilt.push(['inner', block(.022, .012, .4, x, .292, .07 + f / 2)]);
  // the horn cover down the middle of the shield
  tilt.push(['body', skin([[.93, .368, .05, .03], [.84, .392, .052, .05], [.66, .438, .043, .046], [.48, .461, .032, .026], [.42, .462, .02, .002]].map(([y, z, w, d]) => [[-w, y, z - .004 + f], [-w * .7, y, z + d + f], [w * .7, y, z + d + f], [w, y, z - .004 + f]]), { out: [0, 0, 1] })]);
  tilt.push(['inner', block(.05, .055, .008, 0, .79, .456 + f, -.2)]);
  // the pear, its cooling slots, the joint of the engine cover
  tilt.push(['body', hull(PEAR.map(([z, ...q]) => [z + k, ...q]), { sides: 14, p: .8, lean: .3 })]);
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) tilt.push(['inner', block(.012, .012, .13 - .012 * Math.abs(i - 2), s * (.2195 - .004 * Math.abs(i - 2)), .43 + i * .027, -.66 + k)]);
  // the long saddle
  tilt.push(['seat', hull([[-.17, .668, .07, .03], [-.21, .684, .112, .054], [-.4, .69, .124, .058], [-.6, .697, .136, .062], [-.77, .705, .138, .062], [-.86, .705, .112, .05], [-.89, .7, .078, .025]].map(([z, ...q]) => [z + k, ...q]), { sides: 10, p: .55 })]);
  tilt.push(['chrome', block(.1, .078, .02, 0, .475, -1.02 + k, .1)], ['tail', block(.084, .06, .03, 0, .475, -1.026 + k, .1)]);
  tilt.push(['steel', rod([-.1, .2, -.3 + k], [-.13, .19, -.5 + k], .018, 5)], ['steel', rod([-.13, .19, -.48 + k], [-.15, .2, -.86 + k], .046, 8, .04)]);
  tilt.push(['body', rod([0, .88, .388 + f], [0, .975, .437 + f], .056, 8, .05)]);
  // headset
  const square = o.lamp === 'square', y = o.bar, z = o.barZ, p = square ? .42 : .9, last = [z + .118, y - .004, square ? .098 : .066, square ? .052 : .062];
  bar.push(['body', hull([[z - .15, y + .016, .045, .02], [z - .1, y + .012, .1, .042], [z, y + .004, .118, .054], [z + .08, y - .002, square ? .108 : .084, .058], last], { sides: 12, p, caps: false })]);
  bar.push(...lens(last, p));
  bar.push(['inner', new THREE.CylinderGeometry(.036, .036, .01, 10).rotateX(-.2).translate(0, y + .058, z - .03)]);
  for (const s of [-1, 1]) bar.push(['body', rod([s * .08, y + .008, z - .03], [s * o.grip * .78, y + .012, z - .045], .03, 7, .019)]);
  fork.push(['body', guard(zf, r, .088, -1.5, 1.25, .14)], ['steel', rod([.078, r, zf], [.07, r + .26, zf - .07], .021, 6)], ['steel', block(.02, .07, .07, .078, r, zf)]);
  return { tilt, bar, fork };
}

// [height, front, back, half width] of the big scooter's shield, and its tail [z, centre, half width, half height].
const SHIELD = [[.29, .45, .36, .105], [.4, .515, .345, .16], [.54, .555, .33, .203], [.68, .553, .318, .215], [.8, .508, .308, .192], [.9, .448, .3, .14], [.98, .405, .305, .072]];
const TAIL = [[-.07, .39, .085, .085], [-.17, .465, .142, .155], [-.36, .545, .182, .172], [-.57, .62, .196, .146], [-.78, .69, .178, .108], [-.95, .745, .138, .072], [-1.06, .778, .1, .052]];

function high(o) {
  const zf = o.front, zr = o.rear, r = o.radius, f = zf - .74, k = zr + .68, tilt = [], bar = [], fork = [], sport = o.lamp === 'shield';
  const ring = ([y, a, b, w], g = 0) => [[-1, 0], [-.96, .34], [-.74, .74], [-.32, .98], [.32, .98], [.74, .74], [.96, .34], [1, 0]].map(([u, t]) => [u * w * (1 + g), y, b + (a - b) * t + g * .1 + f]);
  tilt.push(['body', skin(SHIELD.map(q => ring(q)), { out: [0, 0, 1] })]);
  // the footwell: the back of the shield hollowed out, then the floor with its mat
  tilt.push(['inner', skin(SHIELD.map(([y, , b, w]) => [[-w, y, b + f], [-w * .6, y, b + .035 + f], [w * .6, y, b + .035 + f], [w, y, b + f]]), { out: [0, 0, -1] })]);
  const floor = [[-.3 + k, .15], [-.12 + k / 2, .19], [.24 + f, .195], [.375 + f, .15]];
  tilt.push(['body', skin(floor.map(([z, w]) => [[-w * .86, .235, z], [-w, .285, z], [-w * .97, .322, z]]), { out: [-1, 0, 0] })], ['body', skin(floor.map(([z, w]) => [[w * .86, .235, z], [w, .285, z], [w * .97, .322, z]]), { out: [1, 0, 0] })]);
  tilt.push(['inner', skin(floor.map(([z, w]) => [[-w * .97, .322, z], [w * .97, .322, z]]), { out: [0, 1, 0] })], ['inner', skin(floor.map(([z, w]) => [[-w * .86, .235, z], [w * .86, .235, z]]), { out: [0, -1, 0] })]);
  // face: indicators let into the shield, the dark mouth over the wheel, a bright strip down the middle or the twin lamps
  const on = (u, y, g = .012) => { const j = Math.min(SHIELD.length - 2, Math.max(0, SHIELD.findIndex((q, i) => i < SHIELD.length - 1 && y <= SHIELD[i + 1][0]))), t = (y - SHIELD[j][0]) / (SHIELD[j + 1][0] - SHIELD[j][0]), [, a, b, w] = SHIELD[j].map((v, i) => v + (SHIELD[j + 1][i] - v) * t);
    const xs = [[0, .98], [.32, .98], [.74, .74], [.96, .34], [1, 0]], i = Math.max(0, xs.findIndex((q, n) => n < 4 && Math.abs(u) <= xs[n + 1][0])), s = (Math.abs(u) - xs[i][0]) / (xs[i + 1][0] - xs[i][0]);
    return [u * w * (1 + g * 2), y, b + (a - b) * (xs[i][1] + (xs[i + 1][1] - xs[i][1]) * s) + g + f]; };
  const patch = (mat, q, g) => tilt.push([mat, skin([[on(...q[0], g), on(...q[1], g)], [on(...q[3], g), on(...q[2], g)]], { out: [0, 0, 1] })]);
  for (const s of [-1, 1]) {
    if (sport) { patch('inner', [[s * .08, .655], [s * .72, .71], [s * .72, .79], [s * .08, .735]], .01); patch('lamp', [[s * .13, .672], [s * .66, .72], [s * .66, .775], [s * .13, .722]], .016); patch('amber', [[s * .75, .72], [s * .93, .76], [s * .93, .8], [s * .75, .785]], .012); }
    else patch('amber', [[s * .38, .63], [s * .72, .7], [s * .72, .765], [s * .45, .69]], .012);
    patch('inner', [[s * .1, .43], [s * .6, .45], [s * .68, .53], [s * .1, .5]], .008);
  }
  if (!sport) for (const [a, b] of [[.56, .68], [.68, .8], [.8, .89]]) patch('chrome', [[-.13, a], [.13, a], [.13, b], [-.13, b]], .012);
  // tail, its lamp, the step of the saddle
  const back = TAIL.map(([z, ...q]) => [z + k, ...q]), end = [[-1.06, .778, .1, .052], [-1.12, .792, .078, .042], [-1.15, .8, .04, .024]].map(([z, ...q]) => [z + k, ...q]);
  tilt.push(['body', hull(back, { sides: 12, p: .8, lean: .18 })], ['tail', hull(end, { sides: 10, p: .7 })]);
  tilt.push(['seat', hull([[-.13, .6, .07, .03], [-.2, .672, .118, .05], [-.34, .752, .145, .056], [-.52, .79, .156, .058], [-.66, .815, .155, .062], [-.74, .855, .15, .066], [-.92, .872, .13, .056], [-1.02, .872, .085, .03]].map(([z, ...q]) => [z + k, ...q]), { sides: 10, p: .6 })]);
  for (const s of [-1, 1]) {
    // the dark lower edge of the tail and the bright line over it
    tilt.push(['trim', hull([[-.3, .44, .01, .02], [-.42, .468, .02, .05], [-.62, .535, .024, .058], [-.82, .625, .016, .036], [-.93, .68, .008, .012]].map(([z, ...q]) => [z + k, ...q]), { sides: 6, x: s * .176, p: 1 })]);
    if (o.rail !== false) tilt.push(['steel', rod([s * .165, .79, -.74 + k], [s * .13, .868, -1.12 + k], .013, 5)]);
  }
  if (o.rail !== false) tilt.push(['steel', rod([-.13, .868, -1.12 + k], [.13, .868, -1.12 + k], .013, 5)]);
  // engine and transmission on the left, silencer on the right, the shock, the plate's arm
  tilt.push(['engine', hull([[-.16, .32, .04, .05], [-.24, .31, .055, .085], [-.44, .29, .056, .08], [-.68, r + .015, .05, .088], [-.78, r + .01, .034, .055]].map(([z, ...q]) => [z + k, ...q]), { sides: 8, x: .125, p: .7 })]);
  tilt.push(['steel', new THREE.CylinderGeometry(.05, .05, .012, 10).rotateZ(Math.PI / 2).translate(.182, r + .012, -.66 + k)], ['steel', rod([.125, r + .03, -.72 + k], [.13, .62, -.8 + k], .021, 6)]);
  tilt.push(['inner', hull([[-.4, .3, .035, .035], [-.5, .32, .058, .066], [-.86, .375, .058, .066], [-.95, .388, .04, .046]].map(([z, ...q]) => [z + k, ...q]), { sides: 8, x: -.17, p: .8 })], ['steel', block(.01, .06, .26, -.232, .356, -.7 + k, .15)]);
  tilt.push(['inner', rod([0, .72, -.95 + k], [0, .5, -1.12 + k], .034, 5, .05)]);
  // handlebar: the cowl with the lamp for a nose, and the screen
  const y = o.bar, z = o.barZ, nose = [z + .1, y - .012, .092, .056];
  tilt.push(['inner', rod([0, .93, .36 + f], [0, y - .02, z], .044, 7)]);
  if (sport) bar.push(['inner', hull([[z - .09, y + .02, .09, .03], [z, y + .02, .12, .05], [z + .07, y, .07, .04]], { sides: 8, p: .6 })]);
  else {
    bar.push(['body', hull([[z - .12, y + .014, .1, .03], [z - .07, y + .012, .142, .054], [z + .02, y + .002, .142, .064], nose], { sides: 12, p: .7, caps: false })], ...lens(nose, .75, .9));
    bar.push(['inner', hull([[z - .13, y + .022, .085, .02], [z - .06, y + .05, .1, .022], [z, y + .045, .08, .018]], { sides: 8, p: .6 })]);
  }
  if (o.screen) {
    const H = o.screen, at = (u, t, d) => { const w = .165 * (t < .75 ? .84 + .16 * Math.sin(t * 2.6) : .98 - (t - .75) * 1.5); return [u * w, y + .035 + H * t, z + .085 - .34 * H * t - .05 * u * u + d]; };
    const sheet = d => [0, .3, .75, 1].map(t => [-1, -.4, .4, 1].map(u => at(u, t, d)));
    bar.push(['glass', skin(sheet(.004), { out: [0, 0, 1] })], ['glass', skin(sheet(-.004), { out: [0, 0, -1] })]);
  }
  fork.push(['body', guard(zf, r, .088, -1.05, 1.1)]);
  for (const s of [-1, 1]) fork.push(['steel', rod([s * .082, r, zf], [s * .072, .57, zf - .12], .021, 6)]);
  return { tilt, bar, fork };
}

export const scooterShell = (kind, o) => (kind === 'vespa' ? vespa : high)(o);
