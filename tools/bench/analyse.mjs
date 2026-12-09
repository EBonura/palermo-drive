// node analyse.mjs <run dir> [...]  -> summary.txt next to each timeline.json, and a line per run on the console
import fs from 'node:fs';
import path from 'node:path';
const q = (a, f) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
const r0 = x => x === null || x === undefined ? '-' : Math.round(x);
export function analyse(dir) {
  const T = JSON.parse(fs.readFileSync(path.join(dir, 'timeline.json'), 'utf8')), m = T.meta, F = T.frames, tiles = T.tiles, L = [];
  const col = n => T.frameCols.indexOf(n), c = (n) => F.map(f => f[col(n)]);
  const secs = F.length ? (F[F.length - 1][0] - F[0][0]) / 1000 : 0, dist = F.length ? F[F.length - 1][col('route_s')] : 0;
  const speed = c('speed_ms'), iv = c('frame_interval_ms');
  L.push(`RUN ${m.tag || ''} route=${m.route} ${m.phone ? 'phone 844x390 low' : 'desktop 1280x720'} cpu=x${m.cpu} net=${m.net} clock=${m.clock} speedscale=${m.speed || 1.5}${m.nitro ? ' nitro' : ''}  ended: ${T.why}`);
  L.push(`drove ${r0(dist)} m in ${secs.toFixed(0)} s, mean ${(dist / Math.max(1, secs) * 3.6).toFixed(0)} km/h, top ${(T.vmaxSeen * 3.6).toFixed(0)} km/h; ${F.length} frames, median interval ${q(iv, 0.5)} ms, p95 ${q(iv, 0.95)}, p99 ${q(iv, 0.99)}, max ${Math.max(...iv)}; frames over 50 ms: ${iv.filter(x => x > 50).length}, over 100 ms: ${iv.filter(x => x > 100).length}`);
  const upd = c('world_update_ms'); L.push(`streaming code (world.update) per frame: median ${q(upd, 0.5)} ms, p99 ${q(upd, 0.99)}, max ${Math.max(...upd)}; frames where it took over 8 ms: ${upd.filter(x => x > 8).length}`);
  L.push(`config: full radius ${T.tileCfg.rFull} m, low radius ${T.tileCfg.rLow} m, ${T.tileCfg.conc} downloads at a time, build budget ${T.tileCfg.budgetMs} ms a frame`);
  // the horizon ahead of the car
  const dF = c('full_ahead_m'), dL = c('low_ahead_m'), v = speed;
  L.push(`distance ahead along the route to the first point that is not at full detail: median ${q(dF, 0.5)} m, p10 ${q(dF, 0.1)}, min ${Math.min(...dF)};  to the first point with no low detail (only the far boxes): median ${q(dL, 0.5)} m, p10 ${q(dL, 0.1)}, min ${Math.min(...dL)}`);
  const ttF = dF.map((d, i) => d / Math.max(5, v[i])), ttL = dL.map((d, i) => d / Math.max(5, v[i]));
  L.push(`in seconds of driving at the speed of that moment: full detail ahead median ${q(ttF, 0.5).toFixed(1)} s, min ${Math.min(...ttF).toFixed(1)} s; low detail ahead median ${q(ttL, 0.5).toFixed(1)} s, min ${Math.min(...ttL).toFixed(1)} s`);
  // tiles that were wanted during the run
  const seenOnRoute = tiles.filter(t => t.full && t.full.t > 0 && t.full.t > 1000);   // arrived at full detail after the first second (not the start ring)
  const lowOnly = tiles.filter(t => t.low && t.low.t > 1000);
  const H = (arr, f, name, th) => `${name}: n=${arr.length}, median ${r0(q(arr.map(f), 0.5))} m, p10 ${r0(q(arr.map(f), 0.1))}, min ${r0(Math.min(...arr.map(f)))}`;
  L.push('');
  L.push(`TILES that reached full detail during the run (not the start ring): ${seenOnRoute.length}`);
  if (seenOnRoute.length) {
    L.push('  distance (rectangle of the tile to the car) at each moment, metres; "ahead" = along the car heading from the car to the tile centre');
    for (const [k, n] of [['seen', 'first in the ring (seen)'], ['want', 'wanted at any level'], ['want2', 'wanted at full detail'], ['data', 'its data arrived (parsed)'], ['low', 'low detail drawn'], ['bldFull', 'full buildings drawn'], ['trees', 'wood trees (world.js buildTrees) drawn'], ['propsJob', 'props job started'], ['treeFar', 'far trees (blobs, treefar.js) drawn'], ['propTrees', 'first street/park tree mesh (props.js) in the scene'], ['props', 'props job finished']]) {
      const a = seenOnRoute.filter(t => t[k]); if (!a.length) continue;
      L.push('  ' + H(a, t => t[k].d, n.padEnd(46)) + `, speed then median ${(q(a.map(t => t[k].v), 0.5) * 3.6).toFixed(0)} km/h`);
    }
    const dFull = seenOnRoute.map(t => t.bldFull?.d ?? t.full.d), pop = dFull.filter(d => d < 300).length, pop150 = dFull.filter(d => d < 150).length, pop0 = dFull.filter(d => d === 0).length;
    L.push(`  full buildings appeared closer than 450 m (inside the full radius, i.e. late): ${dFull.filter(d => d < 450).length} of ${dFull.length}; closer than 300 m: ${pop}; closer than 150 m: ${pop150}; with the car already in that tile: ${pop0}`);
    const lowFirst = seenOnRoute.filter(t => t.low && t.bldFull && t.bldFull.t - t.low.t > 600).length, noLow = seenOnRoute.filter(t => !t.low || !t.bldFull || t.bldFull.t - t.low.t <= 600).length;
    L.push(`  low detail was on screen for at least 0.6 s before the full buildings: ${lowFirst}; otherwise (low and full within 0.6 s of each other, i.e. straight to full): ${noLow}`);
    const tr = seenOnRoute.filter(t => t.trees || t.propTrees);
    const treeD = tr.map(t => Math.min(t.trees?.d ?? 1e9, t.propTrees?.d ?? 1e9));
    L.push(`  trees: a tile's first trees of any kind appeared at: median ${r0(q(treeD, 0.5))} m, p10 ${r0(q(treeD, 0.1))}, min ${r0(Math.min(...treeD))}; closer than 300 m: ${treeD.filter(d => d < 300).length} of ${treeD.length}; closer than 150 m: ${treeD.filter(d => d < 150).length}`);
    const lagTree = seenOnRoute.filter(t => t.bldFull && t.propTrees).map(t => (t.propTrees.t - t.bldFull.t) / 1000);
    if (lagTree.length) L.push(`  street/park trees (props) appear this many seconds after the tile's full buildings: median ${q(lagTree, 0.5).toFixed(1)}, p90 ${q(lagTree, 0.9).toFixed(1)}, max ${Math.max(...lagTree).toFixed(1)}`);
    const farB = seenOnRoute.filter(t => t.farAtLow !== undefined);
    L.push(`  far-city boxes already standing where the low detail arrived: ${farB.filter(t => t.farAtLow).length} of ${farB.length}`);
  }
  L.push(`TILES that reached only low detail during the run: ${lowOnly.length}`);
  // timing: request to data
  const f = (T.fetches || []).filter(x => x.t2 && x.t1), t0 = T.t0abs;
  const during = f.filter(x => x.t0 >= t0);
  if (during.length) {
    L.push(`DOWNLOADS during the run: ${during.length} tiles, ${(during.reduce((a, x) => a + x.bytes, 0) / 1024) | 0} KB; request to first byte median ${r0(q(during.map(x => x.t1 - x.t0), 0.5))} ms, p90 ${r0(q(during.map(x => x.t1 - x.t0), 0.9))}; first byte to parsed json median ${r0(q(during.map(x => x.t2 - x.t1), 0.5))} ms, p90 ${r0(q(during.map(x => x.t2 - x.t1), 0.9))}, max ${r0(Math.max(...during.map(x => x.t2 - x.t1)))}`);
    const wantToData = tiles.filter(t => t.want && t.data && t.want.t > 1000).map(t => t.data.t - t.want.t), dataToLow = tiles.filter(t => t.data && t.low && t.data.t > 1000).map(t => t.low.t - t.data.t), lowToFull = tiles.filter(t => t.low && t.bldFull && t.low.t > 1000 && t.bldFull.t > t.low.t).map(t => t.bldFull.t - t.low.t);
    L.push(`LATENCIES (ms): wanted -> data median ${r0(q(wantToData, 0.5))} p90 ${r0(q(wantToData, 0.9))} max ${r0(Math.max(...wantToData))};  data -> low drawn median ${r0(q(dataToLow, 0.5))} p90 ${r0(q(dataToLow, 0.9))} max ${r0(Math.max(...dataToLow))};  low -> full buildings median ${r0(q(lowToFull, 0.5))} p90 ${r0(q(lowToFull, 0.9))} max ${r0(Math.max(...lowToFull))}`);
  }
  // queue behaviour
  const jobs = c('jobs'), dq = c('downloads_queued'), di = c('downloads_inflight'), vp = c('visible_pending');
  L.push(`QUEUE: building jobs median ${q(jobs, 0.5)} max ${Math.max(...jobs)}; downloads waiting max ${Math.max(...dq)}, in flight max ${Math.max(...di)}; frames with visible tiles still below the detail they want: ${vp.filter(x => x > 0).length} of ${F.length} (${(vp.filter(x => x > 0).length / F.length * 100).toFixed(0)} %), max ${Math.max(...vp)}`);
  // empty-road metric: a frame where nothing but far boxes lies within X m ahead
  for (const X of [300, 450, 600]) { const n = dF.filter(d => d < X).length; L.push(`  frames with something lower than full detail within ${X} m ahead on the route: ${n} of ${F.length} (${(n / F.length * 100).toFixed(0)} %)`); }
  for (const X of [300, 600, 1000]) { const n = dL.filter(d => d < X).length; L.push(`  frames with a point with no low detail (far boxes only) within ${X} m ahead: ${n} of ${F.length} (${(n / F.length * 100).toFixed(0)} %)`); }
  if (T.rec && T.rec.summary) { const s = T.rec.summary; L.push(''); L.push(`REC (src/diag/rec.js): ${s.frames} frames, ${s.fps} fps, stutters ${s.stutters}`); const w = {}; for (const x of (T.rec.stutters || []).filter(x => x.t >= T.t0abs / 1000)) w[x.why] = (w[x.why] || 0) + 1; L.push('  stutter causes: ' + JSON.stringify(w)); for (const x of (T.rec.stutters || []).filter(x => x.t >= T.t0abs / 1000).slice(0, 8)) L.push('  ' + JSON.stringify(x).slice(0, 220)); }
  if (m.errors.length) L.push('PAGE ERRORS: ' + m.errors.join(' | '));
  const txt = L.join('\n'); fs.writeFileSync(path.join(dir, 'summary.txt'), txt + '\n'); return txt;
}
if (process.argv[1] && process.argv[1].endsWith('analyse.mjs')) for (const d of process.argv.slice(2)) console.log(analyse(d) + '\n');
