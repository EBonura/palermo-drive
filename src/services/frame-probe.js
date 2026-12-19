// All active visits. The gap at this callback belongs to the work submitted
// during the previous draw. Keep only counters, never a trace or coordinates.
export function createFrameProbe(renderer, world, field) {
  let info = renderer.info, gl = renderer.getContext(), fence = null, queueSupported = false;
  const peek = new Float64Array(5), history = new Float64Array(128);
  let ext, query, pending = false, measuring = false, queryFrame = -1;
  // One reusable asynchronous timer. Measure the random baseline and sparse
  // other draws. Never wait, extrapolate a stale reading or infer GPU from CPU.
  function init() {
    info = renderer.info;
    gl = renderer.getContext();
    queueSupported = field.queueProbe && typeof gl.fenceSync === 'function' && typeof gl.clientWaitSync === 'function';
    try {
      ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      if (ext) query = gl.createQuery();
    } catch { query = null; }
  }
  function clearFence() {
    if (fence) { try { gl.deleteSync(fence); } catch {} }
    fence = null;
  }
  function release() {
    clearFence();
    if (query) { try { gl.deleteQuery(query); } catch {} }
    query = null;
    measuring = pending = false;
  }
  function lost() { release(); reset(); queueSupported = false; }
  function restored() {
    release();
    reset();
    programs = textures = 0;
    init();
  }
  init();
  renderer.domElement.addEventListener('webglcontextlost', lost);
  renderer.domElement.addEventListener('webglcontextrestored', restored);

  // Once per random baseline on devices without GPU timers. A pending
  // fence at the next drawn frame signals queue pressure, not GPU duration:
  // it includes earlier work, driver scheduling and browser delays too.
  let skips = 0, ended = 0, pendingFrames = 0;
  function queueBusy() {
    if (!fence) return undefined;
    try {
      const status = gl.clientWaitSync(fence, 0, 0); // no flush, no wait
      if (status === gl.TIMEOUT_EXPIRED) {
        if (!field.timing || ++pendingFrames >= 3) clearFence();
        return 1;
      }
      clearFence();
      if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) return 0;
    } catch { queueSupported = false; }
    clearFence();
  }

  const row = {};
  const baseline = { kind: 'random' }, stall = { kind: 'stall' };
  let last = NaN, t0, mark, serial = 0, preSum = 0, n = 0, start = 0, target = 3000 + crypto.getRandomValues(new Uint16Array(1))[0] * (13000/65536);
  let cooldown = 0, built = -1, programs = 0, textures = 0, switchAge = 0, prevView;
  function reset() {
    skips = ended = pendingFrames = 0;
    last = NaN; n = start = preSum = 0; built = -1;
    // Don't count a tab suspension as the tail of a hitch.
    baseline.frame = stall.frame = 0;
    if (fence) clearFence();
  }
  document.addEventListener('visibilitychange', reset);
  function save(w, gap) {
    Object.assign(w, row);
    w.gpuMs = undefined;
    if (w === baseline) {
      pendingFrames = 0;
      w.queueBusy = queueBusy();
      if (field.timing) w.queueFrames = w.queueBusy === undefined ? undefined : pendingFrames;
    }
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
      // Jitter the interval so periodic streaming jobs are not permanently
      // sampled at the same offset. Sampling never depends on frame cost.
      if (w === baseline) target = 57000 + Math.random() * 2000;
      else cooldown = 60000;
      w.frame = 0;
    }
  }
  function begin(now, car, view) {
    const gap = now - last;
    last = now;
    if (gap > 0) {
      if (field.timing) {
        const entry = performance.now();
        row.nextEntryMs = Math.max(0, entry - now);
        row.outsideMs = Math.max(0, entry - ended);
        row.skips = skips;
        if (baseline.frame && fence) {
          baseline.queueFrames = queueBusy() === undefined ? undefined : pendingFrames;
          if (baseline.total + gap >= 2000 && fence) {
            clearFence();
            baseline.queueFrames = undefined;
          }
        }
      }
      advance(baseline, gap);
      advance(stall, gap);
      if (!baseline.frame && target <= 0) save(baseline, gap);
      // Capture the largest hitch in a rolling episode. All other gaps still enter the histogram.
      if (cooldown <= 0 && gap >= 100 && (!stall.frame || gap > stall.gap)) save(stall, gap);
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
      cooldown -= gap;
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
    if (pending && serial - queryFrame >= 120) release(); // broken timer: use the fallback next time
    serial++;
    switchAge = view === prevView ? switchAge + 1 : 0;
    prevView = view; row.view = view < 0 ? 3 : view;  // -1 selects Luntanu
    row.x = field.counts.x; row.z = field.counts.z;
    row.mode = field.counts.mode; row.age = field.counts.age;
    row.speed = Math.abs(car.vf || 0) * 3.6;
    row.traffic = row.crowd = 0;
    row.hud = row.geometry = row.vegetation = row.cockpit = row.fx = row.shadow = 0;
    mainCalls = mainTris = 0;
    t0 = mark = performance.now();
    if (field.timing) {
      row.entryMs = Math.max(0, t0 - now);
      skips = 0;
    }
  }
  function phase(key) {
    const t = performance.now();
    row[key] += t - mark;
    mark = t;
  }
  let mainCalls = 0, mainTris = 0, shadowMap, originalShadow, inScene = false;
  // The existing cached shadow renderer can issue multiple passes. Time
  // their CPU submission as one group. Keep mirror draws inside cockpit.
  function timedShadow(lights, scene, camera) {
    if (!inScene) return originalShadow.call(this, lights, scene, camera);
    const start = performance.now();
    try { return originalShadow.call(this, lights, scene, camera); }
    finally { row.shadow += performance.now() - start; }
  }
  function draw() {
    if (renderer.shadowMap?.render && renderer.shadowMap.render !== timedShadow) {
      shadowMap = renderer.shadowMap;
      originalShadow = shadowMap.render;
      shadowMap.render = timedShadow;
    }
    if (query && !pending && ((target <= 0 && !baseline.frame) || serial % 120 === 0 || switchAge === 0)) {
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
    if (!query && queueSupported && target <= 0 && !baseline.frame && !fence) {
      try { fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); }
      catch { queueSupported = false; }
    }
    inScene = false;
    row.draw = Math.max(0, t - mark - row.shadow - row.fx);
    ended = t;
    row.cpu = t - t0;
    row.other = Math.max(0, row.cpu - row.draw - row.world - row.traffic - row.crowd - row.physics
      - row.geometry - row.vegetation - row.hud - row.shadow - row.cockpit - row.fx);
    row.tri = mainTris + info.render.triangles;
    row.calls = mainCalls + info.render.calls;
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
    skip() { if (skips < 65535) skips++; },
    begin, reset, draw, end, phase,
    mark() { mark = performance.now(); },
    physics() { row.physics = 0; phase('physics'); },
    // Attribute each generator slice to its stage at yield. Worker time is
    // asynchronous and is excluded from these main-thread measurements.
    tile(stage, ms) {
      if (stage === 'trees' || stage === 'treeFar') row.vegetation += ms;
      else if (stage && stage !== 'physics' && stage !== 'release' && !stage.startsWith('downgrade')) row.geometry += ms;
    },
    world() {
      row.world = 0;
      phase('world');
      row.world = Math.max(0, row.world - row.geometry - row.vegetation);
    },
    scene() { phase('cockpit'); inScene = true; },
    post(start) { row.fx += performance.now() - start; },
    saveMain() {
      inScene = false;
      // Three resets render counters at the start of the full-screen pass.
      if (info.autoReset) { mainCalls = info.render.calls; mainTris = info.render.triangles; }
    },
    dispose() {
      if (shadowMap?.render === timedShadow) shadowMap.render = originalShadow;
      release();
      document.removeEventListener('visibilitychange', reset);
      renderer.domElement.removeEventListener('webglcontextlost', lost);
      renderer.domElement.removeEventListener('webglcontextrestored', restored);
    },
  };
}
