// Terrain over a road: is the drawn ground above a road's asphalt, is a road not drawn at all, is it in a cutting?
//
//   tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs --names 'Regione Siciliana' [--kinds regexp] [--near] [--step 6] [--tile -14_-16] [--root debug-build] [--circle -8439,7618,35] [--offset 0,-3.5,3.5] [--out file.json] [--overlay dir]
//
// On the REAL loaded world (headless, a teleport to each tile so that it streams in at full detail; ?keepgeo keeps the built geometry) it walks the centre line of every road
// whose name matches --names (and --kinds), every --step metres, and reads off what is drawn there:
//   * the terrain mesh and the street_asphalt mesh at that point (a vertical ray against the tile's own triangles, not the groundY the roads were laid from):
//     COVERED     the terrain is above the asphalt by more than --cover (default 0.1 m; the terrain is built 0.2 m under the asphalt, so a healthy road reads -0.2);
//   * NOT DRAWN   no asphalt mesh and no bridge deck or tunnel floor within reach of the point, 20 m or more in a row: the road is in the data but the ground shows (this is how two
//                 tiles of the Viale Regione Siciliana, -8_-9 and -11_-16, were found with no asphalt at all after tools/road_edge.py collapsed it to nothing);
//   * CUTTING     the ground (groundY) 10, 18 and 26 m to both sides is more than --cut (default 1.5 m) above the road: with the structures (src/roads/bridges.js records, bridge trenches
//                 and tunnel cuttings) within 14 m of it, so a cutting under a flyover is told from one that has no reason to be there.
// --near also takes the roads of the big classes (--near-kinds) that run within 22 m of the matched ones (the slip roads, the Raccordo, the service roads of a ring road).
// --overlay DIR serves DIR/<i>_<j>.json in place of world/tiles/<i>_<j>.json (a repaired tile that is not installed yet).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..');
const puppeteer = createRequire(path.join(REPO, 'tools/build/package.json'))('puppeteer-core');
const { startServer } = await import(path.join(REPO, 'tools/build/serve.mjs'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const NAMES = new RegExp(arg('names', 'Regione Siciliana')), KINDS = new RegExp(arg('kinds', '^(motorway|trunk|primary|secondary|tertiary|unclassified|residential)(_link)?$'));
const NEARK = arg('near-kinds', '^(motorway|trunk|primary|secondary)(_link)?$'), WITHNEAR = process.argv.includes('--near');
const STEP = +arg('step', 6), COVER = +arg('cover', 0.1), CUT = +arg('cut', 1.5), OUTF = arg('out'), OVER = arg('overlay');
// Signed offset in metres to test an outer lane without mixing separate
// longitudinal runs in the coverage and missing-asphalt reports.
const offsets = arg('offset','0').split(',').map(Number), TILE = arg('tile');
if (!offsets.every(Number.isFinite) || !(STEP>0) || !Number.isFinite(STEP)) throw Error('Invalid sample offset or step');
const T = 500, wait = ms => new Promise(r => setTimeout(r, ms));

const tdir = path.join(REPO, 'world/tiles'), structs = [], roads = [];
for (const f of fs.readdirSync(tdir)) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(fs.readFileSync(path.join(tdir, f), 'utf8'));
  for (const r of d.roads || []) roads.push(r);
  for (const s of d.structs || []) if (!structs.some(o => o.id === s.id)) structs.push({ id: s.id, k: s.k, md: s.md, n: s.n, p: s.p, w: s.w });
}
const picked = roads.filter(r => NAMES.test(r.n || '') && KINDS.test(r.k));
if (WITHNEAR) {   // roads of the big classes that run within 22 m of a picked one
  const G = new Map(), key = (x, z) => Math.floor(x / 30) + ',' + Math.floor(z / 30);
  for (const r of picked) for (let i = 0; i < r.p.length; i += 2) { const k = key(r.p[i], r.p[i + 1]); if (!G.has(k)) G.set(k, []); G.get(k).push([r.p[i], r.p[i + 1]]); }
  const nearOne = r => { for (let i = 0; i < r.p.length; i += 4) { const gx = Math.floor(r.p[i] / 30), gz = Math.floor(r.p[i + 1] / 30);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of G.get((gx + a) + ',' + (gz + b)) || []) if (Math.hypot(r.p[i] - q[0], r.p[i + 1] - q[1]) < 22) return true; } return false; };
  const have = new Set(picked);
  for (const r of roads) if (!have.has(r) && !NAMES.test(r.n || '') && new RegExp(NEARK).test(r.k) && nearOne(r)) picked.push(r);
}
const circle = arg('circle')?.split(',').map(Number);
if (circle && (circle.length !== 3 || !circle.every(Number.isFinite) || circle[2] <= 0)) throw Error('Expected --circle x,z,radius');
const samples = [];
const lanes = picked.flatMap(w => offsets.map(offset => ({...w, offset})));
lanes.forEach((w, wi) => { const p = w.p, OFFSET = w.offset; let s = 0;
  for (let q = 0; q + 3 < p.length; q += 2) { const ax = p[q], az = p[q + 1], bx = p[q + 2], bz = p[q + 3], L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(L / STEP));
    const hd = Math.atan2(bx - ax, bz - az);
    for (let u = 0; u < k; u++) {
      const x = ax + (bx - ax) * u / k + OFFSET * Math.cos(hd);
      const z = az + (bz - az) * u / k - OFFSET * Math.sin(hd);
      if (TILE && TILE !== Math.floor(x/T)+'_'+Math.floor(z/T)) continue;
      if (circle && Math.hypot(x-circle[0],z-circle[1]) > circle[2]) continue;
      samples.push({wi,x,z,s:s + L * u / k,hd});
    }
    s += L; } });
