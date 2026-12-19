// Bakes the city-wide routing graph of the guide (src/guide/nav-graph.js) from the world tiles: assets/nav/nav.bin.
//   node tools/nav/bake-nav.mjs
// The runtime traffic graph (src/traffic/traffic-graph.js) only holds the tiles drawn in full detail, one or two of them in the centro, so the guide could only plan within
// a patch of 500 to 1000 m and led towards anything farther part by part, again every few seconds (the navigation review of 3 Dec 2026: routes 1.7 to 1.9 times the
// straight line, the end jumping by up to 686 m, 23 to 67 new routes on one trip). This graph holds every drivable road of the city at once, so a route is planned
// once, all the way to the place.
// Which roads: those of assets/missions/roadnet.mjs loadNet (the drivable classes, only the segments the car can follow: on a street surface, not through a
// footprint, not in its BLOCKED list), plus motorways, trunks and links, which the guide may use. The biggest connected piece only. A roundabout counts as one-way
// (the tiles mark it with j, not o). Chains of segments with the same name, class and one-way sense through nodes of degree two become one edge with its shape.
// Format (little-endian): 'PDN1', u32 nodes, u32 edges, u32 points, then
//   nodes  Int32 x, z in decimetres
//   edges  (22 bytes) Uint32 a, Uint32 b, Float32 length m, Uint8 class (CLASSES), Uint8 flags (1 one-way a to b, 2 tunnel, 4 bridge, 8 narrow under 5 m, 16 roundabout, 32 a pedestrian street that traffic uses),
//          Uint16 name (index into the names, 0 none), Uint32 first shape point, Uint16 shape points (inside the edge, a and b not repeated)
//   points Int16 dx, dz in decimetres from the point before (the first from node a)
//   u32 byte length + UTF-8 JSON array of the names (index 0 is '')
import fs from 'fs';
import path from 'path';
import { loadNet, ROOT } from '../../assets/missions/roadnet.mjs';

