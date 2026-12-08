// City landmarks, Sferracavallo: the shore round the Baia del Corallo and Punta di Barcarello, and the scrub on the headland. Built in code, beside the hotel (src/lmc-bellevue.js).
// What the photos show and the streamed ground lacked (guest and travel photos of the cove, Commons/blog shots of Barcarello, the old aerial postcard): the sea meets a band of pale grey
// limestone, not grass: low shelves and slabs a metre or two above the water, broken blocks and boulders at the edge, dark wet rock at the waterline and rocks showing under the clear water;
// above it the headland is low Mediterranean scrub (lentisk and dwarf palm clumps) with agaves and the odd prickly pear. Lines from OSM: coastline w1042857352 and w1042857354, scrub w1320935817,
// w1320935820, w1487567799. Rocks follow the coastline, so where the streamed shore is a few metres off the OSM line the band still covers it. Not verified: the exact spots of single boulders.
import { PI, defMat, begin, end, crag, sphere, cone, box, frame, groundY, initShared, RNG, noiseDots } from './lmc-kit.js';

const COAST = [[-7961,-9331,-7966,-9334,-7966,-9340,-7971,-9344,-7975,-9343,-7980,-9353,-7984,-9360,-7986,-9367,-7986,-9376,-7989,-9379,-7992,-9375,-7998,-9373,-8004,-9375,-8011,-9380,-8022,-9386,-8027,-9390,-8030,-9394,-8034,-9413,-8035,-9432,-8032,-9450,-8023,-9468,-8016,-9487,-8016,-9495,-8015,-9510,-8000,-9521,-7992,-9525,-7995,-9533,-7995,-9539,-7995,-9548,-7993,-9552,-7988,-9553,-7990,-9557,-7991,-9561,-7992,-9567,-7992,-9576,-8000,-9591,-8001,-9602,-8002,-9612,-8000,-9625,-8005,-9629,-8020,-9651,-8021,-9657,-8025,-9662,-8032,-9669,-8049,-9680,-8067,-9694,-8076,-9708,-8089,-9710,-8098,-9716,-8107,-9722,-8123,-9722,-8134,-9728,-8150,-9727,-8171,-9717,-8192,-9709,-8204,-9705,-8213,-9701,-8225,-9686,-8229,-9679,-8242,-9673,-8253,-9669,-8257,-9671,-8262,-9674,-8268,-9684,-8276,-9683], [-8276,-9683,-8277,-9673,-8272,-9670,-8273,-9661,-8277,-9654,-8280,-9651,-8281,-9647,-8286,-9642,-8281,-9635,-8282,-9624,-8276,-9612,-8273,-9604,-8268,-9598,-8264,-9583,-8267,-9573,-8269,-9567,-8273,-9566,-8272,-9559,-8276,-9548,-8276,-9544,-8273,-9540,-8270,-9535,-8279,-9533,-8282,-9518,-8285,-9508,-8287,-9501,-8291,-9503,-8293,-9507,-8298,-9506,-8297,-9492,-8298,-9484,-8301,-9480,-8293,-9472,-8286,-9463,-8288,-9454,-8294,-9454,-8300,-9458,-8304,-9456,-8312,-9441,-8311,-9429,-8313,-9417,-8325,-9406,-8323,-9401,-8326,-9398,-8330,-9399,-8331,-9393,-8330,-9389,-8334,-9380,-8342,-9375,-8350,-9371,-8348,-9361,-8349,-9351,-8357,-9340,-8359,-9335,-8365,-9336,-8369,-9336,-8375,-9335,-8377,-9331,-8387,-9320,-8389,-9312,-8393,-9307,-8397,-9307,-8401,-9311,-8406,-9313,-8415,-9307,-8418,-9310,-8422,-9314,-8427,-9315,-8429,-9309,-8439,-9307,-8451,-9310,-8458,-9312,-8467,-9314,-8476,-9313,-8483,-9309,-8483,-9303,-8490,-9303,-8501,-9300,-8499,-9305,-8499,-9309,-8504,-9305,-8508,-9304,-8555,-9301,-8565,-9302,-8581,-9301,-8595,-9304,-8601,-9300,-8607,-9303,-8613,-9302,-8620,-9300,-8621,-9304,-8629,-9305,-8653,-9308,-8667,-9306,-8679,-9306,-8685,-9309,-8721,-9307,-8737,-9307,-8752,-9313,-8784,-9313,-8803,-9314,-8806,-9309,-8819,-9312,-8826,-9310,-8834,-9311,-8841,-9317,-8843,-9323,-8845,-9328,-8848,-9331,-8852,-9331,-8856,-9328,-8866,-9332,-8869,-9340,-8872,-9344,-8878,-9348,-8882,-9349,-8889,-9356,-8889,-9361,-8889,-9366,-8894,-9367,-8898,-9366,-8902,-9365,-8904,-9359,-8906,-9364,-8903,-9369,-8904,-9376,-8910,-9376,-8914,-9381,-8915,-9387,-8919,-9394,-8920,-9398,-8925,-9402,-8925,-9412,-8929,-9413,-8930,-9405,-8934,-9405,-8934,-9421,-8941,-9422,-8947,-9416,-8948,-9421]];
const SCRUB = [[-9048,-9352,-9033,-9362,-9007,-9372,-8981,-9374,-8967,-9371,-8945,-9372,-8934,-9363,-8922,-9344,-8894,-9328,-8886,-9314,-8867,-9312,-8850,-9305,-8839,-9298,-8824,-9288,-8807,-9282,-8786,-9278,-8770,-9273,-8754,-9278,-8735,-9283,-8716,-9287,-8691,-9283,-8674,-9280,-8654,-9276,-8628,-9271,-8613,-9268,-8599,-9267,-8578,-9270,-8556,-9270,-8519,-9264,-8498,-9267,-8478,-9273,-8465,-9282,-8403,-9288,-8374,-9299,-8343,-9324,-8323,-9348,-8310,-9378,-8295,-9403,-8282,-9425,-8259,-9428,-8253,-9455,-8243,-9478,-8251,-9496,-8233,-9524,-8229,-9551,-8210,-9577,-8186,-9562,-8168,-9533,-8156,-9503,-8182,-9508,-8203,-9496,-8209,-9472,-8200,-9455,-8202,-9448,-8247,-9409,-8275,-9381,-8292,-9350,-8311,-9320,-8336,-9295,-8372,-9271,-8415,-9256,-8459,-9248,-8521,-9244,-8636,-9254,-8760,-9261,-8800,-9265,-8828,-9274,-8877,-9291,-8914,-9309,-8954,-9334,-8997,-9358,-9014,-9362], [-8122,-9502,-8136,-9526,-8147,-9544,-8135,-9552,-8151,-9578,-8177,-9562,-8188,-9581,-8174,-9592,-8149,-9602,-8163,-9613,-8163,-9626,-8177,-9648,-8147,-9669,-8110,-9678,-8088,-9668,-8074,-9665,-8062,-9655,-8050,-9652,-8036,-9638,-8024,-9630,-8012,-9618,-8025,-9601,-8040,-9587,-8041,-9577,-8104,-9517], [-8146,-9305,-8146,-9286,-8134,-9270,-8107,-9255,-8100,-9261,-8111,-9283,-8144,-9312,-8160,-9341,-8165,-9364,-8164,-9384,-8161,-9393,-8177,-9380,-8191,-9392,-8207,-9352,-8208,-9329,-8218,-9305,-8202,-9312,-8177,-9320,-8157,-9308]];
const T = 500;   // the streaming tile size (src/world.js): one model per tile, built with that tile
const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const inPoly = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

