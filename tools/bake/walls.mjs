// Bakes where the mapped walls stand (src/walls/wall-place.js, "Baked") into assets/world/walls.json: one letter a wall record of each tile, worked out with the
// game's own rules in Node (they read only the tile's own data), then checked: the game's replay of the letters must give the same walls as placing them live,
// on every tile. About a second for the whole city, so tools/build/build.mjs makes it again for every build and a stale one never reaches players.
//   node tools/bake/walls.mjs [--out=<file>]       (default assets/world/walls.json)
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

export async function bakeWalls(root, out) {
  const W = await import(pathToFileURL(path.join(root, 'src/walls/wall-place.js')).href);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'world/manifest.json'), 'utf8'));
  const tiles = {};
  let records = 0, changed = 0;
  const read = id => JSON.parse(fs.readFileSync(path.join(root, 'world/tiles', id + '.json'), 'utf8'));
  for (const id of Object.keys(manifest.tiles)) {
    const d = read(id);
    if (!d.fences?.length) continue;
    const w = W.wallVerdicts(d.fences, d);
    records += w.length;
    tiles[id] = { n: manifest.tiles[id].bytes, w };   // (every tile with walls, those where all stand as mapped too: without an entry they would be placed live)
    if (/[xb]/.test(w)) changed++;
  }
  // the check: fresh data (so nothing is cached), the replay against the rules
  W.setWallBake({ v: W.WALL_PLACE_VERSION, tiles }, () => manifest);
  let bad = 0; const used0 = W.wallBakeStats().used;
  for (const id of Object.keys(tiles)) {
    const a = read(id), b = read(id);
    const live = W.placeWalls(a.fences, a);
    const g = W.placeWallsIter(b.fences, b, undefined, null, id); let r; while (!(r = g.next()).done);
    if (JSON.stringify(live) !== JSON.stringify(r.value)) { bad++; if (bad <= 5) console.error('walls bake: replay differs on', id); }
  }
  const replayed = W.wallBakeStats().used - used0, n = Object.keys(tiles).length;
  if (bad || replayed !== n) throw new Error(`walls bake: ${bad} tiles differ, ${replayed} of ${n} replayed in the check`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ v: W.WALL_PLACE_VERSION, tiles }) + '\n');
  return { tiles: Object.keys(tiles).length, records, changed, bytes: fs.statSync(out).size };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const a = process.argv.find(x => x.startsWith('--out='));
  const out = a ? path.resolve(a.slice(6)) : path.join(root, 'assets/world/walls.json');
  const r = await bakeWalls(root, out);
  console.log(`wrote ${path.relative(root, out)}: ${r.tiles} tiles, ${r.records} walls, ${r.changed} tiles with a wall moved, left out or lowered; ${r.bytes} bytes; the replay matches on every tile`);
}
