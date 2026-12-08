// City landmarks, Sferracavallo: the shore round the Baia del Corallo and Punta di Barcarello, and the scrub on the headland. Built in code, beside the hotel (src/lmc-bellevue.js).
// What the photos show and the streamed ground lacked (guest and travel photos of the cove, Commons/blog shots of Barcarello, the old aerial postcard): the sea meets a band of pale grey
// limestone, not grass: low shelves and slabs a metre or two above the water, broken blocks and boulders at the edge, dark wet rock at the waterline and rocks showing under the clear water;
// above it the headland is low Mediterranean scrub (lentisk and dwarf palm clumps) with agaves and the odd prickly pear. Lines from OSM: coastline w1042857352 and w1042857354, scrub w1320935817,
// w1320935820, w1487567799. Rocks follow the coastline, so where the streamed shore is a few metres off the OSM line the band still covers it. Not verified: the exact spots of single boulders.
import * as THREE from 'three';
import { PI, defMat, begin, end, crag, sphere, cone, cyl, box, palm, ensureTrunk, frame, gridMesh, groundY, initShared, RNG, noiseDots } from './lmc-kit.js';

const COAST = [[-7961,-9331,-7966,-9334,-7966,-9340,-7971,-9344,-7975,-9343,-7980,-9353,-7984,-9360,-7986,-9367,-7986,-9376,-7989,-9379,-7992,-9375,-7998,-9373,-8004,-9375,-8011,-9380,-8022,-9386,-8027,-9390,-8030,-9394,-8034,-9413,-8035,-9432,-8032,-9450,-8023,-9468,-8016,-9487,-8016,-9495,-8015,-9510,-8000,-9521,-7992,-9525,-7995,-9533,-7995,-9539,-7995,-9548,-7993,-9552,-7988,-9553,-7990,-9557,-7991,-9561,-7992,-9567,-7992,-9576,-8000,-9591,-8001,-9602,-8002,-9612,-8000,-9625,-8005,-9629,-8020,-9651,-8021,-9657,-8025,-9662,-8032,-9669,-8049,-9680,-8067,-9694,-8076,-9708,-8089,-9710,-8098,-9716,-8107,-9722,-8123,-9722,-8134,-9728,-8150,-9727,-8171,-9717,-8192,-9709,-8204,-9705,-8213,-9701,-8225,-9686,-8229,-9679,-8242,-9673,-8253,-9669,-8257,-9671,-8262,-9674,-8268,-9684,-8276,-9683], [-8276,-9683,-8277,-9673,-8272,-9670,-8273,-9661,-8277,-9654,-8280,-9651,-8281,-9647,-8286,-9642,-8281,-9635,-8282,-9624,-8276,-9612,-8273,-9604,-8268,-9598,-8264,-9583,-8267,-9573,-8269,-9567,-8273,-9566,-8272,-9559,-8276,-9548,-8276,-9544,-8273,-9540,-8270,-9535,-8279,-9533,-8282,-9518,-8285,-9508,-8287,-9501,-8291,-9503,-8293,-9507,-8298,-9506,-8297,-9492,-8298,-9484,-8301,-9480,-8293,-9472,-8286,-9463,-8288,-9454,-8294,-9454,-8300,-9458,-8304,-9456,-8312,-9441,-8311,-9429,-8313,-9417,-8325,-9406,-8323,-9401,-8326,-9398,-8330,-9399,-8331,-9393,-8330,-9389,-8334,-9380,-8342,-9375,-8350,-9371,-8348,-9361,-8349,-9351,-8357,-9340,-8359,-9335,-8365,-9336,-8369,-9336,-8375,-9335,-8377,-9331,-8387,-9320,-8389,-9312,-8393,-9307,-8397,-9307,-8401,-9311,-8406,-9313,-8415,-9307,-8418,-9310,-8422,-9314,-8427,-9315,-8429,-9309,-8439,-9307,-8451,-9310,-8458,-9312,-8467,-9314,-8476,-9313,-8483,-9309,-8483,-9303,-8490,-9303,-8501,-9300,-8499,-9305,-8499,-9309,-8504,-9305,-8508,-9304,-8555,-9301,-8565,-9302,-8581,-9301,-8595,-9304,-8601,-9300,-8607,-9303,-8613,-9302,-8620,-9300,-8621,-9304,-8629,-9305,-8653,-9308,-8667,-9306,-8679,-9306,-8685,-9309,-8721,-9307,-8737,-9307,-8752,-9313,-8784,-9313,-8803,-9314,-8806,-9309,-8819,-9312,-8826,-9310,-8834,-9311,-8841,-9317,-8843,-9323,-8845,-9328,-8848,-9331,-8852,-9331,-8856,-9328,-8866,-9332,-8869,-9340,-8872,-9344,-8878,-9348,-8882,-9349,-8889,-9356,-8889,-9361,-8889,-9366,-8894,-9367,-8898,-9366,-8902,-9365,-8904,-9359,-8906,-9364,-8903,-9369,-8904,-9376,-8910,-9376,-8914,-9381,-8915,-9387,-8919,-9394,-8920,-9398,-8925,-9402,-8925,-9412,-8929,-9413,-8930,-9405,-8934,-9405,-8934,-9421,-8941,-9422,-8947,-9416,-8948,-9421]];
// Via Plauto along Barcarello (OSM w86493957, the part by the sea): the new seafront promenade (2023) runs on its sea side
const ROAD = [-8256,-9392,-8266,-9381,-8274,-9371,-8283,-9357,-8293,-9341,-8300,-9330,-8306,-9320,-8314,-9311,-8325,-9299,-8334,-9291,-8345,-9282,-8358,-9274,-8370,-9268,-8384,-9261,-8400,-9256,-8413,-9252,-8433,-9248,-8456,-9244,-8485,-9241,-8523,-9240,-8552,-9242,-8591,-9244,-8626,-9246,-8685,-9250,-8768,-9256,-8801,-9260,-8834,-9268,-8860,-9278,-8887,-9288,-8904,-9296,-8914,-9301,-8933,-9312];
const SCRUB = [[-9048,-9352,-9033,-9362,-9007,-9372,-8981,-9374,-8967,-9371,-8945,-9372,-8934,-9363,-8922,-9344,-8894,-9328,-8886,-9314,-8867,-9312,-8850,-9305,-8839,-9298,-8824,-9288,-8807,-9282,-8786,-9278,-8770,-9273,-8754,-9278,-8735,-9283,-8716,-9287,-8691,-9283,-8674,-9280,-8654,-9276,-8628,-9271,-8613,-9268,-8599,-9267,-8578,-9270,-8556,-9270,-8519,-9264,-8498,-9267,-8478,-9273,-8465,-9282,-8403,-9288,-8374,-9299,-8343,-9324,-8323,-9348,-8310,-9378,-8295,-9403,-8282,-9425,-8259,-9428,-8253,-9455,-8243,-9478,-8251,-9496,-8233,-9524,-8229,-9551,-8210,-9577,-8186,-9562,-8168,-9533,-8156,-9503,-8182,-9508,-8203,-9496,-8209,-9472,-8200,-9455,-8202,-9448,-8247,-9409,-8275,-9381,-8292,-9350,-8311,-9320,-8336,-9295,-8372,-9271,-8415,-9256,-8459,-9248,-8521,-9244,-8636,-9254,-8760,-9261,-8800,-9265,-8828,-9274,-8877,-9291,-8914,-9309,-8954,-9334,-8997,-9358,-9014,-9362], [-8122,-9502,-8136,-9526,-8147,-9544,-8135,-9552,-8151,-9578,-8177,-9562,-8188,-9581,-8174,-9592,-8149,-9602,-8163,-9613,-8163,-9626,-8177,-9648,-8147,-9669,-8110,-9678,-8088,-9668,-8074,-9665,-8062,-9655,-8050,-9652,-8036,-9638,-8024,-9630,-8012,-9618,-8025,-9601,-8040,-9587,-8041,-9577,-8104,-9517], [-8146,-9305,-8146,-9286,-8134,-9270,-8107,-9255,-8100,-9261,-8111,-9283,-8144,-9312,-8160,-9341,-8165,-9364,-8164,-9384,-8161,-9393,-8177,-9380,-8191,-9392,-8207,-9352,-8208,-9329,-8218,-9305,-8202,-9312,-8177,-9320,-8157,-9308]];
const T = 500;   // the streaming tile size (src/world.js): one model per tile, built with that tile
const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const inPoly = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };


