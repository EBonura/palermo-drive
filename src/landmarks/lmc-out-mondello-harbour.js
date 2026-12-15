// Outskirts lane "est", Mondello harbour (12 Dec 2026). Read off the Esri aerial (zoom 18, about 0.22 m a pixel) and the earlier Mondello landmark file (lmc-mondello.js):
// the real little port is a quay along the road, a long concrete pier (the pontile) with boats on both sides, two floating pontoons with rows of white motor boats and yachts stern-in
// on both sides, a third pontoon along the west wall of the east mole, and the mole itself: a wide paved quay with a rubble breakwater round its outer edge.
// The tiled quay and mole use MONDELLO_PAVING. Hull profiles, paint and pontoon material are in mondello-boats.js.
// Boat counts and position estimates are from the aerial. Berth spacing limits the beam in the tighter rows.
import * as THREE from 'three';
import { marinaPaint, moored, walkway } from './mondello-boats.js';
import { part, begin, end, groundY, initShared, RNG } from './lmc-kit.js';

const SEAL = -0.2;
// aerial pixels (1600 x 900 view centred on (-2985, -10105), 0.2225 m a pixel) to game metres
const W = (px, py) => [-2985 + (px - 800) * 0.2225, -10105 + (py - 450) * 0.2225];
// [from px, to px, boats on side -1 (left of the way from->to), boats on side +1]
const PONTOONS = [
  { a: [845, 300], b: [1000, 690], n: [27, 27], deck: 1.8 },
  { a: [470, 585], b: [790, 885], n: [22, 14], deck: 1.8 },
  { a: [1035, 285], b: [1098, 445], n: [0, 13], deck: 1.4 },
];
const PIER = { a: [690, 340], b: [812, 642], n: [24, 20] };   // the concrete pontile
const RUBBLE_PX = [[1300, 262], [1352, 292], [1340, 332], [1295, 378], [1245, 432], [1210, 482], [1228, 560], [1248, 607]];
const PAINT = ['#fffdf6','#f8f8ee','#f8ecd2','#e1eaf3','#fffaf3','#c2d7ee','#ffe0ca','#f0ead7'];

function boat(r, x, z, bowDx, bowDz, len, pitch, fishing) {
  if (groundY(x, z) > -.35) return;
  // Preserve the placement stream, including its gaps and the seeded breakwater.
  const shade = Math.floor(r()*8), covered = r() < .55, light = covered && r() < .7;
  const style = fishing && shade < 7 ? shade % 2 : 2;
  const cabin = covered && style === 2;
  const beam = Math.min(len * (fishing ? .32 : .34), pitch-.4);
  moored(x,SEAL,z,Math.atan2(bowDx,bowDz),len,beam,style,cabin,PAINT[light ? 0 : shade]);
}