if (!samples.length) { console.log('no road matches'); process.exit(TILE || circle ? 1 : 0); }
const byTile = new Map();
for (const sm of samples) { const k = Math.floor(sm.x / T) + '_' + Math.floor(sm.z / T); if (!byTile.has(k)) byTile.set(k, []); byTile.get(k).push(sm); }
console.log(`${picked.length} ways, ${samples.length} samples, ${byTile.size} tiles`);

const srv = await startServer(path.resolve(arg('root',REPO)), ''), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const pg = await b.newPage(), errs = [];
await pg.setViewport({ width: 800, height: 450 });
pg.on('pageerror', e => errs.push(e.message.slice(0, 200)));
if (OVER) { await pg.setRequestInterception(true);
  pg.on('request', rq => { const m = /\/world\/tiles\/([^/?]+\.json)/.exec(rq.url()), f = m && path.join(OVER, m[1]); if (f && fs.existsSync(f)) rq.respond({ status: 200, contentType: 'application/json', body: fs.readFileSync(f) }); else rq.continue(); }); }
await pg.goto(base + `?help=0&debug&play&p2p=off&keepgeo&at=${Math.round(samples[0].x)},${Math.round(samples[0].z)},0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await pg.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car, { timeout: 240000, polling: 300 });
await wait(3000);
await pg.evaluate(() => {
  const H = new Map(), C = 8;   // a hash of a mesh's triangles by 8 m cell: the heights of the surface at (x, z)
  const hits = (mesh, x, z) => {
    let h = H.get(mesh.uuid);
    if (!h) { const pa = mesh.geometry.attributes.position.array, ix = mesh.geometry.index?.array, m = new Map(), n = ix ? ix.length : pa.length / 3;
      for (let i = 0; i + 2 < n; i += 3) { const a = (ix ? ix[i] : i) * 3, b2 = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3;
        const x0 = Math.min(pa[a], pa[b2], pa[c]), x1 = Math.max(pa[a], pa[b2], pa[c]), z0 = Math.min(pa[a + 2], pa[b2 + 2], pa[c + 2]), z1 = Math.max(pa[a + 2], pa[b2 + 2], pa[c + 2]);
        for (let u = Math.floor(x0 / C); u <= Math.floor(x1 / C); u++) for (let v = Math.floor(z0 / C); v <= Math.floor(z1 / C); v++) { const k = u * 100003 + v; let l = m.get(k); if (!l) m.set(k, l = []); l.push(i); } }
      h = { pa, ix, m }; H.set(mesh.uuid, h); }
    const l = h.m.get(Math.floor(x / C) * 100003 + Math.floor(z / C)), out = []; if (!l) return out;
    for (const i of l) { const a = (h.ix ? h.ix[i] : i) * 3, b2 = (h.ix ? h.ix[i + 1] : i + 1) * 3, c = (h.ix ? h.ix[i + 2] : i + 2) * 3, pa = h.pa;
      const d = (pa[b2 + 2] - pa[c + 2]) * (pa[a] - pa[c]) + (pa[c] - pa[b2]) * (pa[a + 2] - pa[c + 2]); if (Math.abs(d) < 1e-9) continue;
      const l1 = ((pa[b2 + 2] - pa[c + 2]) * (x - pa[c]) + (pa[c] - pa[b2]) * (z - pa[c + 2])) / d, l2 = ((pa[c + 2] - pa[a + 2]) * (x - pa[c]) + (pa[a] - pa[c]) * (z - pa[c + 2])) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
      out.push(l1 * pa[a + 1] + l2 * pa[b2 + 1] + l3 * pa[c + 1]); }
    return out; };
  window.__probe = (x, z, hd) => {
    const G = window.game, i = Math.floor(x / 500), j = Math.floor(z / 500); let tile = null;
    for (const t of G.world.tiles.values()) if (t.i === i && t.j === j) tile = t;
    const gy = G.groundY(x, z), r = { gy, ter: null, asp: null, lv: false, cut: null };
    if (!tile || tile.lod !== 2 || !tile.parts.terrain || !tile.parts.streets) { r.skip = true; return r; }
    const ter = [], asp = [];
    tile.parts.terrain.traverse(o => { if (o.isMesh && o.geometry.attributes.position.array) ter.push(...hits(o, x, z)); });
    tile.parts.streets.traverse(o => { if (o.isMesh && o.name === 'street_asphalt' && o.geometry.attributes.position.array) asp.push(...hits(o, x, z)); });
    if (ter.length) r.ter = Math.max(...ter);
    if (asp.length) r.asp = Math.max(...asp);
    for (const yr of [-9, -1, 0.5, 6, 15]) if (Number.isFinite(G.hooks.level(x, z, gy + yr))) r.lv = true;
    if (hd !== undefined) { const nx = Math.cos(hd), nz = -Math.sin(hd); let m = -1e9; const road = r.asp ?? gy;
      for (const o of [10, 18, 26]) m = Math.max(m, Math.min(G.groundY(x + nx * o, z + nz * o), G.groundY(x - nx * o, z - nz * o)) - road);
      r.cut = m; }
    return r; };
});
const rows = [];
for (const [k, list] of byTile) {
  const c = list[Math.floor(list.length / 2)];
  await pg.evaluate(([x, z]) => { const G = window.game; G.world.teleport(x, z, () => G.placeAt(x, z)); }, [c.x, c.z]);
  await wait(2500);
  for (let t = 0; t < 20; t++) { const ok = await pg.evaluate(([x, z]) => { for (const t of window.game.world.tiles.values()) if (t.i === Math.floor(x / 500) && t.j === Math.floor(z / 500)) return t.lod === 2 && !!t.parts.terrain && !!t.parts.streetsHi && !!t.parts.streets; return false; }, [c.x, c.z]); if (ok) break; await wait(700); }
  await wait(800);
  const res = await pg.evaluate(l => l.map(s => window.__probe(s.x, s.z, s.hd)), list);
  list.forEach((s, i) => rows.push({ ...s, ...res[i] }));
  process.stdout.write(`\r${rows.length}/${samples.length}`);
}
console.log();
await b.close(); srv.close?.();

const dseg = (p, x, z) => { let best = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return best; };
const label = w => (lanes[w].n || lanes[w].k) + (lanes[w].offset ? ' ('+lanes[w].offset+' m)' : '');
const stretches = (pred, val, gap = 20) => { const out = []; let cur = null;
  for (const r of rows) { if (r.skip || !pred(r)) continue;
    if (cur && cur.wi === r.wi && r.s - cur.e <= gap) { cur.e = r.s; cur.m = Math.max(cur.m, val(r)); cur.pts.push([r.x, r.z]); } else out.push(cur = { wi: r.wi, s: r.s, e: r.s, m: val(r), pts: [[r.x, r.z]] }); }
  return out; };
const show = (c, extra = '') => `${label(c.wi).padEnd(40).slice(0, 40)} ${String(Math.round(c.e - c.s)).padStart(4)} m  ${c.pts[0].map(Math.round).join(',')} -> ${c.pts[c.pts.length - 1].map(Math.round).join(',')} ${extra}`;
const skipped = rows.filter(r => r.skip).length;
const cov = stretches(r => r.asp !== null && r.ter !== null && !r.lv && r.ter - r.asp > COVER, r => r.ter - r.asp);
console.log(`\nCOVERED (terrain mesh more than ${COVER} m above the asphalt, not over a deck or tunnel floor): ${cov.length} stretches`);
for (const c of cov.sort((a, b) => b.m - a.m)) console.log('  ', show(c, `terrain over by ${c.m.toFixed(2)} m`));
const nod = stretches(r => r.asp === null && !r.lv, () => 0).filter(c => c.e - c.s >= 20);
console.log(`\nNOT DRAWN (no asphalt mesh, no deck or floor, 20 m or more): ${nod.length} stretches`);
for (const c of nod.sort((a, b) => (b.e - b.s) - (a.e - a.s))) console.log('  ', show(c));
const cuts = stretches(r => r.cut !== null && r.cut > CUT, r => r.cut).filter(c => c.e - c.s >= 15 || c.m > 3);
console.log(`\nCUTTING (ground both sides more than ${CUT} m above the road, 15 m or more or deeper than 3 m): ${cuts.length} stretches`);
for (const c of cuts.sort((a, b) => b.m - a.m)) {
  const near = structs.filter(s => c.pts.some(([x, z]) => dseg(s.p, x, z) < Math.max(14, s.w || 8))).map(s => s.id + (s.md ? '/' + s.md : '') + (s.n ? ' ' + s.n.slice(0, 16) : ''));
  console.log('  ', show(c, `deepest ${c.m.toFixed(1)} m  ${near.length ? 'structures: ' + near.slice(0, 4).join('; ') : 'NO STRUCTURE NEAR'}`));
}
console.log(`\n${rows.length} samples, ${skipped} skipped (tile not at full detail), page errors: ${errs.length ? errs : 'none'}`);
if (OUTF) fs.writeFileSync(OUTF, JSON.stringify({ roads: lanes.map(r => ({ n: r.n, k: r.k, offset:r.offset })), rows }));
process.exit(0);
