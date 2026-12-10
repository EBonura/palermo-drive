// Bakes the parking fits (src/signage/parking.js, "Baked fits") into assets/world/parking.json, with the game's own code: the game runs headless with
// ?parkbake, which records every answer its parked cars (src/props/props.js) and its painted lines (src/signage/engine.js) get from the street test,
// and the car is taken to each tile that has bays to test (inferred bays, or lots with a tariff) and left there until both are built.
//   node tools/bake/parking.mjs              bake, then check
//   node tools/bake/parking.mjs --check      only check: the game with the bake and ?parkcheck tests live and counts the answers that differ
// Re-bake after a change to world/ or to the fitting in parking.js (bump PARK_FIT_VERSION there); tools/build/build.mjs refuses a bake that is out of date.
// The tile and the eight round it are all at full detail when a tile is fitted (?rfull, ?tricap): a bay by a border then sees the next tile's streets and its
// pavements (drawn only at full detail), so the answers are the settled ones whatever order the tiles came in, which the live game cannot promise.
// Chrome: PD_CHROME, else the usual macOS path. About ten minutes for the whole city.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'assets/world/parking.json');
const CHECK_ONLY = process.argv.includes('--check');
const puppeteer = createRequire(path.join(ROOT, 'tools/build/package.json'))('puppeteer-core');
const { startServer } = await import(path.join(ROOT, 'tools/build/serve.mjs'));
const src = fs.readFileSync(path.join(ROOT, 'src/signage/parking.js'), 'utf8');
const VERSION = +/export const PARK_FIT_VERSION = (\d+);/.exec(src)[1];
const T = 500;

// the tiles with something to test, and which sites they will ask
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'world/manifest.json'), 'utf8'));
const targets = [];
for (const id of Object.keys(manifest.tiles)) {
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'world/tiles', id + '.json'), 'utf8')), s = d.signage || {};
  const lots = (s.lots || []).filter(l => ['yes', 'no'].includes(l.fee)).length, inferred = (s.bays || []).filter(b => b && b.prov === 'inferred').length;
  if (!lots && !inferred) continue;
  const [i, j] = id.split('_').map(Number);
  targets.push({ id, i, j, x: (i + 0.5) * T, z: (j + 0.5) * T, lots, inferred });
}
// a short tour: the nearest tile next
const tour = [targets.shift()];
while (targets.length) { const a = tour.at(-1); let bi = 0, bd = Infinity; targets.forEach((t, k) => { const d = Math.hypot(t.x - a.x, t.z - a.z); if (d < bd) { bd = d; bi = k; } }); tour.push(targets.splice(bi, 1)[0]); }
console.log(`${tour.length} tiles to visit, fit version ${VERSION}`);

const { parkingTileSizes } = await import(path.join(ROOT, 'src/signage/parking.js'));
const sizes = id => parkingTileSizes(manifest, id);
const srv = await startServer(ROOT), base = `http://127.0.0.1:${srv.port}/`;
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', protocolTimeout: 1800000,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });

async function tourWith(flag) {
  const p = await browser.newPage(); await p.setViewport({ width: 960, height: 540 });
  p.on('pageerror', e => console.log('page error:', e.message));
  const t0 = tour[0];
  await p.goto(base + `?help=0&debug&play&p2p=off&clean&${flag}&rfull=800&tricap=6e6&at=${t0.x},${t0.z},0`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForFunction(() => window.game?.world?.manifest && window.game.world.propsPending, { timeout: 300000 });
  let k = 0;
  for (const t of tour) {
    k++;
    await p.evaluate((x, z) => { const g = window.game; g.placeAt(x, z); g.world.teleport(x, z, () => g.placeAt(x, z)); }, t.x, t.z);   // the car itself: the parked cars are built round it
    // done when the props sites are there (and the lots' site of the lines, and their inferred bays' one), nothing near waits for props, and no answer has come for 1.5 s
    const ok = await p.waitForFunction((t, bake) => {
      const W = window.game.world;
      if (W.propsPending(t.x, t.z) > 0) return false;
      const st = window.__stable ||= { key: '', at: 0 };
      let key;
      if (bake) {
        const r = window.__parkRec.get(t.id);
        if (!r || r.a === undefined || r.b === undefined || (t.lots && r.c === undefined) || (t.inferred && r.d === undefined)) return false;
        key = t.id + JSON.stringify(r);
      } else key = t.id + window.__parkCheck.asked;
      const now = performance.now();
      if (key !== st.key) { st.key = key; st.at = now; return false; }
      return now - st.at > 1500;
    }, { timeout: 90000, polling: 250 }, t, flag === 'parkbake').then(() => true, () => false);
    if (!ok) console.log(`  ${t.id}: not built in time`);
    if (k % 10 === 0) console.log(`  ${k}/${tour.length}`);
  }
  const out = await p.evaluate(bake => bake ? Object.fromEntries(window.__parkRec) : { ...window.__parkCheck, tiles: [...window.__parkCheck.tiles], stats: window.__parkStats() }, flag === 'parkbake');
  await p.close();
  return out;
}

if (!CHECK_ONLY) {
  const rec = await tourWith('parkbake');
  const tiles = {};
  let answers = 0;
  for (const t of tour) {
    const r = rec[t.id];
    if (!r) { console.log(`  ${t.id}: nothing recorded, left to the live test`); continue; }
    tiles[t.id] = { n: sizes(t.id), ...r };
    for (const s of 'abcd') answers += (r[s] || '').length;
  }
  fs.writeFileSync(OUT, JSON.stringify({ v: VERSION, tiles }) + '\n');
  console.log(`wrote ${path.relative(ROOT, OUT)}: ${Object.keys(tiles).length} tiles, ${answers} answers, ${fs.statSync(OUT).size} bytes`);
}
const c = await tourWith('parkcheck');
console.log(`check: ${c.asked} answers tested live, ${c.differ} differ from the bake${c.differ ? ' at ' + c.tiles.join(' ') : ''}; baked sites used ${c.stats.used}, live ${c.stats.live}`);
await browser.close(); srv.server.close();
process.exit(c.differ ? 1 : 0);
