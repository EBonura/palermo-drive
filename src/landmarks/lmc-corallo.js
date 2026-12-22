// City landmarks, Sferracavallo: the shore round the Baia del Corallo and Punta di Barcarello, and the scrub on the headland. Built in code, beside the hotel (src/landmarks/lmc-bellevue.js).
// What the photos show and the streamed ground lacked (guest and travel photos of the cove, Commons/blog shots of Barcarello, the old aerial postcard): the sea meets a band of pale grey
// limestone, not grass: low shelves and slabs a metre or two above the water, broken blocks and boulders at the edge, dark wet rock at the waterline and rocks showing under the clear water;
// above it the headland is low Mediterranean scrub (lentisk and dwarf palm clumps) with agaves and the odd prickly pear. Lines from OSM: coastline w1042857352 and w1042857354, scrub w1320935817,
// w1320935820, w1487567799. Rocks follow the coastline, so where the streamed shore is a few metres off the OSM line the band still covers it. Not verified: the exact spots of single boulders.
import * as THREE from 'three';
import { streamed } from './parts.js';
import { sliceOver } from '../core/slice.js';
import { PI, defMat, begin, endSteps, pauseModel, collectPart, sphere, cone, cyl, box, palm, ensureTrunk, frame, gridMesh, groundY, initShared, RNG, noiseSteps } from './lmc-kit.js';

