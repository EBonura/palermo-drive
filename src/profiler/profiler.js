// Palermo Drive Performance Profiler (PDPE), opt-in side module.
// Loaded only by the ?fps / ?profiler query modes. No imports by design: the
// production build can emit this as a separate file without pulling it into app.js.

const HISTORY = 600;             // 10 s at 60 Hz
const RECORD_CAPACITY = 36000;   // 10 min at 60 Hz, allocated only after Record is pressed
const PAINT_MS = 250;            // DOM and GPU-query work is capped at 4 Hz
const GPU_SAMPLE_EVERY = 30;     // asynchronous WebGL timer query, deep mode only
const BUDGETS = [8.33, 16.67, 33.33, 50];
const VERSION = 1;

export function requestedMode(search = location.search) {
  const q = new URLSearchParams(search);
  if (q.has('fps')) return 'fps';
  if (!q.has('profiler')) return 'off';
  const mode = q.get('profiler');
  if (mode === 'off') return 'off';
  return mode === 'deep' ? 'deep' : 'light';
}

const finite = v => Number.isFinite(v) ? v : null;
const short = (v, digits = 1) => Number.isFinite(v) ? v.toFixed(digits) : 'N/A';
const now = () => performance.now();

export function startProfiler({ game, renderer, world, perf, mode = requestedMode() } = {}) {
  if (!renderer || mode === 'off') return null;
  if (mode !== 'fps' && mode !== 'deep') mode = 'light';

  const canvas = renderer.domElement;
  const history = mode === 'fps' ? null : new Float32Array(HISTORY);
  let hAt = 0, hN = 0, lastDrawAt = 0, frameStart = 0, renderCallsThisFrame = 0;
  let renderMsThisFrame = 0, callsThisFrame = 0, trisThisFrame = 0, linesThisFrame = 0;
  let lastCpuMs = null, lastRenderMs = null, lastCalls = null, lastTris = null, lastLines = null;
  let cachedPerf = null, cachedWorld = null, cachedHeap = null, cachedQuality = 'N/A';
  let drawnCount = 0, fpsWindowAt = now(), drawnFps = null, rAFInterval = null, frameN = 0;
  let recording = false, rec = null, recAt = 0, recN = 0;
  let panel = null, pill = null, chart = null, chartCtx = null, info = null, lastPaintAt = 0;
  let destroyed = false, rendererLost = false, gpuExt = null, gpuQuery = null, gpuPending = null, gpuLastMs = null;
  let targetFps = 60;
  const poolStats = { enqueue: 0, dispatch: 0, start: 0, result: 0, cancel: 0, failure: 0, queueMs: null, workerMs: null, totalMs: null, payloadBytes: null, resultBytes: null, workers: null, queued: null, lastTask: 'N/A' };
  const gl = renderer.getContext();

  function readPerf() {
    try {
      const s = perf?.stats?.();
      const r = finite(s?.refreshMs);
      rAFInterval = r && r > 0 ? r : rAFInterval;
      targetFps = s?.state?.mode || 60;
      return s || null;
    } catch { return null; }
  }
  function refreshGpuExtension() {
    if (mode !== 'deep' || rendererLost || !gl?.createQuery) { gpuExt = null; return; }
    try { gpuExt = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } catch { gpuExt = null; }
  }
  refreshGpuExtension();

  function makeSeries() {
    return {
      t: new Float32Array(RECORD_CAPACITY), dt: new Float32Array(RECORD_CAPACITY),
      cpu: new Float32Array(RECORD_CAPACITY), render: new Float32Array(RECORD_CAPACITY),
      gpu: new Float32Array(RECORD_CAPACITY), calls: new Uint32Array(RECORD_CAPACITY),
      tris: new Uint32Array(RECORD_CAPACITY), heapMB: new Float32Array(RECORD_CAPACITY),
      tiles: new Int16Array(RECORD_CAPACITY), queue: new Int16Array(RECORD_CAPACITY),
      ratio: new Float32Array(RECORD_CAPACITY),
    };
  }
  function recordSample(at, dt, cpu, render, calls, tris) {
    if (!recording || !rec || recN >= RECORD_CAPACITY) {
      if (recN >= RECORD_CAPACITY) recording = false;
      return;
    }
    const i = recN++, p = cachedPerf, stats = cachedWorld, heap = cachedHeap;
    rec.t[i] = (at - recAt) / 1000;
    rec.dt[i] = finite(dt) ?? NaN;
    rec.cpu[i] = finite(cpu) ?? NaN;
    rec.render[i] = finite(render) ?? NaN;
    rec.gpu[i] = finite(gpuLastMs) ?? NaN;
    rec.calls[i] = finite(calls) ?? 0;
    rec.tris[i] = finite(tris) ?? 0;
    rec.heapMB[i] = heap == null ? NaN : heap / 1048576;
    rec.tiles[i] = Number.isFinite(stats?.tiles) ? Math.min(32767, stats.tiles) : -1;
    rec.queue[i] = Number.isFinite(stats?.queued) ? Math.min(32767, stats.queued) : -1;
    rec.ratio[i] = finite(p?.ratio) ?? NaN;
  }
  function heapBytes() {
    try { return finite(performance.memory?.usedJSHeapSize); } catch { return null; }
  }
  function beginGpuQuery() {
    if (mode !== 'deep' || !gpuExt || gpuQuery || gpuPending || frameN % GPU_SAMPLE_EVERY) return;
    try {
      gpuQuery = gl.createQuery();
      if (!gpuQuery) return;
      gl.beginQuery(gpuExt.TIME_ELAPSED_EXT, gpuQuery);
    } catch { gpuQuery = null; gpuExt = null; }
  }
  function finishGpuQuery() {
    if (!gpuQuery || !gpuExt) return;
    try {
      gl.endQuery(gpuExt.TIME_ELAPSED_EXT);
      gpuPending = gpuQuery;
      gpuQuery = null;
    } catch { gpuQuery = null; gpuExt = null; }
  }
  function discardGpuQuery() {
    if (!gpuQuery) return;
    try { gl.endQuery(gpuExt.TIME_ELAPSED_EXT); gl.deleteQuery(gpuQuery); } catch { /* context lost */ }
    gpuQuery = null;
  }
  function pollGpu() {
    if (!gpuPending || !gpuExt || rendererLost) return;
    try {
      if (!gl.getQueryParameter(gpuPending, gl.QUERY_RESULT_AVAILABLE)) return;
      const disjoint = gl.getParameter(gpuExt.GPU_DISJOINT_EXT);
      gpuLastMs = disjoint ? null : gl.getQueryParameter(gpuPending, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(gpuPending);
      gpuPending = null;
    } catch { gpuLastMs = null; gpuPending = null; gpuExt = null; }
  }

  // Wrap only this renderer instance, and only while the opt-in side module is loaded.
  // The wrapper is a couple of timestamps around actual submissions; it never reads pixels.
  const originalRender = renderer.render;
  const profiledRender = function (scene, camera) {
    const prior = renderer.info?.render;
    const priorCalls = prior?.calls || 0, priorTris = prior?.triangles || 0, priorLines = prior?.lines || 0;
    const t0 = now();
    try { return originalRender.call(this, scene, camera); }
    finally {
      const dt = now() - t0;
      if (frameStart) {
        renderCallsThisFrame++;
        renderMsThisFrame += dt;
        const r = renderer.info?.render;
        const delta = renderer.info?.autoReset === false;
        if (r) {
          callsThisFrame += Math.max(0, (r.calls || 0) - (delta ? priorCalls : 0));
          trisThisFrame += Math.max(0, (r.triangles || 0) - (delta ? priorTris : 0));
          linesThisFrame += Math.max(0, (r.lines || 0) - (delta ? priorLines : 0));
        }
      }
    }
  };
  renderer.render = profiledRender;

  function beginFrame(rafNow) {
    if (destroyed) return;
    frameStart = now();
    renderCallsThisFrame = renderMsThisFrame = callsThisFrame = trisThisFrame = linesThisFrame = 0;
    frameN++;
    if (!rAFInterval && Number.isFinite(rafNow) && lastDrawAt) {
      const d = rafNow - lastDrawAt;
      if (d > 3 && d < 100) rAFInterval = rAFInterval ? Math.min(rAFInterval, d) : d;
    }
    beginGpuQuery();
  }
  function endFrame(rafNow, skipped = false) {
    if (destroyed) return;
    if (!skipped && renderCallsThisFrame > 0) finishGpuQuery(); else discardGpuQuery();
    const t1 = now();
    let didDraw = false, drawAt = t1, dt = null;
    if (!skipped && renderCallsThisFrame > 0) {
      drawAt = Number.isFinite(rafNow) ? rafNow : t1;
      dt = lastDrawAt ? drawAt - lastDrawAt : null;
      lastDrawAt = drawAt;
      drawnCount++;
      if (history && dt != null && dt >= 0 && dt < 1000) { history[hAt] = dt; hAt = (hAt + 1) % HISTORY; hN = Math.min(HISTORY, hN + 1); }
      lastRenderMs = finite(renderMsThisFrame);
      lastCalls = callsThisFrame; lastTris = trisThisFrame; lastLines = linesThisFrame;
      didDraw = true;
    }
    if (t1 - fpsWindowAt >= 1000) {
      drawnFps = drawnCount * 1000 / (t1 - fpsWindowAt);
      drawnCount = 0; fpsWindowAt = t1;
    }
    if (!lastPaintAt || t1 - lastPaintAt >= PAINT_MS) { lastPaintAt = t1; paint(); }
    if (didDraw) {
      const cpu = frameStart ? now() - frameStart : null;
      lastCpuMs = finite(cpu);
      const before = recN;
      recordSample(drawAt, dt, cpu, renderMsThisFrame, callsThisFrame, trisThisFrame);
      // Include the typed-array record write in the captured callback cost as well.
      const completeCpu = frameStart ? now() - frameStart : cpu;
      lastCpuMs = finite(completeCpu);
      if (recording && recN > before) rec.cpu[recN - 1] = completeCpu;
    }
    frameStart = 0;
  }

  function quantiles() {
    if (!history || !hN) return { mean: null, p95: null, p99: null, low1: null, over: 0 };
    const a = [];
    for (let j = 0; j < hN; j++) a.push(history[(hAt - hN + j + HISTORY) % HISTORY]);
    let sum = 0, over = 0;
    for (const v of a) { sum += v; if (v > 1000 / targetFps) over++; }
    a.sort((x, y) => x - y);
    const at = p => a[Math.min(a.length - 1, Math.floor((a.length - 1) * p))];
    const tailStart = Math.floor(a.length * 0.99);
    let tail = 0; for (let i = tailStart; i < a.length; i++) tail += a[i];
    const low1 = tail / Math.max(1, a.length - tailStart);
    return { mean: sum / hN, p95: at(0.95), p99: at(0.99), low1: low1 > 0 ? 1000 / low1 : null, over };
  }
  function worldStats() {
    try { return world?.stats?.() || null; } catch { return null; }
  }
  function qualityLabel() {
    try { return perf?.hud?.() || 'N/A'; } catch { return 'N/A'; }
  }
  function drawChart() {
    if (!chartCtx || !chart) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = chart.width / dpr, h = chart.height / dpr;
    chartCtx.clearRect(0, 0, w, h);
    const scale = w / Math.max(1, HISTORY - 1);
    const max = 50;
    chartCtx.font = `${Math.max(9, Math.round(10 * devicePixelRatio))}px system-ui`;
    for (const ms of BUDGETS) {
      const y = h - Math.min(max, ms) / max * h;
      chartCtx.strokeStyle = ms === 16.67 ? 'rgba(255,255,255,.28)' : 'rgba(255,255,255,.12)';
      chartCtx.setLineDash(ms === 16.67 ? [] : [4, 4]);
      chartCtx.beginPath(); chartCtx.moveTo(0, y); chartCtx.lineTo(w, y); chartCtx.stroke();
      chartCtx.fillStyle = 'rgba(255,255,255,.58)'; chartCtx.fillText(`${ms} ms`, 4, Math.max(10, y - 2));
    }
    chartCtx.setLineDash([]);
    if (!hN) return;
    chartCtx.strokeStyle = '#ff6e9c'; chartCtx.lineWidth = 1.5; chartCtx.beginPath();
    for (let j = 0; j < hN; j++) {
      const v = history[(hAt - hN + j + HISTORY) % HISTORY];
      const x = w - (hN - j) * scale;
      const y = h - Math.min(max, v) / max * h;
      if (!j) chartCtx.moveTo(x, y); else chartCtx.lineTo(x, y);
    }
    chartCtx.stroke();
  }
  function metricsText() {
    const q = quantiles(), ws = cachedWorld, stats = cachedPerf;
    const heap = cachedHeap;
    const ratio = finite(stats?.ratio);
    const interval = rAFInterval ? `${short(1000 / rAFInterval, 0)} Hz (${short(rAFInterval, 2)} ms)` : 'N/A';
    const target = `${targetFps} FPS`;
    const cpuMs = finite(lastCpuMs), renderMs = finite(lastRenderMs);
    return [
      `DRAWN FPS  ${short(drawnFps, 1)}     TARGET  ${target}`,
      `REFRESH  ${interval}     FRAME  ${short(q.mean, 2)} ms  P95 ${short(q.p95, 2)}  P99 ${short(q.p99, 2)}`,
      `CPU FRAME  ${short(cpuMs, 2)} ms     RENDER CPU  ${short(renderMs, 2)} ms     GPU  ${short(gpuLastMs, 2)} ms`,
      `1% LOW  ${short(q.low1, 1)} FPS     OVER BUDGET  ${q.over}/${hN}`,
      `DRAW CALLS  ${short(lastCalls, 0)}     TRIANGLES  ${lastTris == null ? 'N/A' : (lastTris / 1000).toFixed(1) + 'k'}${lastLines ? `     LINES ${lastLines}` : ''}`,
      `HEAP  ${heap == null ? 'N/A' : (heap / 1048576).toFixed(1) + ' MB'}     GEOMETRIES  ${renderer.info?.memory?.geometries ?? 'N/A'}     TEXTURES  ${renderer.info?.memory?.textures ?? 'N/A'}`,
      `TILES  ${Number.isFinite(ws?.tiles) ? ws.tiles : 'N/A'}     QUEUE  ${Number.isFinite(ws?.queued) ? ws.queued : 'N/A'}     WORKERS BUSY  ${poolStats.workers ?? 'N/A'}`,
      `POOL  Q ${poolStats.queued ?? 'N/A'}  WORKERS ${poolStats.workers ?? 'N/A'}  LAST ${poolStats.lastTask}  QUEUE/RUN/TOTAL ${short(poolStats.queueMs, 1)}/${short(poolStats.workerMs, 1)}/${short(poolStats.totalMs, 1)} ms`,
      `POOL EVENTS  ENQ ${poolStats.enqueue} DISPATCH ${poolStats.dispatch} START ${poolStats.start} RESULT ${poolStats.result} CANCEL ${poolStats.cancel} FAIL ${poolStats.failure}  BYTES ${poolStats.payloadBytes == null ? 'N/A' : poolStats.payloadBytes}/${poolStats.resultBytes == null ? 'N/A' : poolStats.resultBytes}`,
      `QUALITY  ${cachedQuality.replace(/\n/g, ' · ')}${ratio == null ? '' : `     RATIO ${ratio.toFixed(2)}x (${canvas.width}×${canvas.height})`}`,
      `MODE  ${mode.toUpperCase()}${recording ? `  ·  REC ${recN}/${RECORD_CAPACITY}` : ''}`,
    ].join('\n');
  }
  function paint() {
    if (destroyed || document.hidden) return;
    if (mode === 'fps') {
      cachedPerf = readPerf();
      pill.textContent = `FPS ${short(drawnFps, 0)} / ${targetFps}`;
      return;
    }
    pollGpu();
    cachedPerf = readPerf(); cachedWorld = worldStats(); cachedHeap = heapBytes(); cachedQuality = qualityLabel();
    info.textContent = metricsText();
    drawChart();
  }
  function poolEvent(event) {
    if (!event || typeof event.type !== 'string') return;
    if (Object.prototype.hasOwnProperty.call(poolStats, event.type)) poolStats[event.type]++;
    for (const key of ['queueMs', 'workerMs', 'totalMs', 'payloadBytes', 'resultBytes', 'workers', 'queued']) if (Number.isFinite(event[key])) poolStats[key] = event[key];
    if (typeof event.name === 'string') poolStats.lastTask = event.name.slice(0, 32);
  }
  function element(tag, cls, text) {
    const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el;
  }
  const style = element('style', 'pd-profile-style');
  if (mode === 'fps') {
    style.textContent = '#pd-profiler-pill{position:fixed;z-index:2147483001;top:max(88px,calc(env(safe-area-inset-top) + 84px));right:max(10px,env(safe-area-inset-right));padding:5px 8px;border:1px solid #784154;border-radius:7px;background:rgba(18,9,14,.9);color:#fff;font:700 12px ui-monospace,monospace;touch-action:manipulation}@media(max-width:600px){#pd-profiler-pill{top:max(72px,calc(env(safe-area-inset-top) + 64px))}}';
    document.head.appendChild(style);
    pill = element('div', '', 'FPS N/A / 60'); pill.id = 'pd-profiler-pill';
    document.body.appendChild(pill);
    const onFpsVisibility = () => { if (!document.hidden) paint(); };
    document.addEventListener('visibilitychange', onFpsVisibility);
    paint();
    return {
      mode, beginFrame, endFrame,
      dispose() {
        if (destroyed) return;
        destroyed = true;
        if (window.__pdProfiler?.mode === 'fps') window.__pdProfiler = null;
        if (renderer.render === profiledRender) renderer.render = originalRender;
        document.removeEventListener('visibilitychange', onFpsVisibility);
        pill.remove(); style.remove();
      },
    };
  }
  function exportJson() {
    const n = recN;
    const rows = [];
    for (let i = 0; i < n; i++) rows.push({ t: rec.t[i], frameMs: finite(rec.dt[i]), cpuMs: finite(rec.cpu[i]), rendererCpuMs: finite(rec.render[i]), gpuMs: finite(rec.gpu[i]), drawCalls: rec.calls[i], triangles: rec.tris[i], heapMB: finite(rec.heapMB[i]), tiles: rec.tiles[i] < 0 ? null : rec.tiles[i], queue: rec.queue[i] < 0 ? null : rec.queue[i], pixelRatio: finite(rec.ratio[i]) });
    let glInfo = null;
    try { glInfo = { vendor: gl.getParameter(gl.VENDOR), renderer: gl.getParameter(gl.RENDERER), version: gl.getParameter(gl.VERSION) }; } catch { /* context lost */ }
    const versionMeta = document.querySelector('meta[name="pd-version"]');
    const out = { format: 'palermo-drive-profiler', version: VERSION, mode, createdAt: new Date().toISOString(), buildId: versionMeta?.content || null, buildName: versionMeta?.dataset?.name || null,
      environment: { userAgent: navigator.userAgent, viewport: [innerWidth, innerHeight], devicePixelRatio, webgl: glInfo },
      summary: { fpsDrawn: finite(drawnFps), targetFps, refreshMs: finite(rAFInterval), frame: quantiles(), heapMB: heapBytes() == null ? null : heapBytes() / 1048576, quality: qualityLabel() },
      recorderSummary: (() => { try { return window.__pdRec?.analyse?.()?.summary || null; } catch { return null; } })(),
      workerPool: { ...poolStats },
      samples: rows, note: 'Drawn FPS counts JavaScript renderer submissions observed by this module. The browser does not expose display presentation confirmation. GPU time is asynchronous and sampled in deep mode; null means unavailable.' };
    const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), a = element('a');
    a.href = url; a.download = `palermo-drive-profiler-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  function startRecording() { rec = makeSeries(); recN = 0; recAt = now(); recording = true; paint(); }
  function stopRecording() { recording = false; paint(); }
  function reset() { recording = false; rec = null; recN = 0; hAt = hN = 0; history.fill(0); lastDrawAt = 0; drawnFps = null; drawnCount = 0; fpsWindowAt = now(); paint(); }

  style.textContent = `
#pd-profiler{position:fixed;z-index:2147483000;top:max(88px,calc(env(safe-area-inset-top) + 84px));right:max(10px,env(safe-area-inset-right));width:min(420px,calc(100vw - 20px));max-height:70svh;overflow:auto;box-sizing:border-box;padding:10px;border:1px solid rgba(255,255,255,.2);border-radius:12px;background:rgba(18,9,14,.94);color:#fff;font:12px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;box-shadow:0 8px 32px #0008;backdrop-filter:blur(8px);touch-action:manipulation}
#pd-profiler[hidden],#pd-profiler-pill[hidden]{display:none}
#pd-profiler .pd-head{display:flex;align-items:center;gap:8px;margin-bottom:6px;color:#ff9db8;font:700 13px/1.2 system-ui,sans-serif}
#pd-profiler .pd-head span{flex:1}
#pd-profiler .pd-info{white-space:pre-wrap;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
#pd-profiler canvas{display:block;width:100%;height:94px;margin:7px 0 4px;border-radius:6px;background:#100b0e}
#pd-profiler .pd-controls{display:flex;flex-wrap:wrap;gap:6px}
#pd-profiler button,#pd-profiler-pill{border:1px solid #784154;border-radius:7px;background:#3a1d2a;color:#fff;padding:6px 9px;font:600 12px system-ui,sans-serif;cursor:pointer;touch-action:manipulation}
#pd-profiler button:active,#pd-profiler-pill:active{background:#74334b}
#pd-profiler-pill{position:fixed;z-index:2147483001;top:max(88px,calc(env(safe-area-inset-top) + 84px));right:max(10px,env(safe-area-inset-right));padding:5px 8px;background:rgba(18,9,14,.9);font:700 12px ui-monospace,monospace}
@media(max-width:600px){#pd-profiler{top:max(72px,calc(env(safe-area-inset-top) + 64px));max-height:62svh;padding:8px;font-size:10px}#pd-profiler canvas{height:72px}#pd-profiler-pill{top:max(72px,calc(env(safe-area-inset-top) + 64px))}}
`;
  document.head.appendChild(style);
  pill = element('button', '', 'PDPE'); pill.id = 'pd-profiler-pill'; pill.hidden = mode !== 'fps';
  panel = element('section'); panel.id = 'pd-profiler'; panel.hidden = mode === 'fps';
  const head = element('div', 'pd-head'); head.append(element('span', '', `PALERMO DRIVE PROFILER · ${mode.toUpperCase()}`));
  const hide = element('button', '', 'Hide');
  const reopen = () => { panel.hidden = false; pill.hidden = true; };
  hide.addEventListener('click', e => { e.stopPropagation(); panel.hidden = true; pill.hidden = false; });
  head.appendChild(hide);
  info = element('div', 'pd-info', 'Collecting first rendered frame…');
  chart = element('canvas');
  const controls = element('div', 'pd-controls');
  const recButton = element('button', '', 'Record');
  const stopButton = element('button', '', 'Stop');
  const resetButton = element('button', '', 'Reset');
  const exportButton = element('button', '', 'Export JSON');
  recButton.addEventListener('click', e => { e.stopPropagation(); startRecording(); recButton.disabled = true; stopButton.disabled = false; });
  stopButton.addEventListener('click', e => { e.stopPropagation(); stopRecording(); recButton.disabled = false; stopButton.disabled = true; });
  resetButton.addEventListener('click', e => { e.stopPropagation(); reset(); recButton.disabled = false; stopButton.disabled = true; });
  exportButton.addEventListener('click', e => { e.stopPropagation(); exportJson(); });
  stopButton.disabled = true;
  controls.append(recButton, stopButton, resetButton, exportButton);
  panel.append(head, info, chart, controls);
  if (mode !== 'fps') document.body.appendChild(panel);
  document.body.appendChild(pill);
  pill.addEventListener('click', e => { e.stopPropagation(); if (mode === 'fps') { panel.hidden = !panel.hidden; } else reopen(); });
  for (const el of [panel, pill]) for (const ev of ['pointerdown', 'touchstart', 'mousedown']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });

  function sizeChart() {
    if (!chart) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(240, chart.clientWidth || 300), h = Math.max(56, chart.clientHeight || 94);
    chart.width = Math.round(w * dpr); chart.height = Math.round(h * dpr);
    chartCtx = chart.getContext('2d'); chartCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Canvas coordinates use CSS pixels after the transform.
  }
  if (mode !== 'fps') requestAnimationFrame(sizeChart);
  window.addEventListener('resize', sizeChart, { passive: true });
  const onLost = e => { rendererLost = true; gpuExt = null; gpuQuery = gpuPending = null; gpuLastMs = null; if (mode !== 'fps') { info.textContent = 'WebGL context lost · GPU N/A'; } };
  const onRestored = () => { rendererLost = false; refreshGpuExtension(); };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  const onVisibility = () => { if (!document.hidden) paint(); };
  document.addEventListener('visibilitychange', onVisibility);
  paint();

  return {
    mode, beginFrame, endFrame,
    poolEvent,
    stopRecording, startRecording, reset, exportJson,
    dispose() {
      if (destroyed) return;
      destroyed = true;
      if (window.__pdProfiler?.poolEvent === poolEvent) window.__pdProfiler = null;
      if (renderer.render === profiledRender) renderer.render = originalRender;
      window.removeEventListener('resize', sizeChart);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      panel?.remove(); pill?.remove(); style.remove();
      try { if (gpuPending) gl.deleteQuery(gpuPending); if (gpuQuery) gl.deleteQuery(gpuQuery); } catch { /* context lost */ }
    },
  };
}
