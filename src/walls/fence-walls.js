// Road context can suggest materials for survey masonry of unknown height.
// Preserve fence geometry and low walls. Specific photographed stretches are
// applied separately in wall-looks.js. Heights outside the generated range
// are mapped values. Never raise an estimate or invent property entrances.
import { sliceOver } from '../core/slice.js';
import { histW } from '../roads/streets.js';
import { zoneAt } from '../city/districts.js';
import { STYLE_FIX } from '../city/height-fix-ovest.js';
import { indAt } from '../city/ind-zones.js';
import { inPoly, groundY } from '../core/core.js';
import { isFastRoad, fastParts } from '../roads/road-class.js';

const IND_NEAR = 40, NEAR = 8, VNEAR = 15, STEP = 3, FAST = 6, RAIL_NEAR = 6, EDGE = 3.5, DROP = 0.3;
const COUNTRY = new Set(['primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified']);   // the through roads of the countryside (residential lanes and tracks keep their walls)
const DRIVE = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service']);
const GREEN = new Set(['green', 'forest', 'orchard', 'olive', 'farm', 'cemetery', 'pitch']);
// The villa quarters (Partanna Mondello, Mondello, Valdesi, Addaura, Tommaso Natale). Mapillary (Via Mattei, Via Saline, Via Apollo, Viale Venere, Via Gallo, Via Addaura): the plot edge on the street is a stone or plaster
// plinth under a hedge, ivy or bougainvillea that makes it a green wall 2 to 2.6 m high, a plaster wall grown over with ivy, or a low stone wall with an iron railing and a hedge behind it; bare plaster, stone and railings are the minority.
const VILLA = new Set(['villini', 'tn', 'mondello', 'valdesi', 'lido']);   // (lido: the villa streets behind the Mondello beach, Via Gallo; its seafront walls stay parapets, seaside() below)
const villa = (x, z) => VILLA.has(zoneAt(x, z, '', 999));
const reach = (d, x, z) => d < NEAR || (d < VNEAR && villa(x, z));   // how far from the carriageway edge a wall is still the street's: 8 m, and in the villa quarters 15 m (the gardens there are deep, and the hedge is what stands on the street)
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const hh = Math.hypot;
function resample(p, step) { // flat polyline -> points about `step` apart, keeping the corners
  const out = [[p[0], p[1]]];
  for (let k = 2; k < p.length; k += 2) {
    const ax = p[k - 2], az = p[k - 1], bx = p[k], bz = p[k + 1], n = Math.max(1, Math.round(hh(bx - ax, bz - az) / step));
    for (let i = 1; i <= n; i++) out.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  }
  return out;
}
const C = 32;   // metres per cell of the grids below
const cell = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
function put(grid, x0, z0, x1, z1, v) {
  for (let i = Math.floor(Math.min(x0, x1) / C); i <= Math.floor(Math.max(x0, x1) / C); i++) for (let j = Math.floor(Math.min(z0, z1) / C); j <= Math.floor(Math.max(z0, z1) / C); j++) { const k = i * 100003 + j; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(v); }
}

// list: the tile's fences [{k, h, s, p}], roads (the tile's own plus the neighbours' pieces within 20 m of its edge, `er`), buildings and tram (its `r` rails): the tile's own. A fence within 7 m of a tram rail is the tram's railing and stays. rails: the guard rails the fast road rule made for this tile (src/roads/expressway.js).
// Returns the list with the roadside fences and walls re-read (it is the same list when nothing changes).
const canStyle = r => r.k === 'w' && r.h >= 1.8 && r.h <= 2.6 &&
  !r.look && !r.vh && !r.fence && r.p.length >= 4;
