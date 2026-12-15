// One rule for every tree of the city (the props job, the woods of src/city/world.js, the far crowns of src/props/treefar.js): a trunk keeps its own radius plus 0.6 m off the carriageway as DRAWN,
// that is the asphalt polygons of the street layer, the tile's own and those of its neighbours (a road on the far side of a tile border is not in the tile's own data). Crowns may still lean over the road.
// carriageway(own, neighbours) answers near(x, z, r): is there asphalt within r metres of the point (or is the point on it, holes of medians and islands counted as not asphalt). Built per tile, a 16 m grid of the polygons
// that reach the tile and a 24 m border; a query looks at the few polygons of its cell.
import { inPoly } from '../core/core.js';

export const TRUNK_CLEAR = 0.6;
const CELL = 16, BORDER = 24;
const segDist2 = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0, ex = px - ax - dx * t, ez = pz - az - dz * t; return ex * ex + ez * ez; };
const ringPts = r => { const o = []; for (let i = 0; i + 1 < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };

// own: the tile's asphalt polygons; others: lists of polygons of the neighbouring tiles; box: [x0, z0, x1, z1] of the tile
export function carriageway(own, others, box) {
  if (globalThis.__noTreeRoad || (typeof location !== 'undefined' && location.search.includes('notreeroad'))) return { count: 0, near: () => false, away: () => [0, 0] };   // (tools: the way it was, for the before pictures and counts)
  const grid = new Map(), polys = [];
  const add = poly => {
    const outer = poly[0]; if (!outer || outer.length < 6) return;
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (let i = 0; i < outer.length; i += 2) { const x = outer[i], z = outer[i + 1]; if (x < a) a = x; if (x > c) c = x; if (z < b) b = z; if (z > d) d = z; }
    if (c < box[0] - BORDER || a > box[2] + BORDER || d < box[1] - BORDER || b > box[3] + BORDER) return;
    const e = { rings: poly, outer: null, holes: null, a, b, c, d };
    polys.push(e);
    for (let gx = Math.floor(a / CELL); gx <= Math.floor(c / CELL); gx++) for (let gz = Math.floor(b / CELL); gz <= Math.floor(d / CELL); gz++) { const k = gx * 100003 + gz; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e); }
  };
  for (const p of own || []) add(p);
  for (const list of others || []) for (const p of list || []) add(p);
  const on = (e, x, z) => {
    if (!e.outer) { e.outer = ringPts(e.rings[0]); e.holes = e.rings.slice(1).map(ringPts); }
    if (!inPoly(e.outer, x, z)) return false;
    for (const h of e.holes) if (inPoly(h, x, z)) return false;
    return true;
  };
  return {
    count: polys.length,
    contains(x,z) {
      const list=grid.get(Math.floor(x/CELL)*100003+Math.floor(z/CELL));
      if (list) for (const e of list) if (x>=e.a && x<=e.c && z>=e.b && z<=e.d && on(e,x,z)) return true;
      return false;
    },
    near(x, z, r) {
      const r2 = r * r;
      for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) for (let gz = Math.floor((z - r) / CELL); gz <= Math.floor((z + r) / CELL); gz++) {
        const l = grid.get(gx * 100003 + gz); if (!l) continue;
        for (const e of l) {
          if (x < e.a - r || x > e.c + r || z < e.b - r || z > e.d + r) continue;
          if (on(e, x, z)) return true;
          for (const ring of e.rings) { const n = ring.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) if (segDist2(x, z, ring[j], ring[j + 1], ring[i], ring[i + 1]) < r2) return true; }
        }
      }
      return false;
    },
    // the direction away from the asphalt: a unit vector from the nearest asphalt edge point to the spot (or [0, 0] when none is within r); used to move a street tree to the kerb side
    away(x, z, r) {
      const inside = this.near(x, z, 0.001);
      let best = r * r, bx = 0, bz = 0;
      for (let gx = Math.floor((x - r) / CELL); gx <= Math.floor((x + r) / CELL); gx++) for (let gz = Math.floor((z - r) / CELL); gz <= Math.floor((z + r) / CELL); gz++) {
        const l = grid.get(gx * 100003 + gz); if (!l) continue;
        for (const e of l) for (const ring of e.rings) { const n = ring.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
          const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az, q = dx * dx + dz * dz, t = q ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / q)) : 0, px = ax + dx * t, pz = az + dz * t, d2 = (x - px) * (x - px) + (z - pz) * (z - pz);
          if (d2 < best) { best = d2; bx = x - px; bz = z - pz; }
        } }
      }
      const m = Math.hypot(bx, bz), f = inside ? -1 : 1; return m > 1e-6 ? [f * bx / m, f * bz / m] : [0, 0];
    },
  };
}

// A mapped pedestrian path sometimes cuts a narrow band out of the asphalt
// right across a traffic lane. A trunk at its centre passes the usual kerb
// test. Require a driven lane and asphalt on BOTH sides along its bearing.
// A true median, raised island or hole in that footpath stays plantable.
const driven = new Set(['motorway','motorway_link','trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','residential','unclassified','living_street','service']);
export function crossingGap(tile, cw, box) {
  const s = tile?.streets;
  if (!cw.count || !tile?.roads?.length || !s?.paving?.length) return null;
  const paths = carriageway(s.paving, null, box);
  let islands;
  return (x,z) => {
    if (!paths.contains(x,z)) return false;
    for (const r of tile.roads) {
      if (r.br || r.tn || !driven.has(r.k) || r.j === 'roundabout') continue;
      const p = r.p, half = Math.max(1, Math.min(5, (r.w || 5) / 2 - .5));
      for (let i=2; i<p.length; i+=2) {
        const ax=p[i-2], az=p[i-1], bx=p[i], bz=p[i+1];
        if (x<Math.min(ax,bx)-half || x>Math.max(ax,bx)+half || z<Math.min(az,bz)-half || z>Math.max(az,bz)+half) continue;
        if (segDist2(x,z,ax,az,bx,bz) > half*half) continue;
        const len=Math.hypot(bx-ax,bz-az);
        if (len < .1) continue;
        const tx=(bx-ax)/len, tz=(bz-az)/len;
        if (!(cw.contains(x+tx*2.5,z+tz*2.5) || cw.contains(x+tx*4.5,z+tz*4.5))) continue;
        if (!(cw.contains(x-tx*2.5,z-tz*2.5) || cw.contains(x-tx*4.5,z-tz*4.5))) continue;
        islands ||= carriageway(s.raised,[s.median,s.green,s.verge],box);
        return !islands.contains(x,z);
      }
    }
    return false;
  };
}
