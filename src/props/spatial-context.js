import { pairs, inPoly, groundY } from '../core.js';
import { hyp2 } from '../math.js';

const GRID_STRIDE = 16384;
const GRID_BIAS = 8192;
const cellKey = (ix, iz) => (ix + GRID_BIAS) * GRID_STRIDE + (iz + GRID_BIAS);

/** Compact 2D spatial segment grid replacing per-feature ad-hoc grids and linear scans. */
export class SegmentGrid2D {
  constructor(cellSize = 24) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.queryId = 0;
  }

  #nextQueryId() {
    if (this.queryId >= Number.MAX_SAFE_INTEGER) {
      for (const bucket of this.cells.values()) for (const segment of bucket) segment[5] = 0;
      this.queryId = 0;
    }
    return ++this.queryId;
  }

  addSegment(x0, z0, x1, z1, payload = null) {
    const cs = this.cellSize;
    const seg = [x0, z0, x1, z1, payload, 0];
    const i0 = Math.floor(Math.min(x0, x1) / cs), i1 = Math.floor(Math.max(x0, x1) / cs);
    const j0 = Math.floor(Math.min(z0, z1) / cs), j1 = Math.floor(Math.max(z0, z1) / cs);
    for (let ix = i0; ix <= i1; ix++) {
      for (let iz = j0; iz <= j1; iz++) {
        const k = cellKey(ix, iz);
        let bucket = this.cells.get(k);
        if (!bucket) this.cells.set(k, bucket = []);
        bucket.push(seg);
      }
    }
  }

  addFlatPolyline(flat, payload = null) {
    if (!flat || flat.length < 4) return;
    for (let i = 0; i + 3 < flat.length; i += 2) {
      this.addSegment(flat[i], flat[i + 1], flat[i + 2], flat[i + 3], payload);
    }
  }

  nearest(x, z, maxd, accept = null) {
    const cs = this.cellSize;
    const queryId = this.#nextQueryId();
    let best = null;
    const i0 = Math.floor((x - maxd) / cs), i1 = Math.floor((x + maxd) / cs);
    const j0 = Math.floor((z - maxd) / cs), j1 = Math.floor((z + maxd) / cs);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const bucket = this.cells.get(cellKey(i, j));
        if (!bucket) continue;
        for (const s of bucket) {
          if (s[5] === queryId) continue;
          s[5] = queryId;
          if (accept && !accept(s[4])) continue;
          const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz;
          if (l2 < 1e-6) continue;
          const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
          const px = s[0] + dx * t, pz = s[1] + dz * t;
          const d = hyp2(x - px, z - pz);
          if (d < maxd && (!best || d < best.d)) {
            const l = Math.sqrt(l2);
            best = { d, px, pz, tx: dx / l, tz: dz / l, payload: s[4] };
          }
        }
      }
    }
    return best;
  }

  anyWithin(x, z, radius = null, maxPayloadRadius = 20) {
    const cs = this.cellSize;
    const queryId = this.#nextQueryId();
    const search = radius ?? maxPayloadRadius;
    const i0 = Math.floor((x - search) / cs), i1 = Math.floor((x + search) / cs);
    const j0 = Math.floor((z - search) / cs), j1 = Math.floor((z + search) / cs);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const bucket = this.cells.get(cellKey(i, j));
        if (!bucket) continue;
        for (const s of bucket) {
          if (s[5] === queryId) continue;
          s[5] = queryId;
          const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
          const r = radius ?? s[4];
          if (hyp2(x - s[0] - dx * t, z - s[1] - dz * t) < r) return true;
        }
      }
    }
    return false;
  }
}

/** Compact 2D point grid for strict-radius queries across world geometry and props. */
export class PointGrid2D {
  constructor(cellSize = 4, pad = 0) {
    this.cellSize = cellSize;
    this.pad = pad;
    this.cells = new Map();
  }

  add(x, z, value) {
    const cs = this.cellSize;
    const k = cellKey(Math.floor(x / cs), Math.floor(z / cs));
    let bucket = this.cells.get(k);
    if (!bucket) this.cells.set(k, bucket = []);
    bucket.push(x, z, value);
  }

  find(x, z, radius, test = null) {
    const cs = this.cellSize, sr = radius + this.pad;
    const i0 = Math.floor((x - sr) / cs), i1 = Math.floor((x + sr) / cs);
    const j0 = Math.floor((z - sr) / cs), j1 = Math.floor((z + sr) / cs);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const bucket = this.cells.get(cellKey(i, j));
        if (!bucket) continue;
        for (let q = 0; q < bucket.length; q += 3) {
          const bx = bucket[q], bz = bucket[q + 1], bv = bucket[q + 2];
          if (test ? test(bx, bz, bv) : hyp2(bx - x, bz - z) < radius) return bv;
        }
      }
    }
    return null;
  }

  forEachWithin(x, z, radius, fn) {
    const cs = this.cellSize, sr = radius + this.pad;
    const i0 = Math.floor((x - sr) / cs), i1 = Math.floor((x + sr) / cs);
    const j0 = Math.floor((z - sr) / cs), j1 = Math.floor((z + sr) / cs);
    let count = 0;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const bucket = this.cells.get(cellKey(i, j));
        if (!bucket) continue;
        for (let q = 0; q < bucket.length; q += 3) {
          const bx = bucket[q], bz = bucket[q + 1], d = hyp2(bx - x, bz - z);
          if (d < radius) { count++; fn(bx, bz, bucket[q + 2], d); }
        }
      }
    }
    return count;
  }

  hitsRadius(x, z, r) {
    return this.find(x, z, r, (bx, bz, br) => hyp2(bx - x, bz - z) < br + r) !== null;
  }
}