export function* roadsideWalls(list, roads, buildings, tram, areas, rails) {
  if (!list || !list.length || !roads || !roads.length) return list;
  if (!list.some(canStyle)) return list;
  const rg = new Map(), bg = new Map(), xg = new Map(), vg = new Map();   // vg: the decks of viaducts: ground under one is not the roadside of its road   // xg: the fast roads (src/roads/expressway.js): a fence beside one is the right-of-way fence, wire mesh, never a plastered wall
  for (const r of roads) {
    if (r.br && DRIVE.has(r.k) && r.p && r.p.length >= 4) for (let i = 0; i + 3 < r.p.length; i += 2) put(vg, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], (r.cw || r.w || 6) / 2 + 8]);
    if (!DRIVE.has(r.k) || r.tn || r.br || !r.p || r.p.length < 4) continue;   // (a viaduct is no street for the ground under it: a wall there was drawn across the view of the deck, nw24)
    const hw = (r.cw || r.w || 6) / 2, fast = isFastRoad(r);
    if (fast) { for (const [x0, z0, x1, z1, open] of fastParts(r)) put(open ? xg : rg, x0, z0, x1, z1, [x0, z0, x1, z1, hw]); }   // (a built-up stretch of a lane is a city street: its walls are finished as the street's)
    else for (let i = 0; i + 3 < r.p.length; i += 2) put(rg, r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], [r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3], hw, r.k]);
  }
  if (!rg.size && !xg.size) return list;
  for (const b of buildings || []) { // the outline of every building, a point every 6 m
    const p = b.p; for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, n = Math.max(1, Math.ceil(hh(p[j] - p[i], p[j + 1] - p[i + 1]) / 6));
      for (let q = 0; q < n; q++) { const x = p[i] + (p[j] - p[i]) * q / n, z = p[i + 1] + (p[j + 1] - p[i + 1]) * q / n; put(bg, x, z, x, z, [x, z]); }
    }
  }
  const ig = new Map();   // the outlines of the sheds and retail boxes (a point every 8 m): the plots of the industrial zones
  for (const b of buildings || []) {
    const sf = STYLE_FIX[b.id]; if (sf !== 'ind' && sf !== 'ret' && !/industrial|warehouse|factory|retail|commercial/.test(b.t || '')) continue;
    const p = b.p; for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, n = Math.max(1, Math.ceil(hh(p[j] - p[i], p[j + 1] - p[i + 1]) / 8)); for (let q = 0; q < n; q++) { const x = p[i] + (p[j] - p[i]) * q / n, z = p[i + 1] + (p[j + 1] - p[i + 1]) * q / n; put(ig, x, z, x, z, [x, z]); } }
  }
  const veg = (areas || []).filter(a => GREEN.has(a.k) && a.p && a.p.length >= 6).map(a => { const pts = []; for (let i = 0; i < a.p.length; i += 2) pts.push([a.p[i], a.p[i + 1]]); return pts; });   // land cover that is green or open
  const rg2 = new Map();   // the rails already there: the rule's rails of this tile
  for (const q of rails || []) for (let i = 0; i + 1 < q.p.length; i += 2) put(rg2, q.p[i], q.p[i + 1], q.p[i], q.p[i + 1], [q.p[i], q.p[i + 1]]);
  const railNear = (x, z, d) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = rg2.get((Math.floor(x / C) + i) * 100003 + Math.floor(z / C) + j); if (a) for (const q of a) if (hh(x - q[0], z - q[1]) < d) return true; }
    return false;
  };
  const tg = new Map();
  for (const r of (tram && tram.r) || []) for (let i = 0; i + 3 < r.p.length; i += 2) { const n = Math.max(1, Math.ceil(hh(r.p[i + 2] - r.p[i], r.p[i + 3] - r.p[i + 1]) / 4)); for (let q = 0; q <= n; q++) { const x = r.p[i] + (r.p[i + 2] - r.p[i]) * q / n, z = r.p[i + 1] + (r.p[i + 3] - r.p[i + 1]) * q / n; put(tg, x, z, x, z, [x, z]); } }
  const tramNear = (x, z) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = tg.get((Math.floor(x / C) + i) * 100003 + Math.floor(z / C) + j); if (a) for (const q of a) if (hh(x - q[0], z - q[1]) < 7) return true; }
    return false;
  };
  const gap = (x, z, g = rg) => { // metres from the edge of the nearest carriageway
    let best = 1e9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = g.get((Math.floor(x / C) + i) * 100003 + Math.floor(z / C) + j); if (!a) continue;
      for (const s of a) {
        const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2));
        const d = hh(x - s[0] - dx * t, z - s[1] - dz * t) - s[4]; if (d < best) best = d;
      }
    }
    return best;
  };
  const nearest = (x, z) => { // the nearest carriageway of a street (not a fast road): {d: metres from its edge, x, z: the closest point of its centre line, hw, k: its class}
    let best = null;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = rg.get((Math.floor(x / C) + i) * 100003 + Math.floor(z / C) + j); if (!a) continue;
      for (const s of a) {
        const dx = s[2] - s[0], dz = s[3] - s[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l2)), cx = s[0] + dx * t, cz = s[1] + dz * t;
        const d = hh(x - cx, z - cz) - s[4]; if (!best || d < best.d) best = { d, x: cx, z: cz, hw: s[4], k: s[5] };
      }
    }
    return best;
  };
  const underDeck = (x, z) => vg.size > 0 && gap(x, z, vg) < 0;   // inside the footprint of a viaduct deck (and 8 m round it): the fences there stay as mapped
  const bld = (x, z) => { // metres to the nearest building outline (up to 32)
    let best = 32;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const a = bg.get((Math.floor(x / C) + i) * 100003 + Math.floor(z / C) + j); if (!a) continue;
      for (const q of a) { const d = hh(x - q[0], z - q[1]); if (d < best) best = d; }
    }
    return best;
  };
  const indNear = (x, z) => {
    if (!ig.size) return false;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = ig.get((Math.floor(x / C) + i) * 100003 + Math.floor(z / C) + j); if (a) for (const q of a) if (hh(x - q[0], z - q[1]) < IND_NEAR) return true; }
    return false;
  };
  const out = []; let changed = false;
  const flat = pts => { const f = []; for (const q of pts) f.push(Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10); return f; };
  for (const r of list) {
    if (sliceOver()) yield;
    if (canStyle(r)) { const o = mapped(r); if (o) { out.push(...o); changed = true; } else out.push(r); continue; }
    out.push(r);
  }
  return changed ? out : list;

  // a mapped wall (kind w) beside a road: runs of it beside a fast road (a rail, or nothing where a rail stands), runs beside a street (finished by what stands round it, stretch by stretch), and the rest as mapped.
  // Returns the new pieces, or null when none of it is within reach of a road.
  function mapped(r) {
    const pts = resample(r.p, STEP), n = pts.length - 1, cls = [];   // 0 as mapped, 1 beside a fast road, 2 beside a street
    for (let k = 0; k < n; k++) {
      const a = pts[k], b = pts[k + 1], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      if (underDeck(mx, mz)) cls.push(0);
      else if (xg.size && Math.min(gap(a[0], a[1], xg), gap(b[0], b[1], xg), gap(mx, mz, xg)) < FAST) cls.push(1);
      else if (rg.size && reach(Math.min(gap(a[0], a[1]), gap(b[0], b[1]), gap(mx, mz)), mx, mz) && !tramNear(mx, mz)) cls.push(2);
      else cls.push(0);
    }
    if (!cls.some(Boolean)) return null;
    const res = [];
    for (let i = 0; i < n;) {
      let j = i; while (j + 1 < n && cls[j + 1] === cls[i]) j++;
      const run = pts.slice(i, j + 2), c = cls[i]; i = j + 1;
      if (c === 0 || run.length < 2) { res.push({ ...r, p: flat(run) }); continue; }
      if (c === 1) { res.push(...railRun(run)); continue; }
      let a = 0;   // a street: stretches of one property, 22 to 60 m
      while (a < run.length - 1) {
        let len = 0, b = a; const want = 22 + 38 * hash(run[a][0] * 0.37, run[a][1] * 0.61);
        while (b + 1 < run.length && len < want) { len += hh(run[b + 1][0] - run[b][0], run[b + 1][1] - run[b][1]); b++; }
        if (run.length - 1 - b < 3) b = run.length - 1;
        for (const part of wallStretch(run.slice(a, b + 1), len, r)) {
          const allowance = r.h - (part.rail?.h || 0);
          res.push(part.h <= allowance ? part : { ...part, h: allowance });
        }
        a = b;
      }
    }
    return res;
  }
  // beside a fast road: a piece of 3 m with a rail of the rule near it is dropped (the rail is there already), any other becomes a single W-beam
  function railRun(run) {
    const res = []; let cur = null;
    for (let k = 0; k + 1 < run.length; k++) {
      const a = run[k], b = run[k + 1], has = railNear((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, RAIL_NEAR);
      if (has) { cur = null; continue; }
      if (!cur) { cur = [a]; res.push({ k: 'g', h: 0.8, s: 3, p: [] , pts: cur }); }
      cur.push(b);
    }
    for (const q of res) { q.p = flat(q.pts); delete q.pts; }
    return res.filter(q => q.p.length >= 6);
  }
  // open water within 70 m on either side of the stretch, on low ground (the ground height is 0 or below at sea: asked of the tile's own grid, so a neighbour that has not streamed in may hide it, which leaves the wall as a street wall)
  function seaside(pts) {
    const m = pts[pts.length >> 1], e = pts[pts.length - 1], dx = e[0] - pts[0][0], dz = e[1] - pts[0][1], l = hh(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    if (groundY(m[0], m[1]) > 9) return false;
    for (const d of [25, 45, 70]) if (groundY(m[0] + nx * d, m[1] + nz * d) < 0.3 || groundY(m[0] - nx * d, m[1] - nz * d) < 0.3) return true;
    return false;
  }
  // a mapped wall that lines the asphalt of a country road (unclassified and up, not a fast road: those have their own rule) where the ground beyond it falls away from the road:
  // in the photos that edge is the road's steel guard rail with scrub behind it (zw23, and the rails of zw02, zw03, zw07, zw08), the CTR's wall line being the top of the fill.
  // Where the ground beyond rises (a cut) or stays level the wall stays a wall. Asked only of open ground (nothing built within 14 m) outside the old town.
  // open: most of the stretch has nothing built within 14 m of it. (It was its middle and both ends: a 60 m wall along a garden whose far end touched the corner of a block
  // counted as the block's frontage and stood 2 m tall all the way, nw02.)
  function isOpen(pts) {
    if (bld(pts[pts.length >> 1][0], pts[pts.length >> 1][1]) <= 14) return false;
    let near = 0; const most = pts.length * 0.35;
    for (const q of pts) if (bld(q[0], q[1]) <= 14 && ++near >= most) return false;   // (a street of houses stops at the first few points)
    return true;
  }
  function countryEdge(pts) {
    let fall = 0, n = 0;
    for (const q of [pts[0], pts[pts.length >> 1], pts[pts.length - 1]]) {
      const c = nearest(q[0], q[1]);
      if (!c || !COUNTRY.has(c.k) || c.d > EDGE) return false;   // every part of the stretch hugs the asphalt of a country road
      const dx = q[0] - c.x, dz = q[1] - c.z, l = hh(dx, dz); if (l < 0.5) return false;
      const ux = dx / l, uz = dz / l, ey = groundY(c.x + ux * c.hw, c.z + uz * c.hw);   // the ground at the asphalt edge, and 8 m beyond the wall
      fall += ey - groundY(q[0] + ux * 8, q[1] + uz * 8); n++;
    }
    return fall / n > DROP;
  }
  function wallStretch(pts, len, r) {
    const m = pts[pts.length >> 1], x = m[0], z = m[1], u = hash(pts[0][0], pts[0][1]), v = hash(pts[0][1] * 1.3, pts[0][0] * 0.7), w = hash(x * 0.19, z * 0.83), p = flat(pts);
    const open = isOpen(pts);
    const gy = groundY(x, z), old = histW(x, z) > 0.5;
    let green = false;
    if (veg.length) { const e = pts[pts.length - 1], dx = e[0] - pts[0][0], dz = e[1] - pts[0][1], l = hh(dx, dz) || 1, nx = -dz / l * 5, nz = dx / l * 5; green = veg.some(a => inPoly(a, x + nx, z + nz) || inPoly(a, x - nx, z - nz)); }
    const o = { p, bk: 'w' }, H = (a, b) => Math.round((a + (b - a) * w) * 10) / 10;
    const piece = (k, h, extra) => ({ ...o, k, h, ...extra });
    if (!old && seaside(pts)) {   // a parapet over the water
      if (u < 0.45) return [piece('n', H(0.8, 1.1), { rail: { s: 0, h: H(0.95, 1.2) } })];
      if (u < 0.75) return [piece('s', H(0.7, 1.0))];
      return [{ k: 'f', s: 0, h: H(1.0, 1.2), p }];
    }
    if (!old && open && countryEdge(pts)) return [{ k: 'g', h: 0.8, s: 3, p }];   // the road's guard rail on its downhill side (zw23)
    if (!old && (indAt(x, z) || indNear(x, z))) return industrial(piece, u, H);
    if (!old && villa(x, z)) return villaWall(piece, u, H);
    const hill = gy > 90, rural = !old && (hill || open || green) && histW(x, z) < 0.5;
    if (rural) {   // hill villages and the countryside: stone first, much of it old and grown over (zw22)
      if (open && !hill) {   // open lowland: field and garden walls along the road, knee to waist high (nw02)
        if (u < 0.3) return [piece('s', H(0.8, 1.2))];
        if (u < 0.4) return [piece('o', H(0.8, 1.2))];
        if (u < 0.54) return [piece('d', H(0.7, 1.1))];
        if (u < 0.66) return [piece('n', H(0.9, 1.4))];
        if (u < 0.72) return [piece('m', H(0.9, 1.4))];
        if (u < 0.8) return [piece('q', H(1.0, 1.4))];
        return [piece('n', H(0.4, 0.8), { rail: { s: 2, h: H(1.1, 1.5) } })];   // mesh over a low wall
      }
      // high ground and green land: old lanes, half the walls grown over with moss, ivy and weeds, and now and then a garden hedge with the chain-link of the plot showing over it (zw22)
      if (u < 0.3) return [piece('o', H(1.0, hill ? 1.9 : 1.5))];
      if (u < 0.5) return [piece('m', H(1.3, 2.1))];
      if (u < 0.6) return [piece('s', H(1.0, hill ? 1.9 : 1.5))];
      if (u < 0.7) return [piece('d', H(0.9, 1.4))];
      if (u < 0.8) return [piece('h', H(1.4, 1.9), { bk: 'h', rail: { s: 2, h: H(0.5, 0.8) } })];
      if (u < 0.86) return [piece('n', H(1.3, 1.9))];
      if (u < 0.92) return [piece('q', H(1.6, 2.0))];
      return [piece('n', H(0.4, 0.8), { rail: { s: 2, h: H(1.1, 1.5) } })];
    }
    if (old) return [{ ...r, p }];   // the old town keeps its mapped walls
    // a town: lime wash with and without the fallen patch, worn plaster, rubble, block, a low wall with a railing
    if (u < 0.3) return [piece('n', H(1.5, 2.1))];
    if (u < 0.45) return [piece('w', H(1.5, 2.1))];
    if (u < 0.55) return [piece(len >= 12 && v < 0.6 ? 'x' : 'n', H(1.5, 2.0))];
    if (u < 0.7) return [piece('q', H(1.6, 2.1))];
    if (u < 0.85) return [piece('s', H(1.1, 1.9))];
    return [piece('n', H(0.6, 1.1), { rail: { s: 0, h: H(0.9, 1.2) } })];
  }


  // Industrial cladding stays continuous up to the mapped openings.
  function industrial(piece, u, H) {
    return [piece(u < .6 ? 'q' : 'n', H(2, 2.6))];
  }

  // u picks the kind of wall: a hedge over a stone plinth (the layer v, the commonest), plaster or old render grown over with ivy, a low stone wall under an iron railing, plain lime wash, rough stone
  function villaWall(piece, f, H) {   // f in 0..1: about 82% hedge (on a pale stone plinth or a cream plaster one), the rest ivied render and rubble, a low plastered wall under an iron railing, lime wash
    if (f < 0.46) return [piece('v', H(1.9, 2.4))];
    if (f < 0.82) return [piece('u', H(1.8, 2.3))];
    if (f < 0.87) return [piece('m', H(1.8, 2.5))];
    if (f < 0.91) return [piece('o', H(1.2, 2.0))];
    if (f < 0.97) return [piece('n', H(0.7, 1.0), { rail: { s: 0, h: H(1.0, 1.3) } })];
    return [piece('n', H(1.8, 2.4))];
  }

}
