// node gputable.mjs RUNDIR... -> a markdown table of what the GPU drew and the frame times (the runs need the columns calls, ktris_drawn, ... of page.js)
import fs from 'node:fs'; import path from 'node:path';
const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : NaN; };
const mean = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), r = (x, d = 0) => (+x).toFixed(d);
const rows = [];
for (const d of process.argv.slice(2)) {
  const T = JSON.parse(fs.readFileSync(path.join(d, 'timeline.json'))), F = T.frames, c = n => { const i = T.frameCols.indexOf(n); return F.map(f => f[i]); };
  const iv = c('frame_interval_ms'), ca = c('calls'), tr = c('ktris_drawn'), sc = c('shadow_calls'), st = c('shadow_ktris'), hp = c('heap_mb'), b = T.build || {};
  rows.push([path.basename(path.dirname(d)) + '/' + path.basename(d), r(q(iv, .5), 1), r(q(iv, .99), 1), iv.filter(x => x > 50).length, r(mean(ca)) + ' / ' + r(q(ca, .95)), r(mean(tr)) + ' / ' + r(q(tr, .95)), r(mean(sc)), r(mean(st)), r(q(hp, .5)), b.geoMB ?? '', b.buildMs ?? '']);
}
const H = ['run', 'p50 ms', 'p99 ms', '>50 ms', 'draw calls avg / p95', 'ktris drawn avg / p95', 'shadow calls avg', 'shadow ktris avg', 'JS heap MB (median)', 'geometry MB (approx)', 'build ms on main thread'];
console.log('| ' + H.join(' | ') + ' |\n|' + H.map(() => '---').join('|') + '|\n' + rows.map(x => '| ' + x.join(' | ') + ' |').join('\n'));
