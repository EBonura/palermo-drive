// node tools/check-building-heights.mjs [out.json]
// City-wide check for buildings far lower than the ones around them (players, 8-9 Dec 2026: piazza Tosti, a 14-storey block by the stadium). Reads world/tiles, applies the
// district storeys as the game does (src/city/districts.js), and flags a building of at least 150 m2 within 14 m of a road whose height is under 45 % of the median of its
// neighbours within 45 m (at least 5 of them, median at least 18 m) and at least 12 m below it. Each comes with where its height is from: lidar, the Comune's 2013 survey
// eave, the district's storeys, OSM levels or the baked estimate. A flag is a place to look at with photos, not an error: low shop blocks and courtyard buildings are real.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = process.argv[2] || 'building-heights.json';
const { applyDistrictHeights, zoneAt } = await import(path.join(ROOT, 'src/city/districts.js'));
const files = fs.readdirSync(path.join(ROOT, 'world/tiles')).filter(f => f.endsWith('.json'));
const B = [], roads = [], seen = new Set();
const cen = p => { let x = 0, z = 0, a = 0; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; const j = (i + 2) % p.length; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return [x / n, z / n, Math.abs(a) / 2]; };
for (const f of files) {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'world/tiles', f)));
  applyDistrictHeights(d);
  for (const b of d.buildings || []) {
    if (seen.has(b.id)) continue; seen.add(b.id);
    const [x, z, a] = cen(b.p), H = b.r !== undefined ? b.r - b.g : b.h;
    const src = b.sunk ? 'sunk (lidar ground, district storeys)' : b.r !== undefined ? (b.e ? 'survey 2013 eave' : 'lidar') : b.dh ? 'district estimate' : b.lv ? 'OSM levels' : 'baked estimate';
    B.push({ id: b.id, x, z, a, H, src, n: b.n || '', t: b.t || '', tile: f.replace('.json', ''), p: b.p });
  }
  for (const r of d.roads || []) if (!/footway|path|steps|pedestrian|track|service|cycleway/.test(r.k || '')) roads.push(r.p);
}
const C = 40, grid = new Map(), key = (i, j) => i * 100003 + j;
B.forEach((b, k) => { const g = key(Math.floor(b.x / C), Math.floor(b.z / C)); (grid.get(g) || grid.set(g, []).get(g)).push(k); });
const R = 20, rg = new Map();
for (const p of roads) for (let i = 0; i + 3 < p.length; i += 2) { const n = Math.max(1, Math.ceil(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 4)); for (let s = 0; s <= n; s++) { const x = p[i] + (p[i + 2] - p[i]) * s / n, z = p[i + 1] + (p[i + 3] - p[i + 1]) * s / n, g = key(Math.floor(x / R), Math.floor(z / R)); (rg.get(g) || rg.set(g, []).get(g)).push(x, z); } }
const nearRoad = (b, d) => { for (let i = 0; i < b.p.length; i += 2) { const gx = Math.floor(b.p[i] / R), gz = Math.floor(b.p[i + 1] / R); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const l = rg.get(key(gx + u, gz + v)); if (l) for (let q = 0; q < l.length; q += 2) if ((l[q] - b.p[i]) ** 2 + (l[q + 1] - b.p[i + 1]) ** 2 < d * d) return true; } } return false; };
const out = [];
for (const b of B) {
  if (b.a < 150 || b.t === 'church' || /garage|shed|roof|kiosk|hut|parking|train_station|stadium|grandstand/.test(b.t)) continue;
  const gx = Math.floor(b.x / C), gz = Math.floor(b.z / C), hs = [];
  for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const k of grid.get(key(gx + u, gz + v)) || []) { const o = B[k]; if (o !== b && o.a >= 120 && Math.hypot(o.x - b.x, o.z - b.z) < 45) hs.push(o.H); }
  if (hs.length < 5) continue;
  hs.sort((a, c) => a - c); const M = hs[hs.length >> 1], q75 = hs[Math.floor(hs.length * 0.75)];
  if (M >= 18 && b.H < 0.45 * M && M - b.H >= 12 && nearRoad(b, 14)) out.push({ ...b, M: +M.toFixed(1), q75: +q75.toFixed(1), nb: hs.length, p: undefined });
}
out.sort((a, c) => (c.M - c.H) * Math.sqrt(c.a) - (a.M - a.H) * Math.sqrt(a.a));
const by = {}; for (const o of out) by[o.src] = (by[o.src] || 0) + 1;
const bySrcAll = {}; for (const b of B) bySrcAll[b.src] = (bySrcAll[b.src] || 0) + 1;
fs.writeFileSync(OUT, JSON.stringify({ total: B.length, bySrcAll, flagged: out.length, by, list: out }, null, 1));
console.log('buildings', B.length, JSON.stringify(bySrcAll)); console.log('flagged', out.length, JSON.stringify(by));
for (const o of out.slice(0, 25)) console.log(o.id, o.tile, o.src, 'H', o.H.toFixed(1), 'around', o.M, 'area', Math.round(o.a), o.t, o.n, Math.round(o.x), Math.round(o.z));