function defMats() {
  initShared();
  defMat('bcLime', 256, 256, [5, 5], (g, w, h) => {   // weathered limestone: pale grey with darker pits and cracks, sea-worn
    g.fillStyle = '#dcdcd6'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, 2200, 3.5, 1401, ['rgba(70,66,58,0.28)', 'rgba(245,242,232,0.3)', 'rgba(130,124,110,0.25)', 'rgba(40,38,34,0.2)']);
    const r = RNG(1402); g.strokeStyle = 'rgba(50,46,40,0.35)'; g.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  });
}
// points every `step` metres along every coastline, with the unit normal of the line there
function walk(step) {
  const out = [];
  for (const f of COAST) {
    const p = pairs(f);
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.1) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      for (let s = 0; s < L; s += step) out.push([ax + tx * s, az + tz * s, -tz, tx]);
    }
  }
  return out;
}
const PTS = walk(2.6).filter(([x, z]) => !(x > -8006 && z < -9535 && z > -9600));   // not across the sailing club's slipway (w1550985949)
const LIME = ['#ffffff', '#f2f2ef', '#e6e6e2', '#f7f5ef', '#d9d9d4'], WET = ['#77756f', '#66655f', '#85837b'];
function buildShore(ti, tj) {
  defMats();
  const rn = RNG(1410 + ti * 31 + tj * 7);
  begin(0);
  let n = 0;
  for (const [x, z, nx, nz] of PTS) {
    if (Math.floor(x / T) !== ti || Math.floor(z / T) !== tj) continue;
    // the land side is the higher ground of the two normal directions
    const s = groundY(x + nx * 6, z + nz * 6) >= groundY(x - nx * 6, z - nz * 6) ? 1 : -1, lx = nx * s, lz = nz * s;
    // 1. the edge: a broken block or boulder straddling the line, its top 0.3 to 1.8 m above the water, wet and dark at the foot
    { const o = (rn() - 0.4) * 5, bx = x + lx * o, bz = z + lz * o, top = Math.max(0, groundY(bx, bz)) + 0.3 + rn() * rn() * 2.6, r = 1.0 + rn() * 2.4;
      crag('bcLime', frame(bx, top, bz, rn() - 0.5, rn() - 0.5), r, r * (0.6 + rn() * 0.5), top + 2.5, { cap: true, seg: 7, rows: 2, spread: 1.35, jit: 0.3, rough: 0.12, rx: (rn() - 0.5) * 0.5, rz: (rn() - 0.5) * 0.5, seed: n++, c: LIME[Math.floor(rn() * LIME.length)] });
      crag('bcLime', frame(bx, 0.15, bz, 1, 0), r * 1.25, r * 1.1, 2.2, { cap: true, seg: 7, rows: 1, spread: 1.15, jit: 0.25, seed: n++, c: WET[Math.floor(rn() * WET.length)] }); }
    // 2. rocks under and just out of the water, seaward
    if (rn() < 0.55) { const o = 3 + rn() * 9, bx = x - lx * o, bz = z - lz * o, r = 0.8 + rn() * 2.2, top = -0.7 + rn() * 0.9;
      crag('bcLime', frame(bx, top, bz, rn() - 0.5, rn() - 0.5), r, r * 0.8, top + 4, { cap: true, seg: 7, rows: 2, spread: 1.6, jit: 0.4, rough: 0.15, rx: (rn() - 0.5) * 0.6, seed: n++, c: top > 0 ? WET[n % 3] : '#5f9a92' }); }
    // 3. the shelves: flat slabs of limestone up the shore, a little proud of the ground, out to where the scrub starts
    const reach = 4 + rn() * 9;
    for (let d = 2.5; d < reach; d += 2.6 + rn() * 2) {
      const sx = x + lx * d + (rn() - 0.5) * 2, sz = z + lz * d + (rn() - 0.5) * 2, gy = groundY(sx, sz); if (gy < 0.1 || gy > 14) continue;
      const r = 1.6 + rn() * 2.4;
      const sy = gy + 0.15 + rn() * 0.5, ry = (rn() - 0.5) * 0.35;
      crag('bcLime', frame(sx, sy, sz, rn() - 0.5, rn() - 0.5), r, r * (0.5 + rn() * 0.5), 1.4, { cap: true, seg: 8, rows: 2, spread: 1.3, jit: 0.4, rough: 0.18, rx: ry, rz: (rn() - 0.5) * 0.35, seed: n++, c: LIME[Math.floor(rn() * LIME.length)] });
      if (rn() < 0.55) { const r2 = r * (0.3 + rn() * 0.35); crag('bcLime', frame(sx + (rn() - 0.5) * r, sy + 0.25 + rn() * 0.5, sz + (rn() - 0.5) * r, rn() - 0.5, rn() - 0.5), r2, r2 * 0.8, 0.9, { cap: true, seg: 6, rows: 2, spread: 1.5, jit: 0.45, rough: 0.2, rx: (rn() - 0.5) * 0.6, seed: n++, c: LIME[Math.floor(rn() * LIME.length)] }); }   // a broken block lying on the shelf: the shelves are pitted and stepped, never flat
    }
  }
  // 4. the scrub on the headland: dark green clumps, agaves, a few prickly pears
  for (const f of SCRUB) {
    const p = pairs(f); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cnt = Math.round((x1 - x0) * (z1 - z0) / 55);
    for (let k = 0; k < cnt; k++) {
      const x = x0 + rn() * (x1 - x0), z = z0 + rn() * (z1 - z0);
      if (Math.floor(x / T) !== ti || Math.floor(z / T) !== tj || !inPoly(p, x, z)) continue;
      const gy = groundY(x, z); if (gy < 0.8) continue;
      const q = rn();
      if (q < 0.82) { const r = 0.5 + rn() * 0.9; sphere('flat', r, { p: [x, gy + r * 0.35, z], ky: 0.6, seg: 6, c: ['#4d5e34', '#5b6b3a', '#435230', '#6b7445'][k % 4] }); if (rn() < 0.5) sphere('flat', r * 0.7, { p: [x + r * 0.7, gy + r * 0.25, z + r * 0.3], ky: 0.6, seg: 5, c: '#55663a' }); }
      else if (q < 0.94) { for (let l = 0; l < 7; l++) { const a = l * 2 * PI / 7 + rn() * 0.4; cone('flat', 0.09, 1.0 + rn() * 0.4, 3, { p: [x, gy, z], rx: 0.75 * Math.cos(a), rz: 0.75 * Math.sin(a), c: '#7c9a8a' }); } }   // an agave: grey-green leaves fanned out
      else { for (let l = 0; l < 5; l++) box('flat', 0.45, 0.6, 0.08, { p: [x + (rn() - 0.5) * 0.8, gy + 0.2 + l * 0.35, z + (rn() - 0.5) * 0.8], ry: rn() * PI, rz: (rn() - 0.5) * 0.8, c: '#6f8f4a' }); }   // a prickly pear: stacked pads
    }
  }
  return end('Baia del Corallo shore ' + ti + '_' + tj);
}
// one model per streaming tile the coast passes through (the coast runs over several tiles; each part is built with its own tile)
const TILES = new Map();
for (const [x, z] of PTS) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
for (const f of SCRUB) for (const [x, z] of pairs(f)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
export const CORALLO_SHORE = [...TILES.values()].map(([ti, tj]) => ({ name: 'Baia del Corallo shore ' + ti + '_' + tj, x: ti * T + T / 2, z: tj * T + T / 2, radius: 360, skipIds: [], build: () => buildShore(ti, tj) }));
