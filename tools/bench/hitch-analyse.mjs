// Matches the long frames of a hitch.mjs run to what the main thread did in them (trace events + V8 CPU profile samples).
//   node hitch-analyse.mjs DIR [...]      (DIR holds frames.json and trace.json from hitch.mjs)
import fs from 'node:fs';
import path from 'node:path';

const SHADER = new Set(['linkProgram', 'compileShader', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'validateProgram', 'attachShader', 'bindAttribLocation']);
const UPLOAD = new Set(['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'generateMipmap', 'createImageBitmap', 'compressedTexImage2D', 'texStorage2D', 'texStorage3D', 'uploadTexture', 'initTexture']);
const GLDRAW = new Set(['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'flush', 'finish', 'readPixels', 'clientWaitSync', 'getError']);
const SUB = [   // path of the leaf-most application frame > subsystem
  [/src\/signage\//, 'signage'], [/src\/traffic\//, 'traffic'], [/pedestrian|src\/crowd|src\/streetlife\/crowd/, 'pedestrians'], [/src\/streetlife\//, 'streetlife'],
  [/src\/props\//, 'props'], [/src\/buildings\//, 'buildings'], [/src\/city\/world\.js/, 'world.js'], [/src\/city\//, 'city'], [/minimap/i, 'minimap'], [/src\/audio|audio/i, 'audio'],
  [/src\/ui\/|hud|src\/ui/i, 'ui'], [/src\/render\/warm/, 'warm'], [/src\/render\//, 'render'], [/src\/environment\//, 'environment'], [/src\/player\//, 'player'], [/src\/vehicle|src\/physics/, 'player'], [/src\/missions\//, 'missions'],
  [/src\/roads\//, 'roads'], [/src\/terrain\/|src\/sea/, 'terrain'], [/src\/main\.js/, 'main.js'], [/src\/diag\//, 'diag'], [/src\//, 'src-other'],
];
const GLNAMES = n => SHADER.has(n) ? 'shader' : UPLOAD.has(n) ? 'upload' : GLDRAW.has(n) ? 'gl-draw' : null;
const q = (a, f) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(f * s.length))]; };
const r1 = v => Math.round(v * 10) / 10;

export function attribute(OUT, { frames, events, label }) {
  // the main thread: the one that wrote the 'hf' marks
  const marks = events.filter(e => e.name === 'hf' && (e.cat || '').includes('blink.user_timing')).sort((a, b) => a.ts - b.ts);
  if (!marks.length) { console.log('no frame marks in the trace'); return; }
  const pid = marks[0].pid, tid = marks[0].tid, mk = marks.filter(m => m.pid === pid && m.tid === tid);
  const n = Math.min(mk.length, frames.length), off = mk.length - n, foff = frames.length - n;   // align from the end (the trace may have started a frame earlier)
  const iv = [], win = [];
  for (let i = 1; i < n; i++) { iv.push((mk[off + i].ts - mk[off + i - 1].ts) / 1000); win.push([mk[off + i - 1].ts, mk[off + i].ts]); }   // the interval of the callbacks (the mark is made at the end of the page's rAF work)
  // main thread tasks
  const tasks = events.filter(e => e.pid === pid && e.tid === tid && e.ph === 'X' && e.name === 'RunTask').sort((a, b) => a.ts - b.ts);
  const named = events.filter(e => e.pid === pid && e.tid === tid && e.ph === 'X' && e.dur);
  // profile samples of that thread
  const prof = new Map();
  for (const e of events) {
    if (e.name === 'Profile' && e.pid === pid) { prof.set(e.id || (e.id2 && e.id2.local), { start: e.args.data.startTime, nodes: new Map(), samples: [], deltas: [], tid: e.tid }); }
  }
  for (const e of events) {
    if (e.name !== 'ProfileChunk' || e.pid !== pid) continue;
    const pr = prof.get(e.id || (e.id2 && e.id2.local)); if (!pr) continue;
    const d = e.args.data, cp = d.cpuProfile || {};
    for (const nd of cp.nodes || []) pr.nodes.set(nd.id, nd);
    for (const s of cp.samples || []) pr.samples.push(s);
    for (const t of d.timeDeltas || []) pr.deltas.push(t);
  }
  let P = null; for (const v of prof.values()) if (v.tid === tid && (!P || v.samples.length > P.samples.length)) P = v;
  const classify = (pr, nid) => {   // leaf to root: the GL call, else the leaf-most application frame
    let gl = null, app = null, three = false, gc = false, first = true; const chain = [];
    for (let id = nid, guard = 0; id !== undefined && guard < 200; guard++) {
      const nd = pr.nodes.get(id); if (!nd) break; const cf = nd.callFrame, fn = cf.functionName || '', url = cf.url || '';
      if (first && (fn === '(garbage collector)')) gc = true; first = false;
      if (!gl) { const g = GLNAMES(fn); if (g) gl = g; }
      if (url) { if (/three(\.module|\.min)?\.js|three\.core|three\.webgpu|\/three\//.test(url)) { if (!app) three = true; } else if (/\/src\/|tools\//.test(url)) { const f = url.replace(/^.*\/(src\/[^?]*)/, '$1').replace(/\?.*/, ''); if (!app) app = { fn: fn || '(anon)', file: f, line: cf.lineNumber }; if (chain.length < 7) chain.push(f.replace(/^src\//, '').replace(/\.js$/, '') + ':' + (fn || '(anon)')); } }
      id = nd.parent;
    }
    return { gl, app, three, gc, chain };
  };
  const ncls = new Map(); // node id > classification (memo)
  const samples = [];   // [t_us, dur_us, cause, key]
  if (P) {
    let t = P.start; const nodeCache = new Map();
    for (let i = 0; i < P.samples.length; i++) {
      t += P.deltas[i] || 0; const nid = P.samples[i], dur = Math.min(P.deltas[i + 1] || 1000, 5000);
      let c = nodeCache.get(nid); if (!c) { c = classify(P, nid); nodeCache.set(nid, c); }
      const nd = P.nodes.get(nid), fn = nd ? nd.callFrame.functionName : '';
      let cause, key;
      if (fn === '(idle)' || fn === '(program)' && false) { cause = 'idle'; key = ''; }
      else if (c.gc || fn === '(garbage collector)') { cause = 'gc'; key = 'gc'; }
      else if (c.gl === 'shader') { cause = 'shader compile/link'; key = (c.app ? c.app.file + ':' + c.app.fn : 'three') + ' > ' + fn; }
      else if (c.gl === 'upload') { cause = 'upload (buffer/texture)'; key = (c.app ? c.app.file + ':' + c.app.fn : 'three') + ' > ' + fn; }
      else if (c.app) { cause = SUB.find(s => s[0].test(c.app.file))[1]; key = c.chain.slice(0, 4).join(' < ') + (c.three ? ' (via three)' : '') + (c.gl ? ' [' + c.gl + ']' : ''); }
      else if (c.three) { cause = 'three (no app frame)'; key = fn; }
      else { cause = fn === '(program)' ? 'native/other' : 'other'; key = fn; }
      if (c.gl === 'gl-draw' && cause !== 'shader compile/link' && cause !== 'upload (buffer/texture)') key += ' [gl-draw]';
      samples.push([t, dur, cause, key]);
    }
  }
  // per long frame
  const rows = [];
  let si = 0;
  for (let i = 0; i < iv.length; i++) {
    if (iv[i] <= 33) continue;
    const [a, b] = win[i], by = {}, keys = {};
    // events: GC and compile from the trace, cross-check
    let gcEv = 0, busy = 0;
    for (const t of tasks) { if (t.ts + t.dur < a) continue; if (t.ts > b) break; busy += Math.min(b, t.ts + t.dur) - Math.max(a, t.ts); }
    for (const e of named) { if (e.ts + e.dur < a || e.ts > b) continue; if (/^(MinorGC|MajorGC|V8\.GC_.*Incremental|BlinkGC)/.test(e.name) && e.dur) gcEv += Math.min(b, e.ts + e.dur) - Math.max(a, e.ts); }
    while (si > 0 && samples[si - 1][0] >= a) si--;
    for (let k = si; k < samples.length; k++) { const s = samples[k]; if (s[0] < a) { si = k; continue; } if (s[0] > b) break; by[s[2]] = (by[s[2]] || 0) + s[1] / 1000; keys[s[2] + '|' + s[3]] = (keys[s[2] + '|' + s[3]] || 0) + s[1] / 1000; }
    delete by.idle;
    const total = iv[i], profBusy = Object.values(by).reduce((x, y) => x + y, 0);
    by.wait = Math.max(0, total - Math.max(profBusy, busy / 1000));   // the main thread had nothing to do: the frame waited for the GPU, the compositor or vsync
    let top = null, tv = 0; for (const [k, v] of Object.entries(by)) if (v > tv) { tv = v; top = k; }
    const topKeys = Object.entries(keys).filter(([k]) => k.startsWith(top + '|')).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => k.split('|')[1] + ' ' + r1(v));
    rows.push({ i, t: r1((win[i][1] - mk[off].ts) / 1e6), ms: r1(total), top, topMs: r1(tv), topKeys, gcEv: r1(gcEv / 1000), busyMs: r1(busy / 1000), by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, r1(v)])) });
  }
  // the table
  const S = a => a.reduce((x, y) => x + y, 0);
  const sorted = [...iv];
  const sum = `${label}: ${iv.length} frames, p50 ${r1(q(sorted, .5))} p99 ${r1(q(sorted, .99))} ms, >33: ${iv.filter(x => x > 33).length}, >50: ${iv.filter(x => x > 50).length}, worst ${r1(Math.max(...iv))} ms${P ? '' : ' (no CPU profile)'}`;
  console.log('\n' + sum);
  const out = { summary: sum, rows };
  for (const th of [36, 50]) {
    const R = rows.filter(r => r.ms > th), T = {};
    for (const r of R) { const e = T[r.top] || (T[r.top] = { n: 0, tot: 0, worst: 0, keys: {} }); e.n++; e.tot += r.topMs; e.worst = Math.max(e.worst, r.ms); for (const k of r.topKeys) { const nm = k.replace(/ [0-9.]+$/, ''); e.keys[nm] = (e.keys[nm] || 0) + 1; } }
    console.log(`  frames over ${th} ms by dominant cause (n, ms of that cause in those frames, worst frame ms)`);
    for (const [k, e] of Object.entries(T).sort((a, b) => b[1].tot - a[1].tot)) console.log(`    ${k.padEnd(26)} n=${String(e.n).padStart(3)}  ${String(r1(e.tot)).padStart(7)} ms  worst ${String(r1(e.worst)).padStart(6)}   ${Object.entries(e.keys).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]).join(' | ')}`);
    out['table' + th] = T;
  }
  for (const th of [36, 50]) {
    const R = rows.filter(r => r.ms > th), T = {};
    for (const r of R) for (const [k, v] of Object.entries(r.by)) { const e = T[k] || (T[k] = { n: 0, tot: 0, worst: 0 }); if (v >= 5) e.n++; e.tot += v; e.worst = Math.max(e.worst, v); }
    console.log(`  all time in frames over ${th} ms (${R.length}) by cause: frames where it took >= 5 ms, total ms, worst ms in one frame`);
    for (const [k, e] of Object.entries(T).sort((a, b) => b[1].tot - a[1].tot)) console.log(`    ${k.padEnd(26)} n=${String(e.n).padStart(3)}  ${String(r1(e.tot)).padStart(7)} ms  worst ${String(r1(e.worst)).padStart(6)}`);
  }
  console.log('  long frames (>33):');
  for (const r of rows.slice(0, 80)) console.log(`    t=${String(r.t).padStart(6)} ${String(r.ms).padStart(6)} ms  ${r.top} ${r.topMs}  (${r.topKeys.join('; ')})  busy ${r.busyMs} gc ${r.gcEv}`);
  fs.writeFileSync(path.join(OUT, 'hitch.json'), JSON.stringify(out));
}

if (process.argv[1] && process.argv[1].endsWith('hitch-analyse.mjs')) for (const d of process.argv.slice(2)) {
  const F = JSON.parse(fs.readFileSync(path.join(d, 'frames.json'), 'utf8')), events = JSON.parse(fs.readFileSync(path.join(d, 'trace.json'), 'utf8'));
  attribute(d, { frames: F.frames, events, label: d });
}