export const CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link'];
const FAST = new Set(['motorway', 'trunk', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);

const t0 = Date.now();
const TRANSIT = /^(Via Maqueda|Via Vittorio Emanuele|Corso Vittorio Emanuele)$/;   // pedestrian in the tiles, but buses and taxis drive them in the game (src/traffic/traffic-graph.js TRANSIT): in, but slow
const net = loadNet({ extraFn: r => FAST.has(r.k) || TRANSIT.test(r.n || '') });
import { clearanceFor } from './clearance.mjs';
const clearance = clearanceFor(net.blds);
const N = net.nodes.length;
const oneOf = e => !!(e.r.o || e.r.j === 'roundabout');
// incident edges of each node (main piece only)
const inc = Array.from({ length: N }, () => []);
for (const e of net.edges) if (net.main(e.a)) { inc[e.a].push(e); inc[e.b].push(e); }
const sig = e => (e.r.n || '') + '|' + e.r.k + '|' + (oneOf(e) ? 1 : 0) + '|' + (e.r.tn ? 1 : 0) + '|' + (e.r.br ? 1 : 0);
// a node is kept (a junction of the graph) unless it is the middle of a plain chain: two edges, same road signature, and for one-ways the same sense through it
const keep = new Uint8Array(N);
for (let i = 0; i < N; i++) {
  const L = inc[i]; if (!L.length) continue;
  if (L.length !== 2) { keep[i] = 1; continue; }
  const [e1, e2] = L; if (sig(e1) !== sig(e2)) { keep[i] = 1; continue; }
  if (oneOf(e1)) { const in1 = e1.b === i, in2 = e2.b === i; if (in1 === in2) keep[i] = 1; }   // one comes in, the other goes out, or it is a junction of senses
}
// walk the chains
const nodeId = new Int32Array(N).fill(-1), nodes = [];
const idOf = i => { if (nodeId[i] < 0) { nodeId[i] = nodes.length; nodes.push(net.nodes[i]); } return nodeId[i]; };
const used = new Set(), edges = [], shape = [], names = [''], nameIx = new Map([['', 0]]);
const nameOf = n => { n = n || ''; let k = nameIx.get(n); if (k === undefined) { k = names.length; names.push(n); nameIx.set(n, k); } return k; };
for (let s = 0; s < N; s++) {
  if (!keep[s]) continue;
  for (const e0 of inc[s]) {
    if (used.has(e0)) continue;
    // follow from s through e0 until a kept node
    let width = 10;
    const chain = [s]; let cur = s, e = e0, len = 0, oneFwd = 0;   // oneFwd: 1 the chain can only be driven from s onwards, -1 only towards s, 0 both ways
    const one = oneOf(e0);
    for (;;) {
      used.add(e);
      const nxt = e.a === cur ? e.b : e.a;
      if (one) { const f = e.a === cur ? 1 : -1; oneFwd = oneFwd || f; }
      width = Math.min(width, clearance(net.nodes[cur], net.nodes[nxt], e.r));
      len += e.l; chain.push(nxt); cur = nxt;
      if (keep[cur]) break;
      const L = inc[cur]; e = L[0] === e ? L[1] : L[0];
      if (!e || used.has(e)) break;
    }
    let pts = chain.map(i => net.nodes[i]), a = chain[0], b = chain[chain.length - 1];
    if (oneFwd < 0) { pts = pts.reverse(); [a, b] = [b, a]; }
    if (a === b && pts.length <= 2) continue;
    const r = e0.r, cls = CLASSES.indexOf(r.k), fl = (one ? 1 : 0) | (r.tn ? 2 : 0) | (r.br ? 4 : 0) | ((r.w || 8) < 5 ? 8 : 0) | (r.j === 'roundabout' ? 16 : 0) | (r.k === 'pedestrian' ? 32 : 0);
    edges.push({ width, a: idOf(a), b: idOf(b), len, cls: cls < 0 ? 6 : cls, fl, nm: nameOf(r.n), p0: shape.length, pn: pts.length - 2 });
    for (let k = 1; k < pts.length - 1; k++) shape.push(pts[k]);
  }
}
// write
const nN = nodes.length, nE = edges.length, nP = shape.length;
const nameBuf = Buffer.from(JSON.stringify(names), 'utf8');
const size = 16 + nN * 8 + nE * 22 + nP * 4 + 4 + nameBuf.length;
const buf = Buffer.alloc(size); let o = 0;
buf.write('PDN1', 0, 'ascii'); o = 4; buf.writeUInt32LE(nN, o); o += 4; buf.writeUInt32LE(nE, o); o += 4; buf.writeUInt32LE(nP, o); o += 4;
const dm = v => Math.round(v * 10);
for (const [x, z] of nodes) { buf.writeInt32LE(dm(x), o); o += 4; buf.writeInt32LE(dm(z), o); o += 4; }
let tooLong = 0;
for (const e of edges) {
  buf.writeUInt32LE(e.a, o); o += 4; buf.writeUInt32LE(e.b, o); o += 4; buf.writeFloatLE(e.len, o); o += 4;
  buf.writeUInt8(e.cls, o); o += 1; buf.writeUInt8(e.fl, o); o += 1; buf.writeUInt16LE(e.nm, o); o += 2; buf.writeUInt32LE(e.p0, o); o += 4;
  if (e.pn > 65535) throw new Error('an edge with too many shape points'); buf.writeUInt16LE(e.pn, o); o += 2;
}
// shape points as deltas from the point before (the first of an edge from its node a); decimetres stay exact because nodes and points are both rounded the same way
for (const e of edges) {
  let px = dm(nodes[e.a][0]), pz = dm(nodes[e.a][1]);
  for (let k = 0; k < e.pn; k++) {
    const [x, z] = shape[e.p0 + k], qx = dm(x), qz = dm(z), dx = qx - px, dz = qz - pz;
    if (Math.abs(dx) > 32767 || Math.abs(dz) > 32767) { tooLong++; }
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, dx)), (16 + nN * 8 + nE * 22) + (e.p0 + k) * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, dz)), (16 + nN * 8 + nE * 22) + (e.p0 + k) * 4 + 2);
    px = qx; pz = qz;
  }
}
o = 16 + nN * 8 + nE * 22 + nP * 4;
buf.writeUInt32LE(nameBuf.length, o); o += 4; nameBuf.copy(buf, o);
if (tooLong) throw new Error(tooLong + ' shape steps longer than 3.2 km');
const out = path.join(ROOT, 'assets/nav/nav.bin');
fs.mkdirSync(path.dirname(out), { recursive: true }); // Optional PDN1 extension after the names. Older clients ignore the trailer.
const widths = Buffer.from(edges.map(e => Math.floor(e.width * 10)));
fs.writeFileSync(out, Buffer.concat([buf, widths]));
console.log('Clearance dm histogram', widths.reduce((h,w) => { h[w] = (h[w] || 0)+1; return h; }, {}));
const one = edges.filter(e => e.fl & 1).length;
console.log(`nav graph: ${nN} nodes, ${nE} edges (${one} one-way), ${nP} shape points, ${names.length} names, ${(size / 1024).toFixed(0)} KB, ${Date.now() - t0} ms -> ${path.relative(ROOT, out)}`);
