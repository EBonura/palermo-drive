// Where the mapped walls of a tile really stand, before src/walls/fence-walls.js finishes them. Most walls come from the Regione Siciliana CTR survey (tools/fences.py), which
// draws every "muro divisorio" as a line with no height; tools/fences.py gave each one 1.8 to 2.6 m. That is right for the wall round a yard, and wrong for most of what
// the survey draws inside a public space: in Piazza Magione (photos: Commons "Piazza magione Palermo.jpg", "Piazza Magione.jpg") the survey's walls are the tufa kerbs of
// the raised lawn beds, knee high, and the game stood them up as 2.5 m walls across the lawn. Three rules, on the mapped walls only (kinds w and d; fences, rails,
// retaining and city walls are left alone):
//   * a bed or parterre border: a wall that stands in a piazza, a park or a lawn (open ground on both sides of most of it: a square's paving, a lawn, a park, a pitch;
//     a street's pavement is not, so a garden wall at the back of one stays), or a closed ring
//     round no building whose middle is such ground, becomes a low stone kerb, 0.4 to 0.65 m, that breaks as a low wall does;
//   * a wall standing in the middle of a pavement (pavement on both sides for most of its length) is the survey's line drawn a few metres off: it is left out;
//   * a short stub (under 5 m) that touches nothing (no building, no other wall at either end) is what is left of a line cut by a building or a street: it is left out,
//     as is a wall standing in water.
// Nothing is added or moved, so nothing new can land in the sea. ?wallplace=off draws the walls as mapped.
const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('wallplace') === 'off';
const OPEN = new Set(['plaza']);   // a mapped square; parks, lawns and pitches come in through the street layers below (tile.streets green and paving: public ground), not the land cover, which takes in private gardens and villa grounds
const STEP = 2, SIDE = 1.6, STUB = 5, TOUCH = 1.5, RING = 1.5, RING_MAX = 6000, BED_MAX = 120;   // BED_MAX: a bed's side is shorter than this (a longer line through open ground is a boundary)
const hh = Math.hypot;
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };

function inRing(r, x, z) {
  let c = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], zi = r[i + 1], xj = r[j], zj = r[j + 1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// a list of polygons, each a flat ring or [outer, hole, ...], with a bounding box each, and a point test
function polySet(list) {
  const out = [];
  for (const q of list || []) {
    const rings = Array.isArray(q[0]) ? q : [q]; const o = rings[0]; if (!o || o.length < 6) continue;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < o.length; i += 2) { x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]); z0 = Math.min(z0, o[i + 1]); z1 = Math.max(z1, o[i + 1]); }
    out.push({ rings, x0, z0, x1, z1 });
  }
  return out;
}
const inSet = (S, x, z) => S.some(s => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && inRing(s.rings[0], x, z) && !s.rings.slice(1).some(h => inRing(h, x, z)));
function resample(p, step) {
  const out = [[p[0], p[1]]];
  for (let k = 2; k < p.length; k += 2) {
    const ax = p[k - 2], az = p[k - 1], bx = p[k], bz = p[k + 1], n = Math.max(1, Math.round(hh(bx - ax, bz - az) / step));
    for (let i = 1; i <= n; i++) out.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
  }
  return out;
}
function length(p) { let l = 0; for (let k = 2; k < p.length; k += 2) l += hh(p[k] - p[k - 2], p[k + 1] - p[k - 1]); return l; }
function segDist(x, z, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); return hh(x - ax - dx * t, z - az - dz * t); }
function nearLine(p, x, z, d) { for (let k = 2; k < p.length; k += 2) if (segDist(x, z, p[k - 2], p[k - 1], p[k], p[k + 1]) < d) return true; return false; }

