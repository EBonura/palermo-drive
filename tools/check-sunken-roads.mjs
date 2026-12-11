// Sunken roads: where does a drivable road dive under the terrain, and is that real?
//
// The game digs a road under its crossing when the map says tunnel (src/roads/bridges.js: tunnelDip, underRoads, cutGeom): the floor goes TUN_COVER (5.8 m) under the ground, the ramps
// out of the mouths are an open cutting, walled, 6 to 9 m deep and 80 to 140 m long. Where the map is right that is an underpass. Where OSM calls a road a tunnel because a flyover
// crosses it and the road itself runs level (Via Pietro Calandra at the Raccordo per Via Belgio), or because it is a garage aisle, it is a trench in the middle of a street.
//
//   tools/release/withbrowser.sh node tools/check-sunken-roads.mjs [--only <regexp on id>] [--min 1.5] [--out file.json]
//
// On the REAL loaded world (a teleport to each structure so that its tile streams in, headless) it reads, for every tunnel and every trench of a bridge (the road under a flyover), the
// cutting the game cut for it (st.cut / st.cuts: floor against the baked ground along the path): metres of open cutting deeper than --min, metres covered, deepest point. It then
// ranks them (open metres x depth) and marks the data that says "not a road tunnel": a name with parking, a footway, a minor road (service, unclassified, residential) in a long
// tunnel, no crossing road over a tunnel that is dug anyway, a record the runtime refused (not registered: skipped on purpose, listed so it is a decision and not a surprise).
// VERDICTS holds what was looked at with photos (Mapillary, Esri aerial; photos in the owner's review folder), so a rerun only shows new suspects as UNCHECKED.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..');
const puppeteer = createRequire(path.join(REPO, 'tools/build/package.json'))('puppeteer-core');
const { startServer } = await import(path.join(REPO, 'tools/build/serve.mjs'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ONLY = arg('only') ? new RegExp(arg('only')) : null, MIN = +arg('min', 1.5), OUTF = arg('out');
const wait = ms => new Promise(r => setTimeout(r, ms));

// id -> [verdict, note]. real: a photo shows the road under the crossing; fixed: dug wrongly, now at ground (AT_GRADE in src/roads/bridges.js); unclear: for the owner to judge.
const VERDICTS = {
  t54177510: ['fixed', 'Via Pietro Calandra: level beside the Viale Regione under the loop flyovers (Mapillary 2024 series, Esri)'],
  t54177511: ['fixed', 'Via Pietro Calandra, second piece: same'],
  t176495805: ['real', 'Via San Giovanni di Dio: walled underpass under the railway'],
  t176495806: ['real', 'Via Germanese: walled underpass'],
  t193362358: ['real', 'Corso Alberto Amedeo: walled underpass'],
  t35152521: ['real', 'motorway link box tunnel, ceiling in the photo'],
  t35672501: ['real', 'Via Buonriposo: box tunnel under the railway'],
  t40645960: ['real', 'underpass under a bridge, ceiling in the photo'],
  t46676232: ['real', 'Via Vicinale Agnello: deep walled lane'],
  t47015074: ['real', 'walled trench in the photo'],
  t71513738: ['real', 'tunnel in the photo'],
  t204921590: ['real', 'tunnel in the photo'],
  t27488970: ['real', 'Galleria Isola delle Femmine'], t33374157: ['real', 'Galleria Isola delle Femmine'],
  t33848517: ['real', 'Galleria Sferracavallo'], t33848520: ['real', 'Galleria Sferracavallo'],
  t35152500: ['unclear', 'Via De Gasperi: the photo at the middle shows the street open at ground level with a wall on one side'],
  t35152518: ['unclear', 'motorway link: the photo at the middle shows an open road on an embankment with guard rails, no ceiling'],
  t53805796: ['unclear', 'motorway link (123 m): the photo at the middle shows an open road with guard rails, no ceiling'],
  t53805799: ['unclear', 'motorway link: the photo near the middle shows an open road with guard rails, no ceiling'],
  t71513741: ['unclear', 'Via Kennedy: the photo at the middle shows the motorway open, guard rails; the next tunnel (t71513738) is real'],
  t41711890: ['unclear', 'Viale Regione NO at the Via Belgio loop: the Raccordo loops are flyovers over the Viale here (photos along the Viale at the next pieces, b326465786/b326465791, show it walled under them); this piece sits at the end of the junction and no photo looks along it'],
  t666947969: ['unclear', 'Viale Regione SE service lane under the Via Giafar viaduct: the photos show a real lane going down to a low arch under the viaduct, a retaining wall 3 to 4 m high on one side, the other side level with the yards; the game cuts it 7 to 10 m with walls on both sides (too deep, not invented)'],
  // the Viale Regione Siciliana, 9 Dec: photos looking along the carriageway (Mapillary 2017 to 2021) show tall concrete walls and the flyover over the road at each of these
  b296768735: ['real', 'Viale NO at Piazza Einstein: walled underpass, flyovers over it'], b41711923: ['real', 'Viale NO at Piazza Einstein'],
  b326465786: ['real', 'Viale NO at the rotatoria Rosario Di Salvo: walled underpass, bridges over it'], b326465791: ['real', 'Viale NO at the rotatoria Rosario Di Salvo'],
  b41711905: ['real', 'Viale NO at the loop interchange x -2640, z -2600: walled, bridge over it'], b36784803: ['real', 'Viale NO at the loop interchange x -2615, z -2780: walled, bridge over it'],
  b666947946: ['real', 'Viale NO at Via Giuseppe Pitre: walled underpass'], b666947947: ['real', 'Viale NO at Via Giuseppe Pitre'],
  b666947948: ['real', 'Viale SE at Corso Calatafimi: walled underpass'], b48746212: ['real', 'Viale SE at Corso Calatafimi'],
  b666947981: ['real', 'Viale SE under Ponte Bonagia: concrete walls and the deck in the photos'], b666947982: ['real', 'Viale SE under Ponte Bonagia'],
  b666947958: ['real', 'Viale SE under Viadotto Carlo Perrier: the deck 4 to 5 m over the road, grass and wall banks (the game walls them)'], b175802593: ['real', 'Viale SE under Viadotto Carlo Perrier'],
  t49298813: ['unclear', 'under the Viale Regione NO at Via Belgio: the Viale is on a parapetted flyover in the photo, the lower road is a 7 m trench in the game'],
  t44357909: ['unclear', 'service road under the university campus buildings (Esri): covered way is real, 8.8 m dig and 114 m trench is a guess'],
  t34356848: ['unclear', 'service road under the university campus buildings (Esri)'],
  t44356707: ['unclear', 'service road, university campus'],
};

// the structure records, from the source tiles
const recs = new Map();
const tdir = path.join(REPO, 'world/tiles');
for (const f of fs.readdirSync(tdir)) {
  if (!f.endsWith('.json')) continue;
  const raw = fs.readFileSync(path.join(tdir, f), 'utf8'); if (!raw.includes('"structs"')) continue;
  for (const r of JSON.parse(raw).structs || []) if (!recs.has(r.id) && (!ONLY || ONLY.test(r.id))) recs.set(r.id, r);
}
const mid = r => [(r.p[0] + r.p[r.p.length - 2]) / 2, (r.p[1] + r.p[r.p.length - 1]) / 2];
const srv = await startServer(REPO), base = `http://127.0.0.1:${srv.port}/`;
const b = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const pg = await b.newPage(), errs = [];
await pg.setViewport({ width: 800, height: 450 });
pg.on('pageerror', e => errs.push(e.message.slice(0, 200)));
const first = [...recs.values()][0], [fx, fz] = mid(first);
await pg.goto(base + `?help=0&debug&play&p2p=off&at=${Math.round(fx)},${Math.round(fz)},0`, { waitUntil: 'domcontentloaded', timeout: 120000 });
await pg.waitForFunction(() => !document.querySelector('#loading:not(.gone)') && window.game?.car, { timeout: 240000, polling: 300 });
await wait(4000);

const rows = [];
for (const rec of recs.values()) {
  const [x, z] = mid(rec);
  await pg.evaluate(([x, z]) => { const G = window.game; G.world.teleport(x, z, () => G.placeAt(x, z)); }, [x, z]);
  let r = null;
  for (let i = 0; i < 24 && !r; i++) {
    await wait(500);
    const got = await pg.evaluate(async ([id]) => {
      const B = await import('/src/roads/bridges.js'), st = B.dbgStruct(id); if (!st) return null;
      const one = c => { if (!c) return null; let open = 0, deep = 0, cov = 0, max = 0, at = null;
        for (let q = 0; q + 1 < c.Q.length; q++) { const a = c.Q[q], b = c.Q[q + 1], l = b.s - a.s, d = Math.max(a.g - a.f, b.g - b.f);
          if (c.seg[q] === 1) { open += l; if (d > max) { max = d; at = [Math.round(a.x), Math.round(a.z)]; } } else if (c.seg[q] === 2) cov += l; }
        return { open, cov, max, at }; };
      return { cuts: [st.cut].concat(st.cuts || []).map(one).filter(Boolean), dip: st.dip === undefined ? null : st.dip, L: st.L };
    }, [rec.id]);
    if (got) r = got;
    if (!r && i >= 8 && !rec.pg) break;
  }
  const row = { id: rec.id, k: rec.k, n: rec.n || '', hw: rec.hw, f: rec.f ? 1 : 0, ly: rec.ly, xc: rec.xc ? rec.xc.length : 0, x: Math.round(x), z: Math.round(z), registered: !!r };
  if (r) { row.L = Math.round(r.L); row.dip = r.dip === null ? null : +r.dip.toFixed(1); row.open = +r.cuts.reduce((a, c) => a + c.open, 0).toFixed(0); row.cov = +r.cuts.reduce((a, c) => a + c.cov, 0).toFixed(0);
    row.max = +Math.max(0, ...r.cuts.map(c => c.max)).toFixed(1); const w = r.cuts.reduce((a, c) => c.max > a.max ? c : a, { max: -1 }); row.at = w.at || null; }
  rows.push(row);
}
await b.close(); srv.close?.();

// why a tunnel looks like it is not a road tunnel
const why = row => { const w = [];
  if (/parking|parcheggio/i.test(row.n)) w.push('named for a car park');
  if (row.f) w.push('footway');
  if (row.k === 't' && ['service', 'unclassified', 'residential', 'living_street'].includes(row.hw) && row.L >= 100) w.push(`minor road tunnel ${row.L} m`);
  if (row.k === 't' && row.registered && row.dip > 4 && !row.xc) w.push('flat underpass dug with no crossing road mapped over it');
  if (row.k === 't' && !row.registered) w.push('refused by the runtime (parking, footway, under a trench deck, or a plain street)');
  return w; };
for (const r of rows) { r.why = why(r); r.score = r.registered ? Math.round((r.open || 0) * (r.max || 0)) : 0; const v = VERDICTS[r.id]; r.verdict = v ? v[0] : 'UNCHECKED'; r.note = v ? v[1] : ''; }
const sus = rows.filter(r => r.registered && r.max >= MIN && r.open > 20).sort((a, b) => b.score - a.score);
const pad = (s, n) => String(s).padEnd(n).slice(0, n);
console.log(pad('id', 14), pad('name', 28), pad('hw', 12), 'L'.padStart(4), 'open'.padStart(5), 'cov'.padStart(4), 'max'.padStart(5), pad(' verdict', 10), 'at / why');
for (const r of sus) console.log(pad(r.id, 14), pad(r.n || '-', 28), pad(r.hw || '', 12), String(r.L).padStart(4), String(r.open).padStart(5), String(r.cov).padStart(4), String(r.max).padStart(5), pad(' ' + r.verdict, 10), (r.at || []).join(','), r.why.join('; '), r.note ? '| ' + r.note : '');
const lost = rows.filter(r => !r.registered && r.k === 't');
console.log(`\n${sus.length} structures with an open cutting deeper than ${MIN} m; ${sus.filter(r => r.verdict === 'UNCHECKED').length} unchecked, ${sus.filter(r => r.verdict === 'unclear').length} unclear, ${sus.filter(r => r.verdict === 'fixed').length} fixed (now plain, not listed above once rerun), ${sus.filter(r => r.verdict === 'real').length} real.`);
console.log(`${lost.length} tunnel records the runtime does not register (plain streets, footways, car parks, tunnels under trench decks):`);
for (const r of lost) console.log('  ', pad(r.id, 14), pad(r.n || '-', 28), pad(r.hw || '', 12), r.x + ',' + r.z, r.why.join('; '));
if (OUTF) fs.writeFileSync(OUTF, JSON.stringify(rows, null, 1));
console.log('page errors:', errs.length ? errs : 'none');
process.exit(0);
