// Tile survey shared by the wall and balcony passes. Keep only indices
// across the worker boundary: neighbour identity uses the live survey objects.
const BC = 30, RC = 24;
const pairs = flat => { const out = []; for (let i = 0; i < flat.length; i += 2) out.push([flat[i], flat[i + 1]]); return out; };
const signedArea = pts => { let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function inPoly(pts, x, z) {
  let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const p = pts[i], q = pts[j], xi = p[0], zi = p[1], xj = q[0], zj = q[1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }

function nearestStreet(rgrid) {
  // distance from the carriageway edge to the nearest street, and that street
  const roadNear = (x, z) => {
    const l = rgrid.get(Math.floor(x / RC) * 100003 + Math.floor(z / RC)); let best = 1e9, br = -1;
    if (!l) return { d: best, road: br };
    for (const s of l) {
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L2 = dx * dx + dz * dz;
      let t = L2 > 0 ? ((x - s.x1) * dx + (z - s.z1) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - s.x1 - dx * t, z - s.z1 - dz * t) - s.hw;
      if (d < best) { best = d; br = s.road; }
    }
    return { d: best, road: br };
  };
  return roadNear;
}

export function* planBuildings(data, skip, sliceOver) {
  const bgrid = new Map(), binfo = [];
  for (let i = 0; i < data.buildings.length; i++) {
    const b = data.buildings[i], pts = pairs(b.p); let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    binfo.push({ pts, x0, z0, x1, z1 });
    for (let cx = Math.floor(x0 / BC); cx <= Math.floor(x1 / BC); cx++) for (let cz = Math.floor(z0 / BC); cz <= Math.floor(z1 / BC); cz++) {
      const k = cx * 100003 + cz; let l = bgrid.get(k); if (!l) bgrid.set(k, l = []); l.push(i);
    }
    if (sliceOver()) yield;
  }
  const rgrid = new Map();
  for (let j=0; j<data.roads.length; j++) {
    const r = data.roads[j];
    if (r.k === 'pier' || r.k === 'cycleway' || r.k === 'path') continue;
    const p = r.p, hw = r.w / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const s = { x1: p[i], z1: p[i + 1], x2: p[i + 2], z2: p[i + 3], hw, road:j };
      const x0 = Math.min(s.x1, s.x2) - hw - 6, x1 = Math.max(s.x1, s.x2) + hw + 6, z0 = Math.min(s.z1, s.z2) - hw - 6, z1 = Math.max(s.z1, s.z2) + hw + 6;
      for (let cx = Math.floor(x0 / RC); cx <= Math.floor(x1 / RC); cx++) for (let cz = Math.floor(z0 / RC); cz <= Math.floor(z1 / RC); cz++) {
        const k = cx * 100003 + cz; let l = rgrid.get(k); if (!l) rgrid.set(k, l = []); l.push(s);
      }
    }
    if (sliceOver()) yield;
  }
  const roadNear = nearestStreet(rgrid);
  // Buildings whose footprint lies inside another building of about the same height (duplicate OSM outlines): drawing both
  // gives coplanar walls and roofs that z-fight, so the smaller one is dropped.
  const dupIds = new Set();
  const fronts = new Float64Array(data.buildings.length * 5);
  for (let i=0; i<data.buildings.length; i++) {
    const A = data.buildings[i];
    const q = binfo[i], ring = q.pts; let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
    const at = i*5;
    fronts[at] = cx; fronts[at+1] = cz;
    fronts[at+2] = Math.abs(signedArea(ring));
    let distance = 1e9, road = -1;
    for (const p of ring) {
      const q = roadNear(p[0], p[1]);
      if (q.d < distance) { distance = q.d; road = q.road; }
    }
    fronts[at+3] = distance; fronts[at+4] = road;
    const seen = new Set(), areaA = fronts[at+2], hA = A.r !== undefined ? A.r : A.h;
    for (let gx = Math.floor(q.x0 / BC); gx <= Math.floor(q.x1 / BC); gx++) for (let gz = Math.floor(q.z0 / BC); gz <= Math.floor(q.z1 / BC); gz++) for (const j of bgrid.get(gx * 100003 + gz) || []) {
      if (j === i || seen.has(j)) continue; seen.add(j);
      const Bq = data.buildings[j], rb = binfo[j], nhA = A.holes ? A.holes.length : 0, nhB = Bq.holes ? Bq.holes.length : 0;
      // B's roof is its main roof, or the roof of one of its height parts. An apartment block mapped whole on top of the old Comune outlines of its wings (via Uditore at via Leonardo da Vinci) has main roof 84.5 m,
      // while a wing stands at 93.6 m under a part at 93.5 m: that is not a duplicate of the main roof, so both were drawn and every wall of the wing z-fought with the part's. A roof within 2 m of either makes A a copy.
      const hB = Bq.r !== undefined ? Bq.r : Bq.h; let sameRoof = Math.abs(hA - hB) <= 2;
      if (!sameRoof && Bq.parts) for (const [pp, ph] of Bq.parts) {   // a wing that spans two parts (the unit's own roof matches only one of them) counts when any of its corners stands in a part at its roof
        if (Math.abs(hA - ph) > 2) continue;
        const pr = []; for (let k = 0; k + 1 < pp.length; k += 2) pr.push([pp[k], pp[k + 1]]);
        if (inPoly(pr, cx, cz) || ring.some(p => inPoly(pr, cx + (p[0] - cx) * 0.9, cz + (p[1] - cz) * 0.9))) { sameRoof = true; break; }
      }
      if (!sameRoof) continue;
      const areaB = Math.abs(signedArea(rb.pts));
      if (nhA || nhB) {   // a building mapped twice, once as a way and once as a multipolygon with its courtyard (Palazzo Sambuca on Piazza Magione, Palermo Centrale: 32 in the city): the two copies z-fought, balconies doubled. Same outline: the one with the courtyard stays
        if (Math.abs(areaA - areaB) > 0.05 * Math.max(areaA, areaB)) continue;
        if (!(skip && skip.has(Bq.id)) && (nhA > nhB || (nhA === nhB && i < j))) continue;   // the copy of a building a landmark model stands in for goes too (r4781649 under the Palazzo Sambuca model)
      } else if (!(skip && skip.has(Bq.id)) && (areaA > areaB || (areaA === areaB && i < j))) continue;
      if (!inPoly(rb.pts, cx, cz)) continue;
      let inside = 0; for (const p of ring) if (inPoly(rb.pts, cx + (p[0] - cx) * 0.9, cz + (p[1] - cz) * 0.9)) inside++;
      if (inside >= ring.length * 0.85) { dupIds.add(A.id); break; }
    }
    if (sliceOver()) yield;
  }
  const bounds = new Float64Array(binfo.length * 4);
  for (let i=0; i<binfo.length; i++) {
    const q=binfo[i], k=i*4;
    bounds[k]=q.x0; bounds[k+1]=q.z0; bounds[k+2]=q.x1; bounds[k+3]=q.z1;
  }
  return { bgrid, bounds, rgrid, dupIds, fronts };
}

// Classify ordinary exterior edges while the worker still has the parcel
// and street grids. A byte per edge covers both the base and detail pass.
// The main thread handles smoothed outlines, split solids, and courtyards.
function surveyEdges(data, plan) {
  const { inBuilding, roadNear } = bindPlan(data, plan, inPoly);
  const offsets = new Uint32Array(data.buildings.length);
  let count = 0;
  for (let i=0; i<offsets.length; i++) {
    offsets[i] = count;
    count += data.buildings[i].p.length / 2;
  }
  const kinds = new Uint8Array(count);
  for (let i=0; i<offsets.length; i++) {
    const points = pairs(data.buildings[i].p);
    if (signedArea(points) < 0) points.reverse();
    for (let j=0; j<points.length; j++) {
      const a = points[j], b = points[(j+1)%points.length];
      const dx = b[0]-a[0], dz = b[1]-a[1], len = Math.hypot(dx,dz);
      if (len < .05) continue;
      const nx = dz/len, nz = -dx/len, x = (a[0]+b[0])/2, z = (a[1]+b[1])/2;
      const shared = inBuilding(x+nx*.6,z+nz*.6) || inBuilding(x+nx*1.3,z+nz*1.3);
      kinds[offsets[i]+j] = shared ? 1 : roadNear(x+nx*2.2,z+nz*2.2).d < 3.2 ? 2 : 3;
    }
  }
  return { offsets, kinds };
}

export function buildingPlanTask(data) {
  const value = planBuildings(data, data.skip, () => false).next().value;
  value.edges = surveyEdges(data, value);
  return { value, transfer:[value.fronts.buffer, value.bounds.buffer,
    value.edges.offsets.buffer, value.edges.kinds.buffer] };
}

export function bindPlan(data, { bgrid, bounds, rgrid, dupIds, fronts, edges }, contains) {
  const rings = [];
  const whoAt = (x, z, self) => {
    const l = bgrid.get(Math.floor(x / BC) * 100003 + Math.floor(z / BC));
    if (l) for (const i of l) {
      const b=data.buildings[i], k=4*i;
      if (b !== self && x >= bounds[k] && z >= bounds[k+1] && x <= bounds[k+2] && z <= bounds[k+3] &&
          contains(rings[i] ||= pairs(b.p), x, z)) return b;
    }
    return null;
  };
  const inBuilding = (x,z,self) => whoAt(x,z,self) !== null;
  return { whoAt, inBuilding, roadNear:nearestStreet(rgrid), dupIds, fronts, edges };
}