let materialsReady = false;
function buildHarbour() {
  if (!materialsReady) { initShared(); marinaPaint(); materialsReady = true; }
  const r = RNG(9051); begin(SEAL);
  for (const P of PONTOONS) {
    const [ax, az] = W(...P.a), [bx, bz] = W(...P.b), L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
    // Four metre floating sections. Cap just the ends of each wet run.
    const spans = Math.ceil(L/4), yaw = Math.atan2(tx,tz);
    const sections = Array.from({ length: spans }, (_,i) => {
      const l = Math.min(4, L-4*i), u = 4*i+l/2, x = ax+tx*u, z = az+tz*u;
      return groundY(x,z) < -.1 ? { x,z,l } : null;
    });
    sections.forEach((s,i) => {
      if (s) walkway(s.x,SEAL-.1,s.z,yaw,P.deck,.35,s.l,false,!sections[i-1],!sections[i+1]);
    });
    [-1, 1].forEach((side, si) => { const n = P.n[si]; for (let k = 0; k < n; k++) {
      if (r() < 0.08) continue; const u = (k + 0.5) * (L - 6) / n + 4, len = 5.5 + r() * 4.5, d = P.deck / 2 + 0.3 + len / 2;
      boat(r, ax + tx * u + nx * side * d, az + tz * u + nz * side * d, nx * side, nz * side, len, (L-6)/n, false);   // stern to the pontoon, bow out
    } });
  }
  { // the pontile: a concrete pier, 4.6 m wide, its top 1.1 m above the sea, boats along both sides
    const [ax, az] = W(...PIER.a), [bx, bz] = W(...PIER.b), L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = -tz, nz = tx;
    const spans = Math.ceil(L/6);
    for (let i=0; i<spans; i++) {
      const u = (i+.5)*L/spans;
      walkway(ax+tx*u,SEAL-.4,az+tz*u,Math.atan2(tx,tz),4.6,1.5,L/spans,true,i===0,i===spans-1);
    }
    [-1, 1].forEach((side, si) => { const n = PIER.n[si]; for (let k = 0; k < n; k++) {
      if (r() < 0.1) continue; const u = (k + 0.5) * (L - 8) / n + 6, len = 4.5 + r() * 4, d = 2.3 + 0.3 + len / 2;
      boat(r, ax + tx * u + nx * side * d, az + tz * u + nz * side * d, nx * side, nz * side, len, (L-8)/n, true);
    } });
  }
  { // the rubble armour round the outer edge of the mole: ragged boulders in two rows
    const rock = new THREE.IcosahedronGeometry(1, 0);
    for (let i = 0; i < RUBBLE_PX.length - 1; i++) {
      const [ax, az] = W(...RUBBLE_PX[i]), [bx, bz] = W(...RUBBLE_PX[i + 1]), L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = tz, nz = -tx;   // normal pointing out to sea (east)
      for (let t = 0; t < L; t += 3.2) for (let row = 0; row < 2; row++) {
        const d = 1.5 + row * 3.6 + r() * 1.4, s = 1.1 + r() * 0.9, x = ax + tx * t + nx * d, z = az + tz * t + nz * d, g = groundY(x,z), y = Math.max(g, SEAL - 0.3) + s * 0.25;
        if (g < -2.2) continue;
        part('flat', rock, { p: [x, y, z], s: [s * 1.3, s * 0.8, s * 1.1], ry: r() * 6, c: ['#c4c2bb', '#aeaca5', '#9a9892'][(r() * 3) | 0], noao: true });
      }
    }
  }
  // The original aerial stopped at the southern edge of the frame.
  // Esri 18/100925/140776 and the mapped pier lines continue into -6_-20.
  // Finish the floating walkway and its return after the old seeded berths.
  const elbow = [-2950, -9965.3];
  const arms = [
    [W(...PONTOONS[1].b), elbow, [9,-17,26,-33,42,49], .115],
    [[-2952.9,-9961], [-2907.5,-10024.7], [-20,-32,-47,-61], .10]
  ];
  for (const [[x,z],[u,v],berths,depth] of arms) {
    const len = Math.hypot(u-x,v-z), tx = (u-x)/len, tz = (v-z)/len;
    const yaw = Math.atan2(tx,tz), n = Math.ceil(len/6), span = len/n;
    // Slight height offset prevents coplanar faces at the elbow.
    for (let i=0; i<n; i++) {
      const d = (i+.5)*span;
      walkway(x+tx*d,SEAL-depth,z+tz*d,yaw,1.8,.35,span,false,i===0,i===n-1);
    }
    // Signed distance along the arm selects the berth side.
    for (const berth of berths) {
      const d = Math.abs(berth), side = Math.sign(berth);
      const l = 5 + r()*2, offset = (.9+.3+l/2)*side;
      moored(x+tx*d-tz*offset,SEAL,z+tz*d+tx*offset,Math.atan2(-tz*side,tx*side),
        l,2.1,2,l>6,PAINT[Math.floor(r()*PAINT.length)]);
    }
  }
  return end('Mondello harbour pontoons');
}
export const OUT_MONDELLO_HARBOUR = [
  { name: 'Mondello harbour pontoons', x: -2985, z: -10095, radius: 150, skipIds: [], build: buildHarbour },
];
