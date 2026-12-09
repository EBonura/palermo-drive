// node table.mjs <dir with runs> -> one table of the headline numbers per run (markdown)
import fs from 'node:fs'; import path from 'node:path'; import { analyse } from './analyse.mjs';
const dir = process.argv[2], rows = [];
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN; };
for (const d of fs.readdirSync(dir).sort()) {
  const p = path.join(dir, d, 'timeline.json'); if (!fs.existsSync(p) || d.startsWith('visual')) continue;
  analyse(path.join(dir, d)); const T = JSON.parse(fs.readFileSync(p)), F = T.frames, c = n => F.map(f => f[T.frameCols.indexOf(n)]);
  const t = T.tiles.filter(x => x.full && x.full.t > 1000), full = t.map(x => x.bldFull?.d ?? x.full.d), trees = t.filter(x => x.trees || x.propTrees).map(x => Math.min(x.trees?.d ?? 1e9, x.propTrees?.d ?? 1e9)), anyT = t.filter(x => x.trees || x.propTrees || x.treeFar).map(x => Math.max(x.trees?.d ?? -1, x.propTrees?.d ?? -1, x.treeFar?.d ?? -1));   // (the first sighting: the farthest)
  const dF = c('full_ahead_m'), iv = c('frame_interval_ms'), W = T.meta.world;
  rows.push([d, (T.vmaxSeen * 3.6).toFixed(0), t.length, Math.round(q(full, 0.5)), Math.round(q(full, 0.1)), full.filter(x => x < 150).length + '/' + full.length, Math.round(q(trees, 0.5)), trees.filter(x => x < 100).length + '/' + trees.length, Math.round(q(anyT, 0.5)), Math.round(q(dF, 0.5)), Math.round(q(dF, 0.1)), (c('visible_pending').filter(x => x > 0).length / F.length * 100).toFixed(0) + '%', (q(iv, 0.99)).toFixed(0), iv.filter(x => x > 50).length]);
}
const H = ['run', 'top km/h', 'tiles to full', 'full bldgs appear at m (median)', 'p10', 'closer than 150 m', 'trees appear at m (median)', 'trees closer than 100 m', 'any trees incl. blobs at m (median)', 'full ahead m (median)', 'p10', 'frames with tiles pending', 'p99 frame ms', 'frames over 50 ms'];
const out = ['| ' + H.join(' | ') + ' |', '|' + H.map(() => '---').join('|') + '|', ...rows.map(r => '| ' + r.join(' | ') + ' |')].join('\n');
fs.writeFileSync(path.join(dir, 'table.md'), out + '\n'); console.log(out);