// list: the tile's fences [{k, h, s, p}]; ctx: the tile's data (buildings, areas, streets). Returns the list with the walls placed (the same list when nothing changes).
// The walls are placed for two callers of the same tile (the fences, src/walls/fences.js, and the props' weeds and grime, src/props/props.js), each with a list of the same records: the second asks for what the first made.
// It is a generator for the streamer (over() says the slice is spent: it yields between two walls; one tile took 170 ms in one go at a 4x CPU slowdown); placeWalls drains it.
const made = new WeakMap();   // ctx > [{ list: the input records, out: the result }]: both callers' lists (the fences' may have walls cleared by a landmark, the props' is the tile's own)
// Baked (tools/bake/walls.mjs -> assets/world/walls.json, made again by every build): the rules read only the tile's own data, so the verdict on each of a tile's
// mapped records is worked out once, one letter a record in the tile's order ('.' stands as mapped, 'x' left out, 'b' a bed's kerb). It is used when the list is the
// tile's own (a landmark that clears walls, or a wall known not to be there, changes the stubs' neighbours: those tiles are placed live), the bake has this
// WALL_PLACE_VERSION (bump it with any change to the rules) and the tile has the size it had then (world/manifest.json).
export const WALL_PLACE_VERSION = 2;
const WB = { tiles: null, manifest: null, used: 0, live: 0 };
export function setWallBake(json, manifest) { if (json && json.v === WALL_PLACE_VERSION && json.tiles) { WB.tiles = json.tiles; WB.manifest = manifest; } }
export const wallBakeStats = () => ({ used: WB.used, live: WB.live });
const tileId = k => typeof k === 'number' ? `${Math.floor(k / 1000) - 200}_${k % 1000 - 200}` : k;   // the streamer's key (src/city/world.js nk) or "i_j"
function bakedVerdicts(tk, list, ctx) {
  const e = WB.tiles && tk != null ? WB.tiles[tileId(tk)] : undefined, own = ctx.fences;
  if (!e || !own || list.length !== own.length || typeof e.w !== 'string' || e.w.length !== own.length) return null;
  for (let i = 0; i < list.length; i++) if (list[i] !== own[i]) return null;
  const M = WB.manifest?.(); if (!M || M.tiles?.[tileId(tk)]?.bytes !== e.n) return null;
  return e.w;
}
// the verdicts of a whole list (the bake): one letter a record
export function wallVerdicts(list, ctx) {
  const out = placeWalls(list, ctx), w = [];
  if (out === list) return '.'.repeat(list.length);
  let j = 0;
  for (const r of list) { const o = out[j]; if (o === r) { w.push('.'); j++; } else if (o && o.bed && o.p === r.p) { w.push('b'); j++; } else w.push('x'); }
  return w.join('');
}
const bedOf = r => { const p = r.p, u = hash(Math.round(p[0] / 40), Math.round(p[1] / 40));   // the beds of one square alike
  return { ...r, k: 'k', bk: 'w', bed: 1, h: Math.min(r.h, Math.round((0.4 + 0.25 * u) * 100) / 100) }; };   // tufa kerb of the bed, breaks as a low wall (src/walls/fences.js breakSpeed 'w' under 1.6 m)
