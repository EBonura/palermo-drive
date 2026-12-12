// Outskirts lane "est", Vergine Maria coast (12 Dec 2026): the Tonnara Bordonaro (the old tuna fishery of Vergine Maria, OSM w278477636 north range with its round tower and
// w1294656422 east wing, x 624 to 665, z -5569 to -5513). The generic builder drew two plain boxes; the references show a pale ochre plastered block with small windows, a round
// tower at the east end with a corbelled balcony, and a lower stone-faced part with dark arched doors, a flat roof with a parapet.
// Looked at (nothing copied): Wikimedia Commons "Tonnara Bordonaro Vergine Maria.jpg", "Torre Vergine Maria.jpg", "Tonnara Bordonaro.jpg"; Mapillary street photos from the road on
// its south side (1117317118772066, 916205725888268, 526808242017582, 517860062717036: the long pale ashlar wall with its pointed arch); the Esri aerial at zoom 19 for the footprints.
// Not verified: the real heights (the lidar says 15 m on the north range, probably the tower: the block is drawn 13 m and the tower 15 m), the courtyard sides, the west and south
// faces (taken as the Commons views repeated), the pointed arch on the south wall (left to the generic building), the battered foot of the wall (drawn as a plain stone plinth).

import { prism, cyl, bx, defMat, groundY, initShared, begin, end, RNG, noiseDots, ringSegs } from './lmc-kit.js';

const NORTH = [[653.4, -5556.0], [623.7, -5559.2], [624.0, -5561.5], [624.6, -5566.4], [624.9, -5569.0], [645.8, -5566.7], [655.6, -5565.6], [656.8, -5565.4], [660.5, -5565.9], [664.1, -5563.9], [665.3, -5560.5], [665.1, -5558.2], [663.2, -5555.8], [660.8, -5555.2], [654.5, -5555.9]];
const EAST = [[654.5, -5557.3], [651.6, -5521.4], [650.9, -5513.8], [657.7, -5512.5], [660.8, -5556.6]];   // (its north end runs a metre into the north range, so the two never share a wall plane)
const TOWER = [659.6, -5560.6, 6.3];   // (wide enough to cover the rounded end of the footprint, which reaches 6 m from this centre: no wall of the block shows through the drum)
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // ochre plaster with one small shuttered window per bay and floor (tile 4.2 m wide, 3.6 m high = one floor)
  defMat('vmWall', 128, 128, [4.2, 3.6], (g, w, h) => {
    g.fillStyle = '#d9bf88'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, 500, 3, 9401, ['rgba(120,90,50,0.14)', 'rgba(240,225,185,0.2)', 'rgba(150,140,125,0.14)']);
    const r = RNG(9402); for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(150,135,115,0.22)'; g.beginPath(); g.ellipse(r() * w, r() * h, 10 + r() * 16, 8 + r() * 12, r() * 3, 0, 7); g.fill(); }
    g.fillStyle = '#efe0b8'; g.fillRect(w * 0.42, h * 0.2, w * 0.16, h * 0.46);
    g.fillStyle = '#3c3a33'; g.fillRect(w * 0.45, h * 0.24, w * 0.1, h * 0.38);
    g.fillStyle = 'rgba(30,26,20,0.3)'; g.fillRect(0, h - 2, w, 2);
  });
  defMat('vmStone', 256, 256, [3.2, 3.2], (g, w, h) => { g.fillStyle = '#b5a68b'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 1400, 3.5, 9403, ['rgba(70,58,44,0.22)', 'rgba(225,210,180,0.22)', 'rgba(110,98,80,0.18)']); g.fillStyle = 'rgba(60,50,40,0.3)'; for (let y = 0; y < h; y += 40) g.fillRect(0, y, w, 2); });
}
function range(P, plinth, top, name) {
  const ys = P.map(p => groundY(p[0], p[1])), lo = Math.min(...ys), hi = Math.max(...ys), y0 = hi + plinth;
  prism('vmStone', P, lo - 0.5, y0);
  prism('vmWall', P, y0, hi + top);
  prism('flat', P, hi + top, hi + top + 0.2, { c: '#8d8a82' });
  return hi + top;
}
function buildTonnara() {
  mats();
  const ysN = NORTH.map(p => groundY(p[0], p[1])), hiN = Math.max(...ysN);
  begin(Math.min(...ysN));
  const topN = range(NORTH, 3.0, 13.0), topE = range(EAST, 2.4, 6.0);
  // the round tower (it covers the rounded east end of the footprint), a little higher than the block, with a corbelled ring and a parapet
  const [tx, tz, tr] = TOWER, gy = groundY(tx, tz);
  cyl('vmStone', tr, tr + 0.4, hiN + 3.0 - gy + 0.5, 20, { p: [tx, gy - 0.5, tz] });
  cyl('vmWall', tr, tr, topN + 2.0 - (hiN + 3.0), 20, { p: [tx, hiN + 3.0, tz] });
  cyl('flat', tr + 0.7, tr, 0.6, 20, { p: [tx, topN + 2.0 - 1.6, tz], c: '#a79a82' });   // the corbelled ring under the parapet
  cyl('flat', tr + 0.05, tr + 0.05, 0.9, 20, { p: [tx, topN + 2.0, tz], c: '#d3b985' });  // the parapet
  cyl('flat', tr - 0.1, tr - 0.1, 0.15, 20, { p: [tx, topN + 2.05, tz], c: '#8d8a82' });
  bx('flat', null, tx + tr - 0.4, tx + tr + 1.1, topN - 1.2, topN - 1.0, tz - 0.9, tz + 0.9, { c: '#7a6a52' });   // the small balcony on the east side
  const o = end('Tonnara Bordonaro'); o.userData.solids = [[NORTH.flat(), null, topN], [EAST.flat(), null, topE]]; return o;
}
export const OUT_VM = [
  { name: 'Tonnara Bordonaro', x: 645, z: -5540, radius: 40, skipIds: ['w278477636', 'w1294656422'], walls: [...ringSegs(NORTH), ...ringSegs(EAST)], build: buildTonnara },
];
