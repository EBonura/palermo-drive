// Canopies: OSM building=roof (a petrol station's canopy, a station platform's, a market shed's) is a roof without walls. Drawn as a building it was a solid block,
// and a road that runs under one (every petrol station's lane; the platforms of Notarbartolo station under the bridge of Via Notarbartolo) was walled off. Here: a flat
// slab on slim posts, nothing to collide with, built in code. world.js takes these records out of the tile's buildings (prepareTile), so the collision index, the
// minimap and the pedestrians never see them as solids.
import * as THREE from 'three';
import { hooks } from '../core/core.js';

let mat = null;
const FASCIA = ['#c8352b', '#e2b53a', '#2f6fb3', '#3f8f55', '#e9e6dd', '#d96a1f'];   // the band round a small canopy (a petrol brand's colour); big ones are plain
const SLAB = 0.4, POST = 0.16;

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export function buildCanopies(list, roads) {
  if (!list || !list.length || !hooks.ground) return null;
  const pos = [], nor = [], col = [], indices = [], c = new THREE.Color();
  const v = (x, y, z, nx, ny, nz) => { pos.push(x, y, z); nor.push(nx, ny, nz); col.push(c.r, c.g, c.b); };
  const quad = (a, b, d, e, nx, ny, nz) => {
    const i = pos.length / 3;
    for (const p of [a, b, d, e]) v(p[0], p[1], p[2], nx, ny, nz);
    indices.push(i, i+1, i+2, i, i+2, i+3);
  };
  const segs = [];   // the roads of the tile: no post stands on one
  for (const r of roads || []) for (let k = 0; k + 3 < r.p.length; k += 2) segs.push([r.p[k], r.p[k + 1], r.p[k + 2], r.p[k + 3], (r.w || 6) / 2 + 1]);
  const onRoad = (x, z) => { for (const s of segs) { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t) < s[4]) return true; } return false; };
  for (const b of list) {
    const P = []; for (let i = 0; i + 1 < b.p.length; i += 2) P.push(new THREE.Vector2(b.p[i], b.p[i + 1]));
    if (P.length > 3 && P[0].distanceTo(P[P.length - 1]) < 0.05) P.pop();
    if (P.length < 3) continue;
    const signed = THREE.ShapeUtils.area(P), area = Math.abs(signed); if (area < 6) continue;
    let gy = -Infinity, cx = 0, cz = 0; const G = [];
    for (const p of P) { const y = hooks.ground(p.x, p.y); G.push(y === undefined ? null : y); if (y !== undefined) gy = Math.max(gy, y); cx += p.x; cz += p.y; }
    if (gy === -Infinity) continue;
    { const srt = G.filter(y => y !== null).sort((u, w) => u - w); gy = srt[srt.length >> 1]; }   // the middle ground of the outline: a platform's canopy in a railway cutting stays down with the platform
    cx /= P.length; cz /= P.length;
    const clear = Math.max(4.6, Math.min(6.2, b.h || 5)), y1 = gy + clear + SLAB, y0 = gy + clear, small = area < 1500;
    const tris = THREE.ShapeUtils.triangulateShape(P, []);
    // Earcut emits CCW in x,z regardless of the mapped ring's winding.
    // That points down in world space. Reverse only the upper surface.
    const top = pos.length / 3, bottom = top + P.length;
    c.set('#dcdad2');
    for (const p of P) v(p.x, y1, p.y, 0, 1, 0);
    c.set('#f1efe8');
    for (const p of P) v(p.x, y0, p.y, 0, -1, 0);
    for (const [i,j,k] of tris) indices.push(top+i,top+k,top+j, bottom+i,bottom+j,bottom+k);
    c.set(small ? FASCIA[hash(b.id) % FASCIA.length] : '#b9b6ac');
    for (let i = 0; i < P.length; i++) {
      // Walk the perimeter clockwise. The normal determined from the
      // centroid was wrong inside recesses on concave sheds.
      const j = (i + 1) % P.length;
      const a = P[signed < 0 ? i : j], q = P[signed < 0 ? j : i], l = a.distanceTo(q);
      if (!l) continue;
      quad([a.x, y0, a.y], [q.x, y0, q.y], [q.x, y1, q.y], [a.x, y1, a.y], (a.y-q.y)/l, 0, (q.x-a.x)/l);
    }
    // posts: at the corners and every 9 m or so along the long edges, set in from the edge, none on a road
    c.set('#8f9296');
    const posts = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[i], q = P[(i + 1) % P.length], l = a.distanceTo(q), n = Math.max(1, Math.round(l / 9));
      for (let k = 0; k < n; k++) {
        let x = a.x + (q.x - a.x) * k / n, z = a.y + (q.y - a.y) * k / n; const d = Math.hypot(cx - x, cz - z) || 1, inset = Math.min(1.2, d * 0.3);
        x += (cx - x) / d * inset; z += (cz - z) / d * inset;
        if (onRoad(x, z) || posts.some(o => Math.hypot(o[0] - x, o[1] - z) < 3)) continue;
        posts.push([x, z]);
      }
    }
    for (const [x, z] of posts) {
      const g = hooks.ground(x, z); if (g === undefined || y0 - g > 14) continue;
      const yb = g - 0.3;
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const tx = nz, tz = -nx, ax = x + nx * POST - tx * POST, az = z + nz * POST - tz * POST, bx = x + nx * POST + tx * POST, bz = z + nz * POST + tz * POST;
        quad([ax, yb, az], [bx, yb, bz], [bx, y0, bz], [ax, y0, az], nx, 0, nz);
      }
    }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (!mat) mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.05 });
  const m = new THREE.Mesh(geo, mat); m.name = 'canopies'; m.castShadow = true; m.receiveShadow = true;
  return m;
}