const RP = pairs(ROAD);
function roadDist(x, z) { let best = 1e9; for (let i = 0; i < RP.length - 1; i++) { const [ax, az] = RP[i], [bx, bz] = RP[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; }
const PROM_IN = 4.6, PROM_W = 7.4;   // the promenade: from 4.6 m off the road's centre line, 7.4 m wide (photos: grey kerb strip, red cycle lane, grey walk, a low white wall on the rocks side)

function defMats() {
  initShared(); ensureTrunk();
  defMat('bcLime', 256, 256, [5, 5], (g, w, h) => {   // weathered limestone: pale grey with darker pits and cracks, sea-worn
    g.fillStyle = '#dcdcd6'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, 2200, 3.5, 1401, ['rgba(70,66,58,0.28)', 'rgba(245,242,232,0.3)', 'rgba(130,124,110,0.25)', 'rgba(40,38,34,0.2)']);
    const r = RNG(1402); g.strokeStyle = 'rgba(50,46,40,0.35)'; g.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  }, { side: THREE.DoubleSide });
}
// points every `step` metres along every coastline, with the unit normal of the line there
function walk(step) {
  const out = [];
  for (const f of COAST) {
    const p = pairs(f);
    out.push(null);   // a break between coastlines
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.1) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let s = 0; s < L; s += step) out.push([ax + tx * s, az + tz * s, -tz, tx]);
    }
  }
  return out;
}
const PTS = walk(2.2).map(q => q && q[0] > -8006 && q[1] < -9535 && q[1] > -9600 ? null : q);   // not across the sailing club's slipway (w1550985949)
const LIME = ['#f3ead9', '#e8dfcc', '#ddd3bf', '#f0e8d8', '#d3c9b4'], WET = ['#77756f', '#66655f', '#85837b'];
function buildShore(ti, tj) {
  defMats();
  const rn = RNG(1410 + ti * 31 + tj * 7);
  begin(0);
  let n = 0;
  // 1. the shore platform: one continuous rough band along the coast instead of separate slabs. Each row crosses the coastline at one point: from a few metres out (under water)
  // to where the scrub starts, the heights jittered so the shelf is stepped and pitted; the outer columns are wet dark rock, the rest pale limestone, the last column tucks under the ground.
  const OFF = [-4.5, -2.2, -0.4, 0.6, 2.2, 3.8, 5.6, 7.6, 10];
  const runs = []; let cur = [];
  for (const q of PTS) { const inT = q && Math.floor(q[0] / T) === ti && Math.floor(q[1] / T) === tj; if (inT) cur.push(q); else { if (cur.length > 1) runs.push(cur); cur = []; } }
  if (cur.length > 1) runs.push(cur);
  { const split = []; for (const run of runs) { let c0 = [run[0]]; for (let i = 1; i < run.length; i++) { const a = run[i - 1], b = run[i]; if (a[2] * b[2] + a[3] * b[3] < 0.8) { if (c0.length > 1) split.push(c0); c0 = []; } c0.push(b); } if (c0.length > 1) split.push(c0); } runs.length = 0; runs.push(...split); }
  for (const run of runs) {   // smooth the normals along a run, so long rows up to the promenade never fan out or cross
    const sm = run.map((q, i) => { let ax = 0, az = 0; for (let k = Math.max(0, i - 4); k <= Math.min(run.length - 1, i + 4); k++) { ax += run[k][2]; az += run[k][3]; } const l = Math.hypot(ax, az) || 1; return [q[0], q[1], ax / l, az / l]; });
    run.splice(0, run.length, ...sm);
  }
  for (const run of runs) {
    let vote = 0; for (const [x, z, nx, nz] of run) vote += groundY(x + nx * 6, z + nz * 6) >= groundY(x - nx * 6, z - nz * 6) ? 1 : -1;
    const sg = vote >= 0 ? 1 : -1, wet = [], dry = []; let lastR = null;
    for (const [x, z, nx, nz] of run) {
      const lx = nx * sg, lz = nz * sg, tx = -lz, tz = lx, rd = roadDist(x, z), reach0 = rd < 140 ? Math.max(0.75, (rd - PROM_IN - PROM_W + 4) / 10) : 0.75 + rn() * 0.5, reach = lastR === null ? reach0 : Math.max(lastR - 0.35, Math.min(lastR + 0.35, reach0)), row = []; lastR = reach;   // by the promenade the bare shelf runs all the way up to its wall
      for (let j = 0; j < OFF.length; j++) {
        const d = OFF[j] * (OFF[j] > 0 ? reach : 1), jt = j === OFF.length - 1 ? 0 : 0.7, px = x + lx * d + tx * (rn() - 0.5) * jt * 2, pz = z + lz * d + tz * (rn() - 0.5) * jt * 2, gy = groundY(px, pz);
        let y;
        if (d < -1) y = -0.9 + d * 0.12 + rn() * 0.5;                                            // under the water: rocks showing through
        else if (j === OFF.length - 1) y = rd < 140 ? gy + 0.1 : gy - 0.25;                    // tucked under the ground (by the promenade: up the bank, under the wall's face)
        else y = Math.max(gy, 0) + 0.12 + rn() * rn() * (d < 1.5 ? 1.2 : rd < 140 ? 0.3 : 0.45) + (rn() < 0.08 ? 0.45 : 0);   // the shelf: broad and pitted, stepped at the sea edge, now and then a raised lip
        row.push([px, y, pz]);
      }
      wet.push(row.slice(0, 4)); dry.push(row.slice(3));
    }
    const uvf = (i, j, q) => [q[0] / 5 + q[1] / 7, q[2] / 5 - q[1] / 7];
    gridMesh('bcLime', wet, uvf, { c: '#a8a397' });
    gridMesh('bcLime', dry, uvf, { c: '#efe6d4' });   // sea-worn limestone reads warm grey-beige in the photos, not white
    // 2. loose blocks and boulders on the shelf and at the edge, and a few out in the water
    for (const [x, z, nx, nz] of run) {
      const lx = nx * sg, lz = nz * sg;
      if (rn() < 0.22) { const o = -1 + rn() * 6, bx = x + lx * o, bz = z + lz * o, top = Math.max(0, groundY(bx, bz)) + 0.5 + rn() * rn() * 2.4, r = 0.6 + rn() * 1.4;
        crag('bcLime', frame(bx, top, bz, rn() - 0.5, rn() - 0.5), r * 0.7, r * (0.45 + rn() * 0.3), top + 2, { cap: true, seg: 9, rows: 3, spread: 1.7, jit: 0.4, rough: 0.2, rx: (rn() - 0.5) * 0.7, rz: (rn() - 0.5) * 0.7, seed: n++, c: LIME[Math.floor(rn() * LIME.length)] }); }
      if (rn() < 0.1) { const o = 4 + rn() * 8, bx = x - lx * o, bz = z - lz * o, r = 0.5 + rn() * 1.1, top = 0.02 + rn() * 0.3;
        crag('bcLime', frame(bx, top, bz, rn() - 0.5, rn() - 0.5), r * 0.55, r * 0.45, top + 4, { cap: true, seg: 9, rows: 3, spread: 2.4, jit: 0.4, rough: 0.2, rx: (rn() - 0.5) * 0.6, seed: n++, c: WET[n % 3] }); }
    }
  }
  // 4. the scrub on the headland: dark green clumps, agaves, a few prickly pears
  for (const f of SCRUB) {
    const p = pairs(f); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cnt = Math.round((x1 - x0) * (z1 - z0) / 55);
    for (let k = 0; k < cnt; k++) {
      const x = x0 + rn() * (x1 - x0), z = z0 + rn() * (z1 - z0);
      if (Math.floor(x / T) !== ti || Math.floor(z / T) !== tj || !inPoly(p, x, z)) continue;
      const gy = groundY(x, z); if (gy < 0.8 || x < -8290) continue;   // west of the hotel the coast strip is the bare shelf and the promenade
      const q = rn();
      if (q < 0.82) { const r = 0.5 + rn() * 0.9; sphere('flat', r, { p: [x, gy + r * 0.35, z], ky: 0.6, seg: 6, c: ['#4d5e34', '#5b6b3a', '#435230', '#6b7445'][k % 4] }); if (rn() < 0.5) sphere('flat', r * 0.7, { p: [x + r * 0.7, gy + r * 0.25, z + r * 0.3], ky: 0.6, seg: 5, c: '#55663a' }); }
      else if (q < 0.94) { for (let l = 0; l < 7; l++) { const a = l * 2 * PI / 7 + rn() * 0.4; cone('flat', 0.09, 1.0 + rn() * 0.4, 3, { p: [x, gy, z], rx: 0.75 * Math.cos(a), rz: 0.75 * Math.sin(a), c: '#7c9a8a' }); } }   // an agave: grey-green leaves fanned out
      else { for (let l = 0; l < 5; l++) box('flat', 0.45, 0.6, 0.08, { p: [x + (rn() - 0.5) * 0.8, gy + 0.2 + l * 0.35, z + (rn() - 0.5) * 0.8], ry: rn() * PI, rz: (rn() - 0.5) * 0.8, c: '#6f8f4a' }); }   // a prickly pear: stacked pads
    }
  }

  // 5. the Barcarello promenade on the sea side of Via Plauto: kerb strip, red cycle lane, grey walk, a low white wall, lamp posts and palms in round planters
  { const STRIPS = [[0, 1.0, '#b9b6ae'], [1.0, 3.6, '#a8473d'], [3.6, 7.0, '#c4c0b6'], [7.0, 7.4, '#efede6']], rows = [];
    for (let i = 0; i < RP.length - 1; i++) {
      const [ax, az] = RP[i], [bx, bz] = RP[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
      let nx = -tz, nz = tx; if (nz > 0) { nx = -nx; nz = -nz; }   // the sea is to the north here (-z)
      for (let t = 0; t < L; t += 3) { const x = ax + tx * t, z = az + tz * t; rows.push([x, z, nx, nz, tx, tz]); }
    }
    const mine = rows.filter(([x, z]) => Math.floor(x / T) === ti && Math.floor(z / T) === tj);
    if (mine.length > 1) {
      for (const [a, b, c] of STRIPS) {
        const P = mine.map(([x, z, nx, nz]) => [a, b].map(d => { const px = x + nx * (PROM_IN + d), pz = z + nz * (PROM_IN + d); return [px, Math.max(groundY(x, z), groundY(px, pz)) + 0.18, pz]; }));
        gridMesh('flat', P, () => [0, 0], { c });
      }
      // the low white wall along the outer edge and its face down to the rocks: continuous strips, not boxes
      const E = mine.map(([x, z, nx, nz]) => { const ex = x + nx * (PROM_IN + PROM_W), ez = z + nz * (PROM_IN + PROM_W); return [ex, ez, Math.max(groundY(x, z), groundY(ex, ez)) + 0.18, nx, nz]; });
      gridMesh('flat', E.map(([ex, ez, ey, nx, nz]) => [[ex - nx * 0.35, ey + 0.55, ez - nz * 0.35], [ex, ey + 0.55, ez]]), () => [0, 0], { c: '#f6f4ee' });   // wall top
      gridMesh('flat', E.map(([ex, ez, ey, nx, nz]) => [[ex - nx * 0.35, ey, ez - nz * 0.35], [ex - nx * 0.35, ey + 0.55, ez - nz * 0.35]]), () => [0, 0], { c: '#e9e6dd' });   // its walk side
      gridMesh('bcLime', E.map(([ex, ez, ey, nx, nz]) => [[ex, ey + 0.55, ez], [ex + nx * 2.2, Math.min(ey, groundY(ex + nx * 3, ez + nz * 3)) - 0.6, ez + nz * 2.2]]), (i, j, q) => [q[0] / 4 + q[2] / 4, q[1] / 4], { c: '#e2dccd' });   // the face down to the shelf
      let k = 0;
      for (const [x, z, nx, nz, tx, tz] of mine) {
        const ex = x + nx * (PROM_IN + PROM_W), ez = z + nz * (PROM_IN + PROM_W), ey = Math.max(groundY(x, z), groundY(ex, ez)) + 0.18;
        if (k % 9 === 0) {   // a lamp post on the walk, by the wall: grey pole, a short arm over the walk
          const lx = ex - nx * 0.9, lz = ez - nz * 0.9;
          box('flat', 0.14, 6.5, 0.14, { p: [lx, ey, lz], c: '#6d7275' }); box('flat', 0.08, 0.08, 1.2, { p: [lx - nx * 0.55, ey + 6.4, lz - nz * 0.55], ry: Math.atan2(nx, nz), c: '#6d7275' }); box('flat', 0.32, 0.12, 0.6, { p: [lx - nx * 1.1, ey + 6.25, lz - nz * 1.1], ry: Math.atan2(nx, nz), c: '#3e4245' });
        }
        if (k % 13 === 6) {   // a palm in a round planter, on the walk side of the cycle lane
          const px = x + nx * (PROM_IN + 5.3), pz = z + nz * (PROM_IN + 5.3), py = Math.max(groundY(x, z), groundY(px, pz)) + 0.18;
          cyl('flat', 0.75, 0.75, 0.5, 10, { p: [px, py, pz], c: '#d9d4c8' }); palm(px, py + 0.4, pz, 4.5 + (k % 3));
        }
        k++;
      }
    }
  }
  return end('Baia del Corallo shore ' + ti + '_' + tj);
}
// one model per streaming tile the coast passes through (the coast runs over several tiles; each part is built with its own tile)
const TILES = new Map();
for (const [x, z] of PTS.filter(Boolean)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
for (const [x, z] of pairs(ROAD)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
for (const f of SCRUB) for (const [x, z] of pairs(f)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
export const CORALLO_SHORE = [...TILES.values()].map(([ti, tj]) => ({ name: 'Baia del Corallo shore ' + ti + '_' + tj, x: ti * T + T / 2, z: tj * T + T / 2, radius: 360, skipIds: [], build: () => buildShore(ti, tj) }));