/** Iterate each segment of a 2D point list [x, z][] with length >= minLen. */
export function forEachSeg(pts, minLen, fn) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz);
    if (L < minLen) continue;
    fn(a, b, dx, dz, L, dx / L, dz / L, i);
  }
}

/** Iterate each exterior edge of a closed polygon ring, orienting (nx, nz) outward via inB. */
export function forEachWallEdge(ring, minLen, inB, fn, probe = 0.5) {
  for (let q = 0; q < ring.length; q++) {
    const a = ring[q], b = ring[(q + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = hyp2(dx, dz);
    if (L < minLen) continue;
    const tx = dx / L, tz = dz / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
    let nx = tz, nz = -tx;
    if (inB && inB(mx + nx * probe, mz + nz * probe)) { nx = -nx; nz = -nz; }
    fn(a, b, dx, dz, L, tx, tz, nx, nz, mx, mz, q);
  }
}

/** Total Euclidean length of a 2D point array. */
export function polylineLength(pts) {
  let L = 0;
  for (let i = 0; i < pts.length - 1; i++) L += hyp2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return L;
}

/** Clipped bounding box + overlap ratio for a polygon against a tile's [tx0, tx1, tz0, tz1]. */
export function clippedPolyBounds(pts, tx0, tx1, tz0, tz1) {
  let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9;
  for (const p of pts) {
    if (p[0] < bx0) bx0 = p[0]; if (p[0] > bx1) bx1 = p[0];
    if (p[1] < bz0) bz0 = p[1]; if (p[1] > bz1) bz1 = p[1];
  }
  const x0 = Math.max(bx0, tx0), x1 = Math.min(bx1, tx1);
  const z0 = Math.max(bz0, tz0), z1 = Math.min(bz1, tz1);
  if (x1 <= x0 || z1 <= z0) return null;
  const overlap = Math.min(1, (x1 - x0) * (z1 - z0) / Math.max(1, (bx1 - bx0) * (bz1 - bz0)));
  return { x0, x1, z0, z1, bx0, bx1, bz0, bz1, overlap };
}

/** Shared ground + raised curb elevation helper. */
export function makeSurfaceElevation(raisedMask, curbHeight) {
  return (x, z) => groundY(x, z) + (raisedMask(x, z) ? curbHeight : 0);
}

/** Building footprint spatial index (yieldable): exact point-in-polygon + nearest exterior wall. */
export function* buildBuildingIndexIter(buildings, BUD = null) {
  const BC = 32, bgrid = new Map(), bl = [];
  for (let bi = 0; bi < buildings.length; bi++) {
    const b = buildings[bi];
    const outer = pairs(b.p), holes = (b.holes || []).map(pairs);
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const [x, z] of outer) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const o = { outer, holes, x0, z0, x1, z1, h: b.h || 0 };
    bl.push(o);
    for (let ix = Math.floor(x0 / BC); ix <= Math.floor(x1 / BC); ix++) {
      for (let iz = Math.floor(z0 / BC); iz <= Math.floor(z1 / BC); iz++) {
        const k = cellKey(ix, iz);
        let a = bgrid.get(k);
        if (!a) bgrid.set(k, a = []);
        a.push(o);
      }
    }
    if (BUD && (bi & 63) === 63 && BUD.over()) yield;
  }
  let wallQueryId = 0;
  function bAt(x, z) {
    const a = bgrid.get(cellKey(Math.floor(x / BC), Math.floor(z / BC)));
    if (!a) return null;
    for (const o of a) {
      if (x < o.x0 || x > o.x1 || z < o.z0 || z > o.z1) continue;
      if (inPoly(o.outer, x, z)) {
        let hole = false;
        for (const h of o.holes) if (inPoly(h, x, z)) { hole = true; break; }
        if (!hole) return o;
      }
    }
    return null;
  }
  const inB = (x, z) => bAt(x, z) !== null;
  function nearWall(x, z, maxd) {
    if (wallQueryId >= Number.MAX_SAFE_INTEGER) {
      for (const building of bl) building.queryId = 0;
      wallQueryId = 0;
    }
    const queryId = ++wallQueryId;
    let best = null;
    const i0 = Math.floor((x - maxd) / BC), i1 = Math.floor((x + maxd) / BC);
    const j0 = Math.floor((z - maxd) / BC), j1 = Math.floor((z + maxd) / BC);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const a = bgrid.get(cellKey(i, j));
        if (!a) continue;
        for (const o of a) {
          if (o.queryId === queryId) continue;
          o.queryId = queryId;
          if (x < o.x0 - maxd || x > o.x1 + maxd || z < o.z0 - maxd || z > o.z1 + maxd) continue;
          const ring = o.outer;
          for (let q = 0; q < ring.length; q++) {
            const A = ring[q], B = ring[(q + 1) % ring.length];
            const dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz;
            if (l2 < 0.01) continue;
            const t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / l2));
            const px = A[0] + dx * t, pz = A[1] + dz * t, d = hyp2(x - px, z - pz);
            if (d < maxd && (!best || d < best.d)) {
              const l = Math.sqrt(l2);
              let nx = dz / l, nz = -dx / l;
              if (inB(px + nx * 0.4, pz + nz * 0.4)) { nx = -nx; nz = -nz; }
              best = { d, px, pz, nx, nz };
            }
          }
        }
      }
    }
    return best;
  }
  return { bl, inB, bAt, nearWall };
}
