import { breakable, edge } from '../walls/breakables.js';
import { setCrest } from '../walls/clearance.js';
// Direction signs on the fast roads (tools/expressway_signs.py reads the OSM `destination` tags of the motorway and slip road ways into src/roads/expressway-signs.js).
// A green roadside board on two posts near the start of a slip road that has a destination, and an overhead gantry over a carriageway whose way has `destination:lanes` (or a
// destination), a panel per run of lanes with the same text. Place names and refs are OSM's; the sizes, colours and heights are design values. One merged mesh per tile on one shared
// material (a text atlas, drawn the first time a sign is built); the posts are wall segments (src/walls/fences.js registers them). ?nosigns turns them off.
import * as THREE from 'three';
import { rasterMask, groundY } from '../core/core.js';
import { hwOf, probeEdge } from './expressway.js';
import SIGNS from './expressway-signs.js';
import { directionAtlas } from './direction-atlas.js';
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nosigns');
const hh = Math.hypot;
let shared;
const atlas = () => shared ||= directionAtlas();

// -> { group, segs } (segs: [ax, az, bx, bz] wall segments of the posts) or null: the signs inside this tile
export function buildSigns(data) {
  if (OFF || !data || !data.streets || !data.streets.aoi || !data.roads) return null;
  const [x0, z0, x1, z1] = data.streets.aoi, mine = SIGNS.filter(s => s.x >= x0 && s.x < x1 && s.z >= z0 && s.z < z1);
  if (!mine.length) return null;
  const mask = rasterMask([data.streets.asphalt || []], data.streets.aoi, 2);
  const P = [], N = [], I = [], U = [], segs = [];
  const quad = (a, b, c, d, n, surface) => {
    const [u, v, U1, V1] = atlas().rect(surface), i = P.length / 3;
    P.push(...a, ...b, ...c, ...d);
    for (let j = 0; j < 4; j++) N.push(...n);
    U.push(u, v, U1, v, U1, V1, u, V1);
    const cx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), cy = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cx * n[0] + cy * n[1] + cz * n[2] < 0) I.push(i, i + 2, i + 1, i, i + 3, i + 2);
    else I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const box = (cx, cz, ax, az, bx, bz, ha, hb, y0, y1, surface = 'post') => {   // an oriented box: half sizes ha along (ax, az), hb along (bx, bz)
    const c = [[cx - ax * ha - bx * hb, cz - az * ha - bz * hb], [cx + ax * ha - bx * hb, cz + az * ha - bz * hb], [cx + ax * ha + bx * hb, cz + az * ha + bz * hb], [cx - ax * ha + bx * hb, cz - az * ha + bz * hb]];
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], ex = q[0] - p[0], ez = q[1] - p[1], l = hh(ex, ez) || 1; quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]], [ez / l, 0, -ex / l], surface); }
    if (surface === 'beam') quad(...c.map(([x, z]) => [x, y0, z]), [0, -1, 0], 'beam');
    quad([c[0][0], y1, c[0][1]], [c[1][0], y1, c[1][1]], [c[2][0], y1, c[2][1]], [c[3][0], y1, c[3][1]], [0, 1, 0], surface);
  };
  const board = (cx, cz, tx, tz, w, y0, y1, panel) => {   // a board facing the traffic (normal -t), w wide across the road
    const rx = -tz, rz = tx;
    // Seat the panel on the traffic side of its posts so they never hide text.
    if (!panel.n) { cx -= tx * .11; cz -= tz * .11; }
    const a = [cx - rx * w / 2, y0, cz - rz * w / 2], b = [cx + rx * w / 2, y0, cz + rz * w / 2], c = [cx + rx * w / 2, y1, cz + rz * w / 2], d = [cx - rx * w / 2, y1, cz - rz * w / 2];
    quad(a, b, c, d, [-tx, 0, -tz], panel);   // seen from the traffic (looking along +t) the left end is -r: u grows with r
    const o = 0.05; quad([a[0] + tx * o, a[1], a[2] + tz * o], [b[0] + tx * o, b[1], b[2] + tz * o], [c[0] + tx * o, c[1], c[2] + tz * o], [d[0] + tx * o, d[1], d[2] + tz * o], [tx, 0, tz], 'back');
  };
  const wall = (x, z, tx, tz, r) => segs.push([x - tx * r, z - tz * r, x + tx * r, z + tz * r]);
  const roadAt = (x, z, links) => {   // the nearest road of the kind within 12 m: its half width
    let best = null, bd = 12;
    for (const r of data.roads) {
      if (r.tn || r.br || !r.p || r.p.length < 4 || (links ? !(r.k === 'motorway_link' || r.k === 'trunk_link' || r.k === 'primary_link') : !(r.k === 'motorway' || r.k === 'trunk'))) continue;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const dx = r.p[i + 2] - r.p[i], dz = r.p[i + 3] - r.p[i + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - r.p[i]) * dx + (z - r.p[i + 1]) * dz) / l2)), d = hh(r.p[i] + dx * t - x, r.p[i + 1] + dz * t - z);
        if (d < bd) { bd = d; best = { hw: hwOf(r) }; }
      }
    }
    return best;
  };
  const exits=[];
  let nb = 0;
  for (const s of mine) {
    const found = roadAt(s.x, s.z, s.k === 'x'); if (!found) continue;
    const tx = s.tx, tz = s.tz, rx = -tz, rz = tx;
    if (s.k === 'x') {   // a roadside exit sign, right of the slip road
      const e = probeEdge(mask, s.x, s.z, rx, rz, found.hw) + 1.6, cx = s.x + rx * e, cz = s.z + rz * e, g = groundY(cx, cz);
      const names = s.t, refs = s.r, w = names.some(n => n.length > 12) ? 3.2 : 2.5, h = 0.55 + 0.42 * (names.length + (refs.length ? 0.8 : 0));
      const f=breakable('exit',g,3.5), start=P.length/3;
      f.x=cx; f.z=cz;
      board(cx, cz, tx, tz, w, g + 1.7, g + 1.7 + h, s);
      for (const sd of [-1, 1]) { const px = cx + rx * sd * (w / 2 - 0.3), pz = cz + rz * sd * (w / 2 - 0.3); box(px, pz, tx, tz, rx, rz, 0.06, 0.06, g - 0.1, g + 1.7 + h); segs.push(edge(f,px-rx*.12,pz-rz*.12,px+rx*.12,pz+rz*.12,1.7+h)); }
      f.ranges.push({start,count:P.length/3-start});
      exits.push(f);
      nb++;
    } else {   // a gantry over the carriageway
      const eL = probeEdge(mask, s.x, s.z, -rx, -rz, found.hw) + 1.3, eR = probeEdge(mask, s.x, s.z, rx, rz, found.hw) + 1.3;
      const lx = s.x - rx * eL, lz = s.z - rz * eL, qx = s.x + rx * eR, qz = s.z + rz * eR, gl = groundY(lx, lz), gr = groundY(qx, qz), gc = groundY(s.x, s.z);
      const span = eL + eR - 2.6, lane = span / s.nl, gm = Math.max(gl, gr, gc), top = gm + 8.1;
      let at = 0;
      for (const p of s.p) {   // panels left to right in the travelling direction
        if (p) {
          const wd = p.n * lane - 0.26, cc = -eL + 1.3 + (at + p.n / 2) * lane;
          // Stand the signs proud of the crossbeam on paired backing rails.
          const cx = s.x + rx * cc, cz = s.z + rz * cc;
          board(cx - tx*.37, cz - tz*.37, tx, tz, Math.max(2.2, wd), gm + 5, top - .12, p);
          for (const side of [-1,1]) {
            const offset = side * wd * .32;
            box(cx + rx*offset, cz + rz*offset, tx, tz, rx, rz, .27, .075, gm + 5.12, top-.45);
          }
        }
        at += p ? p.n : 1;
      }
      for (const [px, pz, g] of [[lx, lz, gl], [qx, qz, gr]]) {
        box(px,pz,tx,tz,rx,rz,.22,.19,g+.43,top);
        box(px,pz,tx,tz,rx,rz,.38,.30,g-.25,g+.44,'back');
        box(px,pz,tx,tz,rx,rz,.27,.24,g+.44,g+.56,'beam');
        box(px,pz,tx,tz,rx,rz,.26,.26,top-.62,top-.43,'beam');
        wall(px,pz,rx,rz,.30);
        setCrest(segs.at(-1),top,top);
      }
      box(s.x + rx * (eR - eL) / 2, s.z + rz * (eR - eL) / 2, tx, tz, rx, rz, 0.25, (eL + eR) / 2 + 0.3, top - 0.45, top, 'beam');   // the beam
      nb++;
    }
  }
  if (!P.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setIndex(I); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  for(const f of exits)f.ranges[0].geometry=geo;
  const m = new THREE.Mesh(geo, atlas().mat); m.name = 'direction_signs'; m.castShadow = true; m.receiveShadow = true;
  const g = new THREE.Group(); g.add(m); g.userData.tris = I.length / 3; g.userData.signs = nb;
  return { group: g, segs, exits };
}
