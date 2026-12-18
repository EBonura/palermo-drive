// Sampled visits only. The gap at this callback belongs to the work submitted
// during the previous draw. Keep only counters, never a trace or coordinates.
export function createFrameProbe(renderer, world, field) {
  const info = renderer.info, gl = renderer.getContext();
  const peek = new Float64Array(5), history = new Float64Array(128);
  let ext, query, pending = false, measuring = false, queryFrame = -1;
  // One reusable asynchronous timer. Measure the random baseline and sparse
  // other draws. Never wait, extrapolate a stale reading or infer GPU from CPU.
  try {
    ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (ext) query = gl.createQuery();
  } catch { query = null; }
  function release() {
    if (query) { try { gl.deleteQuery(query); } catch {} }
    query = null;
  }
  renderer.domElement.addEventListener('webglcontextlost', release, { once: true });

  const row = {};
  const baseline = { kind: 'random' }, stall = { kind: 'stall' };
  let last = NaN, t0, mark, serial = 0, preSum = 0, n = 0, start = 0, target = 3000 + crypto.getRandomValues(new Uint16Array(1))[0] * (13000/65536);
  let stalls = 0, built = -1, programs = 0, textures = 0, switchAge = 0, prevView;
  function reset() {
    last = NaN; n = start = preSum = 0; built = -1;
    // Don't count a tab suspension as the tail of a hitch.
    baseline.frame = stall.frame = 0;
  }
  document.addEventListener('visibilitychange', reset);
  function save(w, gap) {
    Object.assign(w, row);
    w.gpuMs = undefined;
    w.frame = serial;
    w.gap = gap;
    w.pre = n ? preSum / n : undefined;
    w.total = w.count = 0;
  }
  function advance(w, gap) {
    if (!w.frame) return;
    w.total += gap;
    w.count++;
    if (w.total >= 2000) {
      const { frame, total, count, ...payload } = w;
      payload.post = total / count;
      field.probe(payload);
      if (w === baseline) target = Infinity;
      else stalls++;
      w.frame = 0;
    }
  }
  function begin(now, car, view) {
    const gap = now - last;
    last = now;
    if (gap > 0) {
      advance(baseline, gap);
      advance(stall, gap);
      if (!baseline.frame && target <= 0) save(baseline, gap);
      // Capture the largest hitch within each of two separate episodes.
      if (stalls < 2 && gap >= 100 && (!stall.frame || gap > stall.gap)) save(stall, gap);
      // Most recent two seconds, capped at 128 draws.
      while (n && (n === history.length || preSum + gap - history[start] >= 2000)) {
        preSum -= history[start];
        start = (start + 1) % history.length;
        n--;
      }
      preSum += gap;
      history[(start + n) % history.length] = gap;
      n++;
      target -= gap;
    }
    if (query && pending && serial - queryFrame >= 3 && (serial - queryFrame) % 3 === 0) {
      try {
        if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) {
          pending = false;
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
            const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
            if (baseline.frame === queryFrame) baseline.gpuMs = ms;
            if (stall.frame === queryFrame) stall.gpuMs = ms;
          }
        }
      } catch { release(); }
    }
    serial++;
    switchAge = view === prevView ? switchAge + 1 : 0;
    prevView = view; row.view = view < 0 ? 3 : view;  // -1 selects Luntanu
    row.x = field.counts.x; row.z = field.counts.z;
    row.mode = field.counts.mode; row.age = field.counts.age;
    row.speed = Math.abs(car.vf || 0) * 3.6;
    row.traffic = row.crowd = 0;
    t0 = mark = performance.now();
  }
  function phase(key) {
    const t = performance.now();
    row[key] += t - mark;
    mark = t;
  }
  function draw() {
    if (query && !pending && ((target <= 0 && !baseline.frame) || serial % 45 === 0 || switchAge === 0)) {
      try {
        gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        measuring = true;
      } catch { release(); }
    }
    mark = performance.now();
  }
  function end() {
    const t = performance.now();
    if (measuring) {
      try {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        pending = true;
        queryFrame = serial;
      } catch { release(); }
      measuring = false;
    }
    row.draw = t - mark;
    row.cpu = t - t0;
    row.other = Math.max(0, row.cpu - row.draw - row.world - row.traffic - row.crowd - row.physics);
    row.tri = info.render.triangles;
    row.calls = info.render.calls;
    row.pixels = renderer.domElement.width * renderer.domElement.height;
    const p = info.programs?.length || 0, tx = info.memory.textures;
    row.programs = programs ? Math.max(0, p - programs) : 0;
    row.textures = textures ? Math.max(0, tx - textures) : 0;
    programs = p; textures = tx;
    if (world?.peek) {
      world.peek(peek);
      row.tiles = built < 0 ? 0 : Math.max(0, peek[0] - built);
      row.jobs = peek[1] + peek[2];
      built = peek[0];
    }
  }
  return {
    begin, reset, draw, end, phase,
    mark() { mark = performance.now(); },
    physics() { row.physics = 0; phase('physics'); },
    world() { row.world = 0; phase('world'); },
    done() { return target === Infinity && stalls >= 2; },
    dispose() {
      release();
      document.removeEventListener('visibilitychange', reset);
      renderer.domElement.removeEventListener('webglcontextlost', release);
    },
  };
}