const T = 500;   // the streaming tile size (src/city/world.js): one model per tile, built with that tile
const pairs = (f) => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
const inPoly = (pts, x, z) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, zi] = pts[i], [xj, zj] = pts[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

// ---- where the coast is: its segments in 40 m buckets (the slipway of the sailing club, w1550985949, left out). Both lines run the same way, the land on the same hand all along
const TM = 4.5, SEA = -0.2, S = T / 320, BK = 40, bk = (x, z) => Math.floor(x / BK) * 8192 + Math.floor(z / BK);
export function defMats() {
  initShared(); ensureTrunk();
  defMat('bcLime', 256, 256, [5, 5], function* (g, w, h) {   // weathered limestone: pale grey with darker pits and cracks, sea-worn (the promenade's face down to the rocks)
    g.fillStyle = '#dcdcd6'; g.fillRect(0, 0, w, h);
    yield* noiseSteps(g, w, h, 2200, 3.5, 1401, ['rgba(70,66,58,0.28)', 'rgba(245,242,232,0.3)', 'rgba(130,124,110,0.25)', 'rgba(40,38,34,0.2)']);
    const r = RNG(1402); g.strokeStyle = 'rgba(50,46,40,0.35)'; g.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) { g.beginPath(); let x = r() * w, y = r() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 50; y += (r() - 0.5) * 50; g.lineTo(x, y); } g.stroke(); }
  }, { side: THREE.DoubleSide });
  // Barcarello, Mapillary 1044816787086970. Both aggregate colours, stone
  // dividers and slanted joints share one small tile, repeated every 6 m.
  defMat('bcWalk', 256, 256, [1, 1], function* (g, w, h) {
    g.fillStyle = '#716368'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#555458'; g.fillRect(115, 0, w-115, h);
    g.fillStyle = '#663f2b'; g.fillRect(246, 0, 10, h);
    g.fillStyle = '#ddd7cc';
    g.fillRect(0, 0, 10, h); g.fillRect(108, 0, 10, h);
    g.beginPath(); g.moveTo(0, 78); g.lineTo(246, 174);
    g.lineWidth = 3; g.strokeStyle = '#cec9bc'; g.stroke();
    yield* noiseSteps(g, w, h, 1250, 5, 417, ['#e3dfd014','#15162822']);
    yield* noiseSteps(g, w, h, 8200, 1.6, 416, ['#fff8ef43','#fff8ef32','#10101a62']);
  });
  defMat('bcConcrete', 64, 64, [5, 5], (g, w, h) => {   // the parapet of Via Barcarello: smooth cast concrete, a little stained, a joint at each end
    g.fillStyle = '#cbc0b4'; g.fillRect(0, 0, w, h); const r = RNG(1433);
    for (let i = 0; i < 240; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '90,80,70' : '240,232,222'},${0.03 + r() * 0.07})`; g.fillRect(r() * w, r() * h, 2 + r() * 9, 1 + r() * 3); }
    g.fillStyle = 'rgba(70,62,54,0.5)'; g.fillRect(0, 0, 1, h);
  }, { side: THREE.DoubleSide });
  defMat('bcCorten', 128, 64, [1, 1], (g, w, h) => {   // the corten railing: a thick top rail, five horizontal slats, a square post at the left edge (3 m to a tile)
    g.clearRect(0, 0, w, h); g.fillStyle = '#5d3b2b'; g.fillRect(0, 0, w, 7); g.fillStyle = '#6c4430'; for (let y = 14; y < h - 6; y += 10) g.fillRect(0, y, w, 6);
    g.fillStyle = '#4a2e22'; g.fillRect(0, 0, 7, h); g.fillRect(0, h - 4, w, 4);
  }, { alphaTest: 0.5, side: THREE.DoubleSide, noShadow: true });
  defMat('bcScoglio', 256, 256, [TM, TM], function* (g, w, h) {   // the scogliera: karst calcarenite, honeycombed. Painted light, the vertex colours give the ochre-grey and the wet dark; it tiles (every blob is drawn wrapped)
    const r = RNG(1431), wrap = (x, y, rad, f) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) if (x + ox > -rad && x + ox < w + rad && y + oy > -rad && y + oy < h + rad) f(x + ox, y + oy); };
    g.fillStyle = '#f1ece1'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, rad = 14 + r() * 34, k = r(), c = k < 0.35 ? '186,150,100' : k < 0.6 ? '128,124,116' : k < 0.85 ? '255,252,244' : '110,92,66', a = 0.1 + r() * 0.16;   // big soft stains: ochre, grey lichen, bleached, brown
      wrap(x, y, rad, (px, py) => { const gr = g.createRadialGradient(px, py, 1, px, py, rad); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(px - rad, py - rad, 2 * rad, 2 * rad); }); }
    for (let i = 0; i < 1100; i++) {
      if (!(i & 63) && sliceOver()) yield;
      const x = r() * w, y = r() * h, rad = 1.5 + r() * 4.5, n = 5 + Math.floor(r() * 3), a0 = r() * 7, k = r(); g.fillStyle = k < 0.5 ? `rgba(84,70,52,${0.05 + r() * 0.1})` : k < 0.8 ? `rgba(255,252,244,${0.08 + r() * 0.12})` : `rgba(150,120,80,${0.06 + r() * 0.1})`;   // rough mottling: small ragged patches, darker, bleached, rusty
      wrap(x, y, rad * 1.5, (px, py) => { const r3 = RNG(1600 + i); g.beginPath(); for (let m = 0; m < n; m++) { const a = a0 + m * 2 * PI / n; g.lineTo(px + Math.cos(a) * rad * (0.5 + r3()), py + Math.sin(a) * rad * (0.5 + r3())); } g.fill(); }); }
    const pit = (x, y, rad, al) => { const e = 0.5 + r() * 0.5, a = r() * PI; wrap(x, y, rad + 2, (px, py) => { g.fillStyle = `rgba(255,252,240,${al * 0.8})`; g.beginPath(); g.ellipse(px + rad * 0.35, py + rad * 0.4, rad, rad * e, a, 0, 2 * PI); g.fill(); g.fillStyle = `rgba(58,48,36,${al})`; g.beginPath(); g.ellipse(px, py, rad, rad * e, a, 0, 2 * PI); g.fill(); }); };   // a pit (alveolo): a dark hollow, a lit lip on its lower side
    for (let i = 0; i < 70; i++) {
      if (!(i & 3) && sliceOver()) yield;
      const cx = r() * w, cy = r() * h, sp = 6 + r() * 16, n = 10 + Math.floor(r() * 34), al = 0.24 + r() * 0.26;   // honeycomb: the pits come in swarms
      for (let k = 0; k < n; k++) { const a = r() * 2 * PI, d = Math.sqrt(-2 * Math.log(1 - r() * 0.98)) * sp * 0.6; pit(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.6 + r() * r() * 2.4, al + r() * 0.15); } }
    for (let i = 0; i < 420; i++) {
      if (!(i & 63) && sliceOver()) yield;
      pit(r() * w, r() * h, 0.5 + r() * 1.3, 0.2 + r() * 0.3);
    }
    for (let i = 0; i < 9; i++) { const cx = r() * w, cy = r() * h, rad = 5 + r() * 7, n = 7 + Math.floor(r() * 4), a0 = r() * 7, rr = []; for (let k = 0; k < n; k++) rr.push(rad * (0.55 + r() * 0.6));   // a few solution pans (vaschette): shallow and damp
      wrap(cx, cy, rad * 1.3, (px, py) => { g.beginPath(); for (let k = 0; k < n; k++) { const a = a0 + k * 2 * PI / n; g.lineTo(px + Math.cos(a) * rr[k], py + Math.sin(a) * rr[k]); } g.closePath(); g.fillStyle = 'rgba(70,60,46,0.16)'; g.fill(); }); }
    g.lineCap = 'round';
    for (let i = 0; i < 24; i++) { const x = r() * w, y = r() * h, a = r() * 2 * PI, n = 3 + Math.floor(r() * 7); g.lineWidth = 0.6 + r() * 1.1; g.strokeStyle = `rgba(48,40,30,${0.16 + r() * 0.24})`;   // cracks, wandering
      for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) { const r2 = RNG(1500 + i); let qx = x, qy = y, qa = a; g.beginPath(); g.moveTo(qx + ox, qy + oy); for (let k = 0; k < n; k++) { qa += (r2() - 0.5) * 1.5; const l = 5 + r2() * 13; qx += Math.cos(qa) * l; qy += Math.sin(qa) * l; g.lineTo(qx + ox, qy + oy); } g.stroke(); } }
    yield* noiseSteps(g, w, h, 3200, 1.5, 1433, ['rgba(66,54,40,0.2)', 'rgba(255,252,242,0.3)', 'rgba(150,126,90,0.18)']);   // grain
  });
}
// ---- noise for the rock: a lattice hash, value noise and three octaves of it. All of it is a function of the place alone, so the shelf joins across tile edges
const h2 = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, z) => { const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
const fbm = (x, z) => vn(x, z) * 0.55 + vn(x * 2.1 + 11.3, z * 2.1 - 4.7) * 0.3 + vn(x * 4.3 - 7.1, z * 4.3 + 2.9) * 0.15;
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// rock colours (linear): dry ochre-grey in four casts, damp brown, wet dark at the battigia with a green algae cast, by the height over the sea and the face's slope
const CK = ['#cdc7bb', '#e2ddd3', '#b5ab9a', '#c9c8c4', '#877b69', '#565043', '#4a4c3a'].map(c => new THREE.Color(c)), _k = new THREE.Color();
// A face has a single normal and a UV projection chosen by its slope.
// At Barcarello nearly every corner was unique, but the general-purpose
// weld still allocated a hash table and copied all four attributes twice.
// Keep float positions/UVs and use normalized bytes for light and tint.
// The explicit index lets the renderer partition this mesh into cells.
export function* packShore(P, N, uv, lift = 0) {
  const count = P.length / 3;
  const tint = new Uint8ClampedArray(P.length), normal = new Int8Array(P.length);
  const index = count < 65536 ? new Uint16Array(count) : new Uint32Array(count);
  for (let i = 0; i < P.length; i += 3) {
    if (i && i % 3072 === 0 && sliceOver()) yield;
    index[i / 3] = i / 3;
    normal[i] = Math.round(N[i] * 127);
    normal[i + 1] = Math.round(N[i + 1] * 127);
    normal[i + 2] = Math.round(N[i + 2] * 127);
    const x = P[i], y = P[i + 1] - SEA + lift, z = P[i + 2], ny = N[i + 1], n = fbm(x / 13, z / 13), n2 = vn(x / 4.1 + 9, z / 4.1);
    _k.copy(CK[0]).lerp(CK[1], sst(0.5, 0.72, n)).lerp(CK[2], sst(0.5, 0.26, n)).lerp(CK[3], sst(0.58, 0.82, n2) * 0.7);
    _k.lerp(CK[4], sst(2.8 + n2 * 1.3, 1.1, y) * 0.8).lerp(CK[5], sst(1.6 + n2 * 0.7, 0.75, y)).lerp(CK[6], sst(0.6, 0.15, y) * 0.5);
    const k = (0.66 + 0.34 * Math.max(0, ny) * ny) * (0.88 + 0.24 * h2(Math.round(x * 3), Math.round(z * 3)));   // steep faces and clefts darker, and a little mottling
    tint[i] = _k.r * k * 255; tint[i + 1] = _k.g * k * 255; tint[i + 2] = _k.b * k * 255;
  }
  // Trim the growth margins so the streamed tile retains only used bytes.
  if (sliceOver()) yield;
  const g = new THREE.BufferGeometry(), position = P.slice();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  if (sliceOver()) yield;
  g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(), 2));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(tint.buffer), 3, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return { count, position, packedGeometry: g };
}

// ---- the sections. Each is one stretch of shore: its coastlines (OSM, flat x,z lists, the land on the same hand all along), the road the promenade follows, the scrub polygons, and a few hooks (skip: where no rock goes, headland: extra width of bare rock by z)
const COAST = [[-7961,-9331,-7966,-9334,-7966,-9340,-7971,-9344,-7975,-9343,-7980,-9353,-7984,-9360,-7986,-9367,-7986,-9376,-7989,-9379,-7992,-9375,-7998,-9373,-8004,-9375,-8011,-9380,-8022,-9386,-8027,-9390,-8030,-9394,-8034,-9413,-8035,-9432,-8032,-9450,-8023,-9468,-8016,-9487,-8016,-9495,-8015,-9510,-8000,-9521,-7992,-9525,-7995,-9533,-7995,-9539,-7995,-9548,-7993,-9552,-7988,-9553,-7990,-9557,-7991,-9561,-7992,-9567,-7992,-9576,-8000,-9591,-8001,-9602,-8002,-9612,-8000,-9625,-8005,-9629,-8020,-9651,-8021,-9657,-8025,-9662,-8032,-9669,-8049,-9680,-8067,-9694,-8076,-9708,-8089,-9710,-8098,-9716,-8107,-9722,-8123,-9722,-8134,-9728,-8150,-9727,-8171,-9717,-8192,-9709,-8204,-9705,-8213,-9701,-8225,-9686,-8229,-9679,-8242,-9673,-8253,-9669,-8257,-9671,-8262,-9674,-8268,-9684,-8276,-9683], [-8276,-9683,-8277,-9673,-8272,-9670,-8273,-9661,-8277,-9654,-8280,-9651,-8281,-9647,-8286,-9642,-8281,-9635,-8282,-9624,-8276,-9612,-8273,-9604,-8268,-9598,-8264,-9583,-8267,-9573,-8269,-9567,-8273,-9566,-8272,-9559,-8276,-9548,-8276,-9544,-8273,-9540,-8270,-9535,-8279,-9533,-8282,-9518,-8285,-9508,-8287,-9501,-8291,-9503,-8293,-9507,-8298,-9506,-8297,-9492,-8298,-9484,-8301,-9480,-8293,-9472,-8286,-9463,-8288,-9454,-8294,-9454,-8300,-9458,-8304,-9456,-8312,-9441,-8311,-9429,-8313,-9417,-8325,-9406,-8323,-9401,-8326,-9398,-8330,-9399,-8331,-9393,-8330,-9389,-8334,-9380,-8342,-9375,-8350,-9371,-8348,-9361,-8349,-9351,-8357,-9340,-8359,-9335,-8365,-9336,-8369,-9336,-8375,-9335,-8377,-9331,-8387,-9320,-8389,-9312,-8393,-9307,-8397,-9307,-8401,-9311,-8406,-9313,-8415,-9307,-8418,-9310,-8422,-9314,-8427,-9315,-8429,-9309,-8439,-9307,-8451,-9310,-8458,-9312,-8467,-9314,-8476,-9313,-8483,-9309,-8483,-9303,-8490,-9303,-8501,-9300,-8499,-9305,-8499,-9309,-8504,-9305,-8508,-9304,-8555,-9301,-8565,-9302,-8581,-9301,-8595,-9304,-8601,-9300,-8607,-9303,-8613,-9302,-8620,-9300,-8621,-9304,-8629,-9305,-8653,-9308,-8667,-9306,-8679,-9306,-8685,-9309,-8721,-9307,-8737,-9307,-8752,-9313,-8784,-9313,-8803,-9314,-8806,-9309,-8819,-9312,-8826,-9310,-8834,-9311,-8841,-9317,-8843,-9323,-8845,-9328,-8848,-9331,-8852,-9331,-8856,-9328,-8866,-9332,-8869,-9340,-8872,-9344,-8878,-9348,-8882,-9349,-8889,-9356,-8889,-9361,-8889,-9366,-8894,-9367,-8898,-9366,-8902,-9365,-8904,-9359,-8906,-9364,-8903,-9369,-8904,-9376,-8910,-9376,-8914,-9381,-8915,-9387,-8919,-9394,-8920,-9398,-8925,-9402,-8925,-9412,-8929,-9413,-8930,-9405,-8934,-9405,-8934,-9421,-8941,-9422,-8947,-9416,-8948,-9421]];
// Via Plauto along Barcarello (OSM w86493957, the part by the sea): the new seafront promenade (2023) runs on its sea side
const ROAD = [-8256,-9392,-8266,-9381,-8274,-9371,-8283,-9357,-8293,-9341,-8300,-9330,-8306,-9320,-8314,-9311,-8325,-9299,-8334,-9291,-8345,-9282,-8358,-9274,-8370,-9268,-8384,-9261,-8400,-9256,-8413,-9252,-8433,-9248,-8456,-9244,-8485,-9241,-8523,-9240,-8552,-9242,-8591,-9244,-8626,-9246,-8685,-9250,-8768,-9256,-8801,-9260,-8834,-9268,-8860,-9278,-8887,-9288,-8904,-9296,-8914,-9301,-8933,-9312];
const SCRUB = [[-9048,-9352,-9033,-9362,-9007,-9372,-8981,-9374,-8967,-9371,-8945,-9372,-8934,-9363,-8922,-9344,-8894,-9328,-8886,-9314,-8867,-9312,-8850,-9305,-8839,-9298,-8824,-9288,-8807,-9282,-8786,-9278,-8770,-9273,-8754,-9278,-8735,-9283,-8716,-9287,-8691,-9283,-8674,-9280,-8654,-9276,-8628,-9271,-8613,-9268,-8599,-9267,-8578,-9270,-8556,-9270,-8519,-9264,-8498,-9267,-8478,-9273,-8465,-9282,-8403,-9288,-8374,-9299,-8343,-9324,-8323,-9348,-8310,-9378,-8295,-9403,-8282,-9425,-8259,-9428,-8253,-9455,-8243,-9478,-8251,-9496,-8233,-9524,-8229,-9551,-8210,-9577,-8186,-9562,-8168,-9533,-8156,-9503,-8182,-9508,-8203,-9496,-8209,-9472,-8200,-9455,-8202,-9448,-8247,-9409,-8275,-9381,-8292,-9350,-8311,-9320,-8336,-9295,-8372,-9271,-8415,-9256,-8459,-9248,-8521,-9244,-8636,-9254,-8760,-9261,-8800,-9265,-8828,-9274,-8877,-9291,-8914,-9309,-8954,-9334,-8997,-9358,-9014,-9362], [-8122,-9502,-8136,-9526,-8147,-9544,-8135,-9552,-8151,-9578,-8177,-9562,-8188,-9581,-8174,-9592,-8149,-9602,-8163,-9613,-8163,-9626,-8177,-9648,-8147,-9669,-8110,-9678,-8088,-9668,-8074,-9665,-8062,-9655,-8050,-9652,-8036,-9638,-8024,-9630,-8012,-9618,-8025,-9601,-8040,-9587,-8041,-9577,-8104,-9517], [-8146,-9305,-8146,-9286,-8134,-9270,-8107,-9255,-8100,-9261,-8111,-9283,-8144,-9312,-8160,-9341,-8165,-9364,-8164,-9384,-8161,-9393,-8177,-9380,-8191,-9392,-8207,-9352,-8208,-9329,-8218,-9305,-8202,-9312,-8177,-9320,-8157,-9308]];
export function makeShore(cfg) {
  const { COAST, ROAD, SCRUB, PROM_IN, PROM_W } = cfg;
  const CELLS = cfg.cells || 320, S = T / CELLS;   // the rock lattice: CELLS steps a tile (320: 1.56 m; a coarser one, e.g. 160, costs a quarter)
  const RP = pairs(ROAD);
  function roadDist(x, z) { let best = 1e9; for (let i = 0; i < RP.length - 1; i++) { const [ax, az] = RP[i], [bx, bz] = RP[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; }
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
  const PTS = walk(2.2).map(q => q && cfg.skip(q[0], q[1]) ? null : q);   // not across the sailing club's slipway (w1550985949)
  const CB = new Map();   // bucket -> every segment that passes through it or a bucket next to it, flat: ax, az, dx, dz, L2 each
  { const raw = new Map(), put = (k, s) => { let a = raw.get(k); if (!a) raw.set(k, a = new Set()); a.add(s); };
    for (const f of COAST) { const p = pairs(f);
      for (let i = 0; i < p.length - 1; i++) { const [ax, az] = p[i], [bx, bz] = p[i + 1], L = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2; if (L < 0.1 || cfg.skip(mx, mz)) continue;
        const s = [ax, az, bx - ax, bz - az, L * L]; for (let t = 0; t <= L; t += 6) put(bk(ax + (bx - ax) * t / L, az + (bz - az) * t / L), s); put(bk(bx, bz), s); } }
    const all = new Map(); for (const [k, set] of raw) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = k + a * 8192 + b; let u = all.get(q); if (!u) all.set(q, u = new Set()); for (const s of set) u.add(s); }
    for (const [k, set] of all) CB.set(k, new Float64Array([...set].flat())); }
  function coastD(x, z) {   // metres to the coastline, + on the land side, up to 40 (99: none that near). Where two segments tie at a corner, the one the point stands squarer to says the side
    const l = CB.get(bk(x, z)); if (!l) return 99; let best = 1e9, sg = 0, ob = 0;
    for (let i = 0; i < l.length; i += 5) { const dx = l[i + 2], dz = l[i + 3], L2 = l[i + 4], fx = x - l[i], fz = z - l[i + 1], t = Math.max(0, Math.min(1, (fx * dx + fz * dz) / L2)), ex = fx - dx * t, ez = fz - dz * t, d2 = ex * ex + ez * ez, cr = dz * fx - dx * fz, o = cr * cr / L2; if (d2 < best - 1e-4 || (d2 < best + 1e-4 && o > ob)) { best = d2; sg = cr; ob = o; } }
    return best > 1600 ? 99 : Math.sqrt(best) * (sg > 0 ? 1 : -1);
  }
  // the road again, with the side: [metres to it, + on its sea side and - on its land side, metres past either end of the line]
  const RS = new Float64Array(RP.slice(1).flatMap(([bx, bz], i) => { const [ax, az] = RP[i], dx = bx - ax, dz = bz - az; return [ax, az, dx, dz, Math.hypot(dx, dz)]; })), _rd = [0, 0, 0], FAR = [999, 0, 0];
  function roadAt(x, z) {
    let best = 1e9, side = 0, over = 0;
    for (let i = 0; i < RS.length; i += 5) { const dx = RS[i + 2], dz = RS[i + 3], L = RS[i + 4], fx = x - RS[i], fz = z - RS[i + 1], tu = (fx * dx + fz * dz) / (L * L), t = Math.max(0, Math.min(1, tu)), ex = fx - dx * t, ez = fz - dz * t, d2 = ex * ex + ez * ez;
      if (d2 < best) { best = d2; side = (fz * dx - fx * dz) * (cfg.sideSign ?? (dx > 0 ? -1 : 1)); over = i === 0 && tu < 0 ? -tu * L : i === RS.length - 5 && tu > 1 ? (tu - 1) * L : 0; } }
    _rd[0] = Math.sqrt(best); _rd[1] = side; _rd[2] = over; return _rd;
  }
  // the buckets the promenade's rock strip can reach: from the road out towards the sea (PB), and those and their neighbours (PB2: only there is the road asked about)
  const PB = new Set(), PB2 = new Set();
  for (let i = 0; i < RP.length - 1; i++) { const [ax, az] = RP[i], [bx, bz] = RP[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L; let nx = -tz, nz = tx; if (nx * cfg.seaDir[0] + nz * cfg.seaDir[1] < 0) { nx = -nx; nz = -nz; }
    for (let t = 0; t <= L; t += 10) for (let k = 0; k < 9; k++) { const bi = Math.floor((ax + tx * t + nx * k * 12) / BK), bj = Math.floor((az + tz * t + nz * k * 12) / BK); PB.add(bi * 8192 + bj); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) PB2.add((bi + a) * 8192 + bj + b); } }

  // One point of the scogliera's lattice (i, j: steps of S metres from the world's origin): where it is, how high the rock stands there, and whether rock belongs there at all.
  // The rock is a crust on the streamed ground, never below it: a low shelf rising from the waterline, stepped ledges (gradoni), sharp little ridges, potholes cut back down (near the sea they go under: pools and inlets).
  // The waterline itself wanders a few metres either side of the OSM line, so the sea edge is ragged; inland the crust thins out under the scrub, and by the promenade it runs up to the wall and on under the deck.
  const _v = [0, 0, 0, 0, 0, 0];   // x, y, z, in (1/0), dj (metres inland of the ragged waterline), metres to the road where the promenade is (999 elsewhere)
  function punto(i, j) {
    const x = _v[0] = (i + (h2(i, j) - 0.5) * 0.62) * S, z = _v[2] = (j + (h2(j + 91, i - 37) - 0.5) * 0.62) * S, sd = coastD(x, z), cd = Math.abs(sd), k = bk(x, z);
    if (sd < -30 || (cd > 90 && !PB.has(k))) { _v[3] = 0; _v[4] = -99; return _v; }   // far out at sea, or inland and off the promenade's strip: no rock
    const g = groundY(x, z), land = cd > 90 ? g > -1 : sd > 0, d = land ? cd : -cd, dj = _v[4] = cd > 90 ? d : d + 1.5 + (fbm(x / 8, z / 8) - 0.5) * 13 + (vn(x / 2.4, z / 2.4) - 0.5) * 4;
    const R = PB2.has(k) ? roadAt(x, z) : FAR, rd = R[0], side = R[1], over = R[2], prom = side > 0 && land ? (1 - sst(105, 140, rd)) * (1 - sst(0, 30, over)) : 0;   // 1 on the strip between the promenade and the sea
    const W = (11 + fbm(x / 21 + 5, z / 21) * 13) * (cfg.band || 1) + cfg.headland(z) + prom * 95, m = W - dj;   // how far inland the bare rock goes (wider on the tip of the headland), and the margin left
    _v[3] = (dj > -4.5 || (g > -1.4 && d > -26)) && m > 0 && rd > PROM_IN + PROM_W - 2 && !cfg.skipRock(x, z) ? 1 : 0; _v[5] = side > 0 ? rd : 999;
    if (!_v[3]) return _v;
    const P = dj < 0 ? Math.max(-1.9, SEA - 0.15 + dj * 0.6) : SEA + 0.4 + 0.75 * (1 - Math.exp(-dj / 6));   // the shelf's own profile across the waterline: a broken lip, not a ramp
    const A = sst(-1.5, 3.5, dj) * (0.45 + 0.55 * sst(PROM_IN + PROM_W, PROM_IN + PROM_W + 9, rd)) * sst(0, 4, m);   // relief: none under water, damped at the wall and at the inland edge
    const t = fbm(x / 11, z / 11) * 6, fl = Math.floor(t), led = (fl + sst(0.72, 1, t - fl)) * 0.24, rg = 1 - Math.abs(2 * vn(x / 2.3 + 3, z / 2.3) - 1), pot = sst(0.36, 0.2, vn(x / 3.7 + 31, z / 3.7 + 17)) * (0.5 + 0.7 * h2(i + 5, j - 3));
    let y = Math.max(g, P) + 0.12 + A * (led + rg * rg * 0.55 * (0.3 + vn(x / 8, z / 8)) + h2(i - 11, j + 7) * 0.3);
    { const q = 0.34 + 0.3 * vn(x / 17 - 3, z / 17), f = y / q + vn(x / 6.3, z / 6.3) * 1.6, fr = f - Math.floor(f); y += A * q * (sst(0.62, 1, fr) - fr + 0.5); }   // gradoni: the height gathered into steps, so the shelf is flat treads and sharp risers
    y = Math.max(g + 0.07, y - pot * (0.35 + A));
    if (m < 2.5 && prom < 0.5) y = Math.min(y, g - 0.4 + sst(0, 2.5, m) * 0.5);   // the inland edge tucks under the ground
    if (rd < PROM_IN + PROM_W + (cfg.paved?.(x) ? 1.5 : 0.3)) y = Math.min(y, g - 0.25);   // under the promenade's deck
    _v[1] = y; return _v;
  }
  function* buildShore(ti, tj) {
    defMats();
    const rn = RNG(1410 + ti * 31 + tj * 7);
    let rock;
    // 1. the scogliera: one irregular mesh of rock over the whole shore, built triangle by triangle (flat-shaded, textured from above or from the side by the face's slope)
    { let pos = new Float32Array(9 << 14), nor = new Float32Array(9 << 14), uv = new Float32Array(6 << 14), nt = 0; const more = (a) => { const b = new Float32Array(a.length * 2); b.set(a); return b; };
      const tri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
        const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
        if (nt * 9 === pos.length) { pos = more(pos); nor = more(nor); uv = more(uv); }
        let o = nt * 9; pos[o] = ax; pos[o + 1] = ay; pos[o + 2] = az; pos[o + 3] = bx; pos[o + 4] = by; pos[o + 5] = bz; pos[o + 6] = cx; pos[o + 7] = cy; pos[o + 8] = cz; for (let k = 0; k < 9; k += 3) { nor[o + k] = nx; nor[o + k + 1] = ny; nor[o + k + 2] = nz; }
        o = nt++ * 6; if (Math.abs(ny) > 0.55) { uv[o] = ax / TM; uv[o + 1] = az / TM; uv[o + 2] = bx / TM; uv[o + 3] = bz / TM; uv[o + 4] = cx / TM; uv[o + 5] = cz / TM; }   // seen from above: laid flat; a steep face: wrapped round it
        else { const h = Math.hypot(nx, nz), sx = nz / h, sz = -nx / h; uv[o] = (ax * sx + az * sz) / TM; uv[o + 1] = ay / TM; uv[o + 2] = (bx * sx + bz * sz) / TM; uv[o + 3] = by / TM; uv[o + 4] = (cx * sx + cz * sz) / TM; uv[o + 5] = cy / TM; }
      };
      const tro = (ox, oy, oz, ax, ay, az, bx, by, bz, cx, cy, cz) => { const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (nx * (ax - ox) + ny * (ay - oy) + nz * (az - oz) < 0) tri(ax, ay, az, cx, cy, cz, bx, by, bz); else tri(ax, ay, az, bx, by, bz, cx, cy, cz); };   // a triangle wound to face away from (ox, oy, oz)
      // a masso: a broken block, 4 to 6 unequal sides, a foot sunk in the shelf, a shoulder, a chipped tilted top. r: half width, h: height over y
      const _r = [];
      const masso = (x, y, z, r, h, sd, flat) => {
        const n = (flat ? 5 : 4) + Math.floor(h2(sd, 1) * 2.6), a0 = h2(sd, 2) * 2 * PI, el = 0.7 + h2(sd, 3) * 0.6, tx = (h2(sd, 4) - 0.5) * 0.7, tz = (h2(sd, 5) - 0.5) * 0.7, K = [[1.12, -0.55 - h * 0.2], [1, h * (0.45 + h2(sd, 6) * 0.3)], [flat ? 0.8 : 0.5 + h2(sd, 7) * 0.38, h]];
        for (let k = 0; k < 3; k++) for (let m = 0; m < n; m++) { const a = a0 + (m + (h2(sd * 7 + k, m) - 0.5) * 0.6) * 2 * PI / n, rr = r * K[k][0] * (0.78 + 0.44 * h2(sd * 13 + k, m)), px = Math.cos(a) * rr * el, pz = Math.sin(a) * rr / el, o = (k * n + m) * 3;
          _r[o] = x + px; _r[o + 2] = z + pz; _r[o + 1] = y + K[k][1] + (k ? (px * tx + pz * tz) * (k === 2 ? 1 : 0.5) + (h2(sd * 5 + k, m) - 0.5) * h * 0.22 : 0); }
        let cx = 0, cy = 0, cz = 0; for (let m = 0; m < n; m++) { const o = (2 * n + m) * 3; cx += _r[o] / n; cy += _r[o + 1] / n; cz += _r[o + 2] / n; } cy += h * 0.06;
        for (let m = 0; m < n; m++) { const m1 = (m + 1) % n;
          for (let k = 0; k < 2; k++) { const a = (k * n + m) * 3, b = (k * n + m1) * 3, c = a + n * 3, e = b + n * 3; tri(_r[a], _r[a + 1], _r[a + 2], _r[c], _r[c + 1], _r[c + 2], _r[b], _r[b + 1], _r[b + 2]); tri(_r[b], _r[b + 1], _r[b + 2], _r[c], _r[c + 1], _r[c + 2], _r[e], _r[e + 1], _r[e + 2]); }
          const a = (2 * n + m) * 3, b = (2 * n + m1) * 3; tri(cx, cy, cz, _r[b], _r[b + 1], _r[b + 2], _r[a], _r[a + 1], _r[a + 2]); }
      };
      // the lattice over this tile, worked out only in the buckets near the coast or on the promenade's strip
      const i0 = ti * CELLS, j0 = tj * CELLS, N = CELLS + 1, X = new Float32Array(N * N), Y = new Float32Array(N * N), Z = new Float32Array(N * N), IN = new Uint8Array(N * N), DJ = new Float32Array(N * N), RD = new Float32Array(N * N);
      for (let a = 0; a < N; a++) {
        if (sliceOver()) yield;
        for (let b = 0; b < N; b++) { const o = a * N + b; { const k = bk((i0 + a) * S, (j0 + b) * S); if (!CB.has(k) && !PB.has(k)) { IN[o] = 2; continue; } } const v = punto(i0 + a, j0 + b); X[o] = v[0]; Y[o] = v[1]; Z[o] = v[2]; IN[o] = v[3]; DJ[o] = v[4]; RD[o] = v[5]; }
      }
      for (let a = 0; a < N - 1; a++) {
        if (sliceOver()) yield;
        for (let b = 0; b < N - 1; b++) {
          const p = a * N + b, q = p + 1, r = p + N + 1, s = p + N; if (IN[p] === 2 || IN[q] === 2 || IN[r] === 2 || IN[s] === 2) continue;
          const i = i0 + a, j = j0 + b, hh = h2(i * 3 + 1, j * 3 + 2), dj = (DJ[p] + DJ[r]) / 2, cx = (X[p] + X[r]) / 2, cz = (Z[p] + Z[r]) / 2;
          if (IN[p] && IN[q] && IN[r] && IN[s]) {
            if (hh < 0.5) { tri(X[p], Y[p], Z[p], X[q], Y[q], Z[q], X[r], Y[r], Z[r]); tri(X[p], Y[p], Z[p], X[r], Y[r], Z[r], X[s], Y[s], Z[s]); }
            else { tri(X[p], Y[p], Z[p], X[q], Y[q], Z[q], X[s], Y[s], Z[s]); tri(X[q], Y[q], Z[q], X[r], Y[r], Z[r], X[s], Y[s], Z[s]); }
          }
          // 2. massi: thick along the battigia in clumps, a few loose on the shelf, some awash off the edge, and a rough line of them heaped against the promenade's wall
          const lo = Math.min(Y[p], Y[q], Y[r], Y[s]), k2 = h2(i + 77, j - 19), k3 = h2(i - 5, j + 131), sd = (i * 7919 + j * 104729) | 0, clump = vn(cx / 7 + 2, cz / 7 - 5);
          // The chunk of rock can extend beyond its centre by a metre.
          if (cfg.paved?.(cx) && Math.min(RD[p], RD[q], RD[r], RD[s]) < PROM_IN + PROM_W + .85) continue;
          if (dj > -2.5 && dj < 4 && IN[p] && k2 < 0.06 + 0.42 * sst(0.48, 0.75, clump)) masso(cx, Math.max(lo, SEA - 0.5), cz, 0.5 + k3 * k3 * 1.5, 0.45 + k3 * 1.1 + h2(i, j + 55) * 0.5, sd);
          else if (dj >= 4 && IN[p] && IN[r] && k2 < 0.035) masso(cx, lo, cz, 0.35 + k3 * 0.7, 0.3 + k3 * 0.6, sd);
          else if (dj < -3 && dj > -13 && k2 < 0.1 * sst(0.55, 0.8, clump) * sst(-13, -5, dj) + 0.004 && groundY(cx, cz) < -1) masso(cx, SEA - 0.3, cz, 0.7 + k3 * 1.4, 0.32 + k3 * 0.4, sd, 1);   // scogli affioranti: just breaking the surface
          if (dj > 1 && IN[p] && IN[q] && IN[r] && IN[s] && RD[p] > PROM_IN + PROM_W + 6 && h2(i + 9, j + 41) < 0.05 + 0.3 * sst(0.5, 0.8, vn(cx / 5 - 8, cz / 5 + 1))) {   // spuntoni: small sharp fins of rock on the shelf, in patches, so its outline is ragged. A lopsided ridge on four base corners
            const a = k2 * 2 * PI, c = Math.cos(a), sn = Math.sin(a), l = S * (0.25 + k3 * 0.45), w = l * (0.35 + 0.5 * hh), ox = cx + (hh - 0.5) * S * 0.5, oz = cz + (k2 - 0.5) * S * 0.5, y0 = (Y[p] + Y[q] + Y[r] + Y[s]) / 4 - 0.15, e = (h2(sd, 3) - 0.5) * 1.6 * w;
            const B = [[-l, -w], [l * (0.7 + 0.5 * k2), -w * (0.5 + hh)], [l, w], [-l * (0.6 + 0.6 * k3), w * (0.6 + k2)], [-l * 0.5 * hh, e], [l * (0.25 + 0.4 * k3), -e * 0.6]].map(([u, v], m) => [ox + u * c - v * sn, m < 4 ? y0 : y0 + 0.16 + (m === 4 ? k3 * k3 : h2(sd, 9) * hh) * 0.6, oz + u * sn + v * c]);
            for (const [m, n, o] of [[0, 1, 5], [0, 5, 4], [3, 2, 5], [3, 5, 4], [0, 3, 4], [1, 2, 5]]) tro(ox, y0, oz, B[m][0], B[m][1], B[m][2], B[n][0], B[n][1], B[n][2], B[o][0], B[o][1], B[o][2]);
          }
          if (IN[p] && IN[r]) { const e = (RD[p] + RD[r]) / 2 - PROM_IN - PROM_W; if (e > 0.6 && e < 4.2 && k3 < 0.62 - e * 0.1) masso(cx, lo - 0.1, cz, 0.45 + k2 * 0.6, 0.4 + k2 * 0.8, sd + 1); }
        }
      }
      if (nt) {
        rock = yield* packShore(pos.subarray(0, nt * 9), nor.subarray(0, nt * 9), uv.subarray(0, nt * 6), cfg.lift || 0);
      }
    }
    // Once the bins are open, suspend through pauseModel so another tile
    // can build without touching this shore’s geometry or palm placements.
    if (sliceOver()) yield;
    begin(0);
    if (rock) collectPart('bcScoglio', rock);
    // 4. the scrub on the headland: dark green clumps, agaves, a few prickly pears
    for (const f of SCRUB) {
      const p = pairs(f); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const cnt = Math.round((x1 - x0) * (z1 - z0) / 55);
      for (let k = 0; k < cnt; k++) {
        if ((k & 15) === 0) yield* pauseModel();
        const x = x0 + rn() * (x1 - x0), z = z0 + rn() * (z1 - z0);
        if (Math.floor(x / T) !== ti || Math.floor(z / T) !== tj || !inPoly(p, x, z)) continue;
        const gy = groundY(x, z); if (gy < 0.8 || cfg.scrubSkip(x)) continue;   // west of the hotel the coast strip is the bare shelf and the promenade
        const q = rn();
        if (q < 0.82) { const r = 0.5 + rn() * 0.9; sphere('flat', r, { p: [x, gy + r * 0.35, z], ky: 0.6, seg: 6, c: ['#4d5e34', '#5b6b3a', '#435230', '#6b7445'][k % 4] }); if (rn() < 0.5) sphere('flat', r * 0.7, { p: [x + r * 0.7, gy + r * 0.25, z + r * 0.3], ky: 0.6, seg: 5, c: '#55663a' }); }
        else if (q < 0.94) { for (let l = 0; l < 7; l++) { const a = l * 2 * PI / 7 + rn() * 0.4; cone('flat', 0.09, 1.0 + rn() * 0.4, 3, { p: [x, gy, z], rx: 0.75 * Math.cos(a), rz: 0.75 * Math.sin(a), c: '#7c9a8a' }); } }   // an agave: grey-green leaves fanned out
        else { for (let l = 0; l < 5; l++) box('flat', 0.45, 0.6, 0.08, { p: [x + (rn() - 0.5) * 0.8, gy + 0.2 + l * 0.35, z + (rn() - 0.5) * 0.8], ry: rn() * PI, rz: (rn() - 0.5) * 0.8, c: '#6f8f4a' }); }   // a prickly pear: stacked pads
      }
    }

    yield* pauseModel();
    // 5. the Barcarello promenade on the sea side of Via Plauto: kerb strip, red cycle lane, grey walk, a low white wall, lamp posts and palms in round planters
    { const STRIPS = [[0, 1.0, '#b9b6ae'], [1.0, 3.6, '#a8473d'], [3.6, 7.0, '#c4c0b6'], [7.0, 7.4, '#efede6']], rows = [];
      for (let i = 0; i < RP.length - 1; i++) {
        const [ax, az] = RP[i], [bx, bz] = RP[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
        let nx = -tz, nz = tx; if (nx * cfg.seaDir[0] + nz * cfg.seaDir[1] < 0) { nx = -nx; nz = -nz; }   // the sea is on the side seaDir points to (north, -z, at Via Plauto)
        for (let t = 0; t < L; t += 3) { const x = ax + tx * t, z = az + tz * t; rows.push([x, z, nx, nz, tx, tz]); }
      }
      if (cfg.smooth) { const n = rows.map(q => [q[2], q[3]]);   // a road of short rounded pieces turns its normal at every joint: an even bend instead (the straight runs stay straight)
        rows.forEach((q, i) => { let a = 0, b = 0; for (let k = Math.max(0, i - 3); k <= Math.min(rows.length - 1, i + 3); k++) { a += n[k][0]; b += n[k][1]; } const l = Math.hypot(a, b); q[2] = a / l; q[3] = b / l; }); }
      const mine = rows.filter(([x, z]) => Math.floor(x / T) === ti && Math.floor(z / T) === tj);
      if (mine.length > 1 && cfg.style === 'corten') {   // Via Barcarello east (Mapillary 2023 views): the streamed paving stays; on its sea edge a corten steel railing of horizontal slats on square posts, slim black lamp posts and white round planters with dwarf palms
        const past = rows[rows.indexOf(mine[mine.length - 1]) + 1], line = past && cfg.smooth ? [...mine, past] : mine;   // the strips run on to the next tile's first row
        const E = line.map(([x, z, nx, nz]) => { const ex = x + nx * (PROM_IN + PROM_W), ez = z + nz * (PROM_IN + PROM_W); return [ex, groundY(ex, ez) + (cfg.paved?.(x) ? .16 : .02), ez]; });
        let d = 0; const D = E.map((p, i) => i ? (d += Math.hypot(p[0] - E[i - 1][0], p[2] - E[i - 1][2])) : 0);
        const walk = line.filter(([x]) => cfg.paved?.(x)), wall = line.map(([x]) => !!cfg.parapet?.(x));
        if (walk.length > 1) {
          const paving = walk.map(([x,z,nx,nz]) => [0, 0.45, 1].map(u => {
            const d = PROM_IN + u * PROM_W, px = x + nx*d, pz = z + nz*d;
            return [px, groundY(px,pz) + .16, pz];
          }));
          gridMesh('bcWalk', paving, (i,j) => [[0,.45,1][j],i/2], {flip:true});
        }
        gridMesh('bcCorten', E.map(p => [[p[0], p[1], p[2]], [p[0], p[1] + 1.05, p[2]]]), (i, j) => [D[i] / 3, j], { skip: (i) => D[i + 1] - D[i] > 8 || (wall[i] && wall[i + 1]) });
        if (wall.some(Boolean)) {   // the concrete parapet with a seat along its foot (Mapillary 543795921340159): seat 0.45 m high, wall 0.95 m, its outer face down to the rock
          const PROFILE = [[-1.0, 0], [-.95, .45], [-.45, .45], [-.33, .95], [0, .95], [.12, -1.1]];
          gridMesh('bcConcrete', line.map(([x, z, nx, nz], i) => PROFILE.map(([u, h]) => [E[i][0] + nx * u, E[i][1] + h, E[i][2] + nz * u])), (i, j) => [D[i] / 5, [0, .45, .95, 1.5, 1.8, 3.8][j] / 5], { skip: i => !(wall[i] && wall[i + 1]) });
        }
        let k = 0;
        for (const [x, z, nx, nz] of mine) {
          if ((k & 15) === 0) yield* pauseModel();
          if (k % 9 === 4) { const lx = x + nx * (PROM_IN + PROM_W - 1.2), lz = z + nz * (PROM_IN + PROM_W - 1.2), ly = groundY(lx, lz); box('flat', 0.11, 6.2, 0.11, { p: [lx, ly, lz], c: '#2b2d30' }); box('flat', 0.3, 0.16, 0.3, { p: [lx, ly + 6.2, lz], c: '#3a3d41' }); }
          // Flush tree pits along the two-tone walk, raised tubs on the other sections.
          const flush = cfg.paved?.(x);
          if (cfg.smooth && flush && k % 8 === 5) {   // a slatted bench facing the sea, as in the photos
            const M = frame(x + nx * (PROM_IN + 4.5), groundY(x + nx * (PROM_IN + 4.5), z + nz * (PROM_IN + 4.5)) + .16, z + nz * (PROM_IN + 4.5), nx, nz);
            for (const [y, d, rx] of [[.44, .16, 0], [.44, 0, 0], [.44, -.16, 0], [.62, -.28, 1.35], [.8, -.32, 1.35]]) box('flat', 1.9, .04, .12, { p: [0, y, d], rx, M, c: '#7a5442' });
            for (const u of [-.75, .75]) box('flat', .06, .44, .42, { p: [u, 0, -.04], M, c: '#4b3128' });
          }
          if (k % 8 === (flush ? 0 : 3)) {
            const px = x + nx * (PROM_IN + 2.9), pz = z + nz * (PROM_IN + 2.9), py = groundY(px, pz);
            if (flush) {
              box('flat', .92, .14, 1.22, {p:[px,py+.05,pz], ry:Math.atan2(-nz,nx), c:'#473830'});
              palm(px, py + .16, pz, 2.55 + k % 3 * .23);
            } else {
              cyl('flat', 0.6, 0.6, 0.7, 10, { p: [px, py, pz], c: '#d8d6cf' });
              palm(px, py + 0.6, pz, 2.8 + (k % 3) * 0.4);
            }
          }
          k++;
        }
      } else if (mine.length > 1) {
        for (const [a, b, c] of STRIPS) {
          yield* pauseModel();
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
          if ((k & 15) === 0) yield* pauseModel();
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
    return yield* endSteps(cfg.name + ' ' + ti + '_' + tj);
  }
  // one model per streaming tile the coast passes through (the coast runs over several tiles; each part is built with its own tile)
  const TILES = new Map();
  for (const [x, z] of PTS.filter(Boolean)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
  for (const [x, z] of pairs(ROAD)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
  for (const f of SCRUB) for (const [x, z] of pairs(f)) TILES.set(Math.floor(x / T) + '_' + Math.floor(z / T), [Math.floor(x / T), Math.floor(z / T)]);
  return [...TILES.values()].map(([ti, tj]) => ({ name: cfg.name + ' ' + ti + '_' + tj, x: ti * T + T / 2, z: tj * T + T / 2, radius: 360, skipIds: [], ...streamed(() => buildShore(ti, tj)) }));
}

export const CORALLO_SHORE = makeShore({ seaDir: [0, -1], name: 'Baia del Corallo shore', COAST, ROAD, SCRUB, PROM_IN: 4.6, PROM_W: 7.4,   // the promenade: from 4.6 m off the road's centre line, 7.4 m wide (photos: grey kerb strip, red cycle lane, grey walk, a low white wall on the rocks side)
  style: 'plauto', skip: (x, z) => x > -8006 && z < -9535 && z > -9600, skipRock: (x, z) => x > -8012 && z < -9535 && z > -9600, headland: z => sst(-9630, -9690, z) * 12, scrubSkip: x => x < -8290 });