export function placeWalls(list, ctx, stats) {
  const g = placeWallsIter(list, ctx, stats, null); let r;
  while (!(r = g.next()).done);
  return r.value;
}
// tk: the tile's key, for the baked verdicts (left out, the walls are placed live)
export function* placeWallsIter(list, ctx, stats, over, tk) {
  if (OFF || !list || !list.length || !ctx) return list;
  const ms = !stats && made.get(ctx), m = ms && ms.find(e => e.list.length === list.length && e.list.every((r, i) => r === list[i]));
  if (m) return m.out === m.list ? list : m.out;
  const keep = (l, out) => { const a = made.get(ctx) || []; a.unshift({ list: l.slice(), out }); a.length = Math.min(a.length, 2); made.set(ctx, a); };
  const w = !stats && bakedVerdicts(tk, list, ctx);
  if (w) {
    WB.used++;
    const res = w.includes('x') || w.includes('b') ? list.flatMap((r, i) => w[i] === '.' ? [r] : w[i] === 'b' ? [bedOf(r)] : []) : list;
    keep(list, res);
    return res;
  }
  if (!stats) WB.live++;
  const st = ctx.streets || {};
  const open = polySet([...(ctx.areas || []).filter(a => OPEN.has(a.k)).map(a => a.p), ...(st.green || []), ...(st.paving || [])]);   // squares and pedestrian ground (paving), lawns and planting (green)
  // Require both the asphalt polygon and a surface street centreline.
  // Service yards, medians, decks and tunnels alone are insufficient.
  const asphalt = polySet(st.asphalt || []);
  const streets = (ctx.roads || []).filter(r => r.p && !r.br && !r.tn &&
    ['residential','living_street','unclassified','tertiary','secondary','primary'].includes(r.k));
  const water = polySet([...(ctx.areas || []).filter(a => a.k === 'water').map(a => a.p), ...(st.water || [])]);
  const pave = polySet(st.raised || []);   // the pavements along the streets (a garden wall at the back of one stays a wall: the pavement is not open ground)
  const blds = polySet((ctx.buildings || []).map(b => b.p));
  const built = (x, z) => inSet(blds, x, z);
  const nearBuilt = (x, z, d) => blds.some(s => x >= s.x0 - d && x <= s.x1 + d && z >= s.z0 - d && z <= s.z1 + d && (inRing(s.rings[0], x, z) || nearLine(s.rings[0].concat(s.rings[0].slice(0, 2)), x, z, d)));
  const touches = (r, x, z) => nearBuilt(x, z, TOUCH) || list.some(o => o !== r && o.p && nearLine(o.p, x, z, TOUCH));
  const out = []; let changed = false;
  for (const r of list) {
    if (over && over()) yield;
    if ((r.k !== 'w' && r.k !== 'd') || r.fence || !r.p || r.p.length < 4) { out.push(r); continue; }
    const p = r.p, n = p.length, L = length(p);
    const pts = resample(p, STEP), m = pts.length - 1;
    let pub = 0, pav = 0, wet = 0, road = 0, seen = 0;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = hh(dx, dz);
      if (!l) continue;
      const nx = -dz / l * SIDE, nz = dx / l * SIDE, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
      // Vote by length, independent of the density of survey vertices.
      seen += l;
      if (inSet(water, x, z)) { wet += l; continue; }
      const lx = x + nx, lz = z + nz, rx = x - nx, rz = z - nz;
      if (built(lx, lz) || built(rx, rz)) continue;
      if (inSet(asphalt, x, z) && inSet(asphalt, lx, lz) && inSet(asphalt, rx, rz) &&
          streets.some(s => nearLine(s.p, x, z, Math.min(1.5, (s.cw || s.w || 6) / 4)))) {
        road += l;
        continue;
      }
      const oL = inSet(open, lx, lz), oR = inSet(open, rx, rz);
      if (oL && oR) pub += l;
      else if (!oL && !oR && inSet(pave, lx, lz) && inSet(pave, rx, rz)) pav += l;
    }
    if (!seen) { out.push(r); continue; }
    // a closed ring round no building, its middle on open public ground: a bed's border
    const closed = n >= 8 && hh(p[0] - p[n - 2], p[1] - p[n - 1]) < RING;
    let bed = pub / seen >= (L <= BED_MAX ? 0.5 : 0.8);   // a long line counts only when nearly all of it stands in open ground
    if (closed) {
      let A = 0, cx = 0, cz = 0; for (let k = 0; k < n; k += 2) { const j = (k + 2) % n, c = p[k] * p[j + 1] - p[j] * p[k + 1]; A += c; cx += (p[k] + p[j]) * c; cz += (p[k + 1] + p[j + 1]) * c; }
      A /= 2; if (Math.abs(A) > 1) { cx /= 6 * A; cz /= 6 * A; }
      const hasB = (ctx.buildings || []).some(b => { for (let k = 0; k < b.p.length; k += 2) if (inRing(p, b.p[k], b.p[k + 1])) return true; return false; });
      if (hasB) bed = false;
      else if (Math.abs(A) > 1 && Math.abs(A) < RING_MAX && inRing(p, cx, cz) && inSet(open, cx, cz)) bed = true;
    }
    let why = null;
    if (wet / seen > 0.5) why = 'water';
    else if (road / seen > .9) why = 'road';
    else if (bed) why = 'bed';
    else if (pav / seen > 0.6) why = 'pavement';
    else if (L < STUB && !touches(r, p[0], p[1]) && !touches(r, p[n - 2], p[n - 1])) why = 'stub';
    if (!why) { out.push(r); continue; }
    changed = true;
    if (stats) { stats[why] = (stats[why] || 0) + 1; stats[why + 'M'] = (stats[why + 'M'] || 0) + L; }
    if (why === 'bed') out.push(bedOf(r));
  }
  const res = changed ? out : list;
  if (!stats) keep(list, res);
  return res;
}
