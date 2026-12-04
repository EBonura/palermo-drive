const QUATTRO_CANTI = { at: [15, 5], heading: 0 };
const LIBERTA = { coordinates: [38.1387821, 13.3465045], heading: -2.58 };
const MONDELLO = { at: [-3033.1, -10177.4], heading: -1.07 };
const NIGHT = { at: [-729.34, -943.18], heading: -2.86, hour: 23 };
const DRIVE = [[38.1199, 13.3573], [38.1247846, 13.3559943], [38.1315626, 13.3522947],
  [38.1387821, 13.3465045], [38.146826, 13.3433865]];

export const scenes = {
  B: { name: 'Quattro Canti', place: QUATTRO_CANTI },
  C: { name: 'Via Libertà', place: LIBERTA },
  D: { name: 'High-speed district streaming', place: { coordinates: DRIVE[0] } },
  E: { name: 'Mondello', place: MONDELLO },
  F: { name: 'Night around Krust', place: NIGHT },
  G: { name: 'Pedestrian exit, walk and re-entry', place: { at: [17.5, 0], heading: 0 } },
  H: { name: 'Repeated district visits', place: QUATTRO_CANTI },
  I: { name: 'Quattro Canti with CDP CPU throttling', place: QUATTRO_CANTI },
};

async function go(page, place) {
  const pose = await page.evaluate(({ at, coordinates, heading, hour = 12 }) => {
    const g = window.game;
    if (!g?.world?.teleport || !g.renderer) throw new Error('debug world or renderer unavailable');
    const [x, z] = at || g.proj(...coordinates);
    g.dayNight?.jumpTo(hour);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('tile teleport timed out')), 30000);
      g.world.teleport(x, z, () => {
        clearTimeout(timer);
        g.placeAt(x, z, heading);
        requestAnimationFrame(() => requestAnimationFrame(() => resolve([x, z])));
      });
    });
  }, place);
  await page.waitForFunction(([x, z]) => {
    const world = game.world;
    return world.visiblePending?.() === 0 && (!world.detailAt || world.detailAt(x, z) === 2);
  }, { timeout: 30000, polling: 150 }, pose);
  if (place.hour === 23) {
    await page.waitForFunction(() => {
      const g = window.game;
      return g?.dayNight?.lampsBuilt === true && g.dayNight.time.night > 0.5
        && g.scene.children.some(o => o.visible && Math.hypot(o.position.x + 732.7, o.position.z + 954.7) < 0.2
          && o.children.some(child => child.visible && child.material?.isMeshBasicMaterial
            && child.position.z === 0.1 && child.geometry?.parameters?.width === 2.2
            && child.geometry.parameters.height === 2.8));
    },
      { timeout: 15000, polling: 150 });
  }
}

function resourceCensus() {
  const g = window.game;
  const materials = new Set();
  let meshObjects = 0;
  let instancedObjects = 0;
  let instanceCount = 0;
  g.scene.traverseVisible(object => {
    if (!object.material) return;
    meshObjects += Number(Boolean(object.isMesh));
    if (object.isInstancedMesh) {
      instancedObjects++;
      instanceCount += object.count;
    }
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) materials.add(material);
  });
  return { meshObjects, materials: materials.size, instancedObjects, instanceCount,
    scope: 'visible scene graph, before camera frustum culling' };
}

// Runs in Chrome with the ordinary game loop continuing to render and stream.
function sampleFrames({ milliseconds, drive, speed }) {
  const g = window.game;
  const r = g.renderer;
  const render = r.render;
  const calls = window.__glCount;
  const firstCalls = calls.calls;
  const firstTriangles = calls.tris;
  const intervals = [];
  const sceneRenderIntervals = [];
  const submit = [];
  const reportedCalls = [];
  const reportedTriangles = [];
  const points = drive?.map(point => g.proj(...point));
  const cumulative = [0];
  if (points) for (let i = 1; i < points.length; i++) {
    cumulative.push(cumulative[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  const begin = performance.now();
  const from = [g.car.x, g.car.z];
  const streamStart = g.world.stats();
  const enteredFull = new Set();
  const leftFull = new Set();
  const unsubscribe = points && g.world.onTile?.((event, tile) => {
    const key = tile.id ?? tile.k;
    if (event === 'full') enteredFull.add(key);
    if (event === 'drop') leftFull.add(key);
  });
  enteredFull.clear(); // onTile reports the initial resident tiles at registration.
  const footBefore = window.__footPerf && { ...window.__footPerf };
  g.world.resetStats?.();
  let segment = 1;
  let distance = 0;
  let previousFrame = null;
  let previousSceneRender = null;
  let maxPending = 0;
  let rendered = 0;
  r.render = function (...args) {
    const start = performance.now();
    if (args[0] === g.scene && args[1] === g.camera) {
      if (previousSceneRender !== null) sceneRenderIntervals.push(start - previousSceneRender);
      previousSceneRender = start;
    }
    try { return render.apply(this, args); }
    finally {
      submit.push(performance.now() - start);
      reportedCalls.push(r.info.render.calls);
      reportedTriangles.push(r.info.render.triangles);
      rendered++;
    }
  };
  const distribution = values => {
    if (!values.length) return null;
    const sorted = values.slice().sort((a, b) => a - b);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const percentile = q => sorted[Math.max(0, Math.ceil(sorted.length * q) - 1)];
    return { n: values.length, mean, p50: percentile(0.5), p95: percentile(0.95),
      p99: percentile(0.99), max: sorted.at(-1) };
  };
  const cadence = values => {
    const frameMs = distribution(values);
    const worst = values.slice().sort((a, b) => b - a).slice(0, Math.ceil(values.length / 100));
    const worstSum = worst.reduce((sum, ms) => sum + ms, 0);
    return {
      frameMs, fps: frameMs?.mean > 0 ? 1000 / frameMs.mean : null,
      onePercentLowFps: worstSum > 0 ? 1000 * worst.length / worstSum : null,
      over33ms: values.filter(ms => ms > 33.33).length,
      over50ms: values.filter(ms => ms > 50).length,
    };
  };
  return new Promise((resolve, reject) => {
    let task;
    const timeout = setTimeout(() => finish(new Error('render sampling timed out')), milliseconds + 15000);
    function finish(error) {
      clearTimeout(timeout);
      cancelAnimationFrame(task);
      r.render = render;
      unsubscribe?.();
      if (error) return reject(error);
      const stream = g.world.stats();
      resolve({
        raf: cadence(intervals), sceneRender: cadence(sceneRenderIntervals),
        cpuRenderSubmitMs: distribution(submit),
        renderedFrames: rendered, glCalls: rendered ? (calls.calls - firstCalls) / rendered : null,
        glTriangles: rendered ? (calls.tris - firstTriangles) / rendered : null,
        rendererCalls: distribution(reportedCalls), rendererTriangles: distribution(reportedTriangles),
        resources: { ...r.info.memory, programs: r.info.programs?.length ?? null,
          pixelRatio: r.getPixelRatio(), drawingBuffer: [r.domElement.width, r.domElement.height],
          trafficVehicles: g.traffic?.vehicles.length ?? null,
          pedestrians: g.pedestrians?.stats?.count ?? null },
        footWork: g.car.onFoot && footBefore ? Object.fromEntries(Object.entries(footBefore)
          .map(([key, baseline]) => [key, window.__footPerf[key] - baseline])) : null,
        location: { from, to: [g.car.x, g.car.z], hour: (g.time || g.dayNight?.time)?.hour ?? null },
        streaming: { maxVisiblePending: maxPending, workMaxMs: stream.workMax,
          averageWorkMs: stream.avgWork, hitches: stream.hitches, loadedTiles: stream.tiles,
          fullTiles: stream.lod2, builtDelta: stream.built - streamStart.built,
          fetchDelta: stream.fetched - streamStart.fetched,
          start: { queued: streamStart.queued, pending: streamStart.pending, inflight: streamStart.inflight },
          end: { queued: stream.queued, pending: stream.pending, inflight: stream.inflight } },
        ...(points ? { drive: { meters: distance, metersPerSecond: speed,
          enteredFull: [...enteredFull].sort(), leftFull: [...leftFull].sort(),
          control: 'kinematic road waypoints with the ordinary tile streamer' } } : {}),
      });
    }
    function tick(now) {
      try {
        if (previousFrame !== null) intervals.push(now - previousFrame);
        previousFrame = now;
        if (points) {
          distance = Math.min(cumulative.at(-1), Math.max(0, now - begin) * speed / 1000);
          while (cumulative[segment] < distance) segment++;
          const a = points[segment - 1], b = points[segment];
          const u = (distance - cumulative[segment - 1]) / (cumulative[segment] - cumulative[segment - 1]);
          g.placeAt(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u,
            Math.atan2(b[0] - a[0], b[1] - a[1]));
        }
        maxPending = Math.max(maxPending, g.world.visiblePending?.() || 0);
        if (now - begin >= milliseconds) finish();
        else task = requestAnimationFrame(tick);
      } catch (error) { finish(error); }
    }
    task = requestAnimationFrame(tick);
  });
}

// Separate from rAF/submit measurements. WebGL2 only permits one active elapsed query.
function gpuPass({ shadow, frames }) {
  const r = window.game.renderer;
  const gl = r.getContext();
  const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!extension) return { available: false, reason: 'elapsed timer queries unavailable' };
  const owner = shadow ? r.shadowMap : r;
  if (shadow && !owner.enabled) return { available: false, reason: 'shadow map disabled in this configuration' };
  const original = owner.render;
  const direct = r.renderBufferDirect;
  const shadowRender = r.shadowMap.render;
  const drawCounts = window.__glCount;
  const pending = [];
  const results = [];
  let opaqueDrawSubmissions = 0;
  let transparentDrawSubmissions = 0;
  let shadowDrawSubmissions = 0;
  let rawDrawCalls = 0;
  let rawTriangles = 0;
  let insideShadow = false;
  let activeQuery = false;
  let attempted = 0;
  let disjoint = false;
  let task;
  const TIME = extension.TIME_ELAPSED_EXT;
  if (!shadow) {
    r.shadowMap.render = function (...args) {
      insideShadow = true;
      try { return shadowRender.apply(this, args); }
      finally { insideShadow = false; }
    };
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      if (activeQuery) {
        if (insideShadow) shadowDrawSubmissions++;
        else if (material.transparent) transparentDrawSubmissions++;
        else opaqueDrawSubmissions++;
      }
      return direct.call(this, camera, scene, geometry, material, object, group);
    };
  }
  owner.render = function (...args) {
    if (pending.length >= 5 || attempted >= frames || disjoint) return original.apply(this, args);
    const query = gl.createQuery();
    if (!query) return original.apply(this, args);
    attempted++;
    const callsBefore = drawCounts.calls;
    const trianglesBefore = drawCounts.tris;
    gl.beginQuery(TIME, query);
    activeQuery = true;
    try { return original.apply(this, args); }
    finally {
      activeQuery = false;
      gl.endQuery(TIME);
      pending.push(query);
      rawDrawCalls += drawCounts.calls - callsBefore;
      rawTriangles += drawCounts.tris - trianglesBefore;
    }
  };
  return new Promise(resolve => {
    const timeout = setTimeout(() => finish(), 7000);
    function finish() {
      clearTimeout(timeout);
      cancelAnimationFrame(task);
      owner.render = original;
      if (!shadow) {
        r.renderBufferDirect = direct;
        r.shadowMap.render = shadowRender;
      }
      const missing = pending.length;
      for (const q of pending) gl.deleteQuery(q);
      const values = results.sort((a, b) => a - b);
      const n = values.length;
      disjoint ||= Boolean(gl.getParameter(extension.GPU_DISJOINT_EXT));
      const valid = !disjoint && !gl.isContextLost() && n === frames;
      const at = p => values[Math.ceil(p * n) - 1];
      resolve({ available: true, valid, disjoint, attempted, pendingAtEnd: missing, samples: n,
        elapsedGpuMs: valid ? { p50: at(0.5), p95: at(0.95), max: at(1) } : null,
        ...(attempted ? { rawGlPerAttempt: { calls: rawDrawCalls / attempted, triangles: rawTriangles / attempted } } : {}),
        ...(!shadow && attempted ? { drawSubmissionsPerAttempt: {
          opaque: opaqueDrawSubmissions / attempted, transparent: transparentDrawSubmissions / attempted,
          shadow: shadowDrawSubmissions / attempted,
          scope: 'Three.js renderBufferDirect calls; raw WebGL draws include bypass paths',
        } } : {}),
        reason: valid ? null : disjoint ? 'GPU reported disjoint' : 'requested query batch did not complete' });
    }
    function poll() {
      if (gl.getParameter(extension.GPU_DISJOINT_EXT)) disjoint = true;
      while (pending.length && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = pending.shift();
        results.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      }
      if (disjoint || (attempted >= frames && pending.length === 0)) finish();
      else task = requestAnimationFrame(poll);
    }
    task = requestAnimationFrame(poll);
  });
}

async function visitDistricts(page, cycles) {
  const visits = [];
  for (let cycle = 1; cycle <= cycles; cycle++) {
    for (const id of ['B', 'C', 'E', 'B']) {
      await go(page, scenes[id].place);
      const visit = await page.evaluate(() => {
        const g = window.game;
        const w = g.world.stats();
        const tileKeys = g.world.fullTiles?.().map(t => String(t.id ?? t.key ?? t.k ?? [t.i, t.j])) || [];
        return { location: [g.car.x, g.car.z], tileKeys: tileKeys.sort(), loadedTiles: w.tiles,
          fullTiles: w.lod2, fetched: w.fetched, built: w.built, cache: w.cache,
          resources: { ...g.renderer.info.memory, programs: g.renderer.info.programs?.length ?? null } };
      });
      const previous = visits.at(-1)?.tileKeys || [];
      const keys = new Set(visit.tileKeys);
      visits.push({ cycle, district: id, ...visit, tilesLeavingFullDetail: previous.filter(key => !keys.has(key)).length,
        jsHeapUsedBytes: (await page.metrics()).JSHeapUsedSize });
    }
  }
  return visits;
}

async function returnToVehicle(page, exit, duration) {
  await page.keyboard.press('KeyQ');
  if (!await page.evaluate(() => game.pedestrianState.onFoot)) return;
  await page.keyboard.down('KeyS');
  try {
    await page.waitForFunction(pose => Math.hypot(game.car.x - pose.x, game.car.z - pose.z) < 0.6,
      { timeout: duration + 4000, polling: 50 }, exit);
  } finally { await page.keyboard.up('KeyS'); }
  await page.keyboard.press('KeyQ');
  await page.waitForFunction(() => !game.pedestrianState.onFoot, { timeout: 5000 });
}

export async function collectSceneSamples(page, cdp, { ids, milliseconds, cpuRate, gpuFrames, visitCycles }) {
  const samples = [];
  for (const id of ids) {
    const { name, place } = scenes[id];
    const sample = { id, spot: name, status: 'passed' };
    try {
      if (id === 'I') {
        sample.cpuThrottle = Math.max(4, cpuRate);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: sample.cpuThrottle });
      }
      await go(page, place);
      if (id === 'G') {
        if (!await page.evaluate(() => Boolean(window.game?.pedestrianState))) {
          throw new Error('pedestrian gameplay debug state unavailable');
        }
        await page.keyboard.press('KeyE');
        await page.waitForFunction(() => game.pedestrianState.onFoot, { timeout: 8000 });
        sample.exit = await page.evaluate(() => ({ x: game.car.x, z: game.car.z, deck: game.car.deck }));
        await page.keyboard.down('KeyW');
      }
      if (id === 'H') sample.visits = await visitDistricts(page, visitCycles);
      if (id === 'F') sample.night = await page.evaluate(() => ({
        lampsBuilt: true, openKrustDoorwayVisible: true,
        loadedSignalHeads: window.__signals?.lamps.items.length ?? null,
        activeSignalHeads: window.__signals?.lamps.items.filter(signal => signal.code > 0).length ?? null,
      }));
      sample.sceneResources = await page.evaluate(resourceCensus);
      const before = await page.metrics();
      sample.heapBeforeBytes = before.JSHeapUsedSize;
      const duration = id === 'D' ? Math.max(milliseconds, 25000) : milliseconds;
      try {
        Object.assign(sample, await page.evaluate(sampleFrames,
          { milliseconds: duration, drive: id === 'D' ? DRIVE : null, speed: 30 }));
      } finally {
        if (id === 'G') await page.keyboard.up('KeyW');
      }
      const after = await page.metrics();
      sample.heapAfterBytes = after.JSHeapUsedSize;
      sample.pageCpu = {
        taskMs: (after.TaskDuration - before.TaskDuration) * 1000,
        scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
        scope: 'CDP task and script duration in the render sample interval',
      };
      if (id === 'G') {
        sample.walkDisplacementMeters = Math.hypot(sample.location.to[0] - sample.exit.x, sample.location.to[1] - sample.exit.z);
        await returnToVehicle(page, sample.exit, duration);
        sample.reentered = true;
        if (sample.walkDisplacementMeters < 0.25) throw new Error('walking input produced no displacement');
      }
      if (id === 'D' && sample.streaming.builtDelta <= 0) throw new Error('drive produced no completed tile builds');
      if (!sample.renderedFrames) throw new Error('scenario produced no frames');
      if (gpuFrames && !['D', 'G', 'H'].includes(id)) {
        sample.gpuFullRenderer = await page.evaluate(gpuPass, { shadow: false, frames: gpuFrames });
        sample.gpuShadowHook = await page.evaluate(gpuPass, { shadow: true, frames: gpuFrames });
      }
    } catch (error) {
      sample.status = 'failed';
      sample.error = error.message;
    } finally {
      if (id === 'I') await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    }
    samples.push(sample);
    console.error(`scene ${id} ${sample.status}${sample.error ? ': ' + sample.error : ''}`);
  }
  return samples;
}

export function rankSceneSamples(samples) {
  const columns = {
    rafP95: sample => sample.raf?.frameMs?.p95,
    sceneRenderP95: sample => sample.sceneRender?.frameMs?.p95,
    renderSubmitP95: sample => sample.cpuRenderSubmitMs?.p95,
    gpuRendererP50: sample => sample.gpuFullRenderer?.elapsedGpuMs?.p50,
    gpuShadowHookP50: sample => sample.gpuShadowHook?.elapsedGpuMs?.p50,
    glCalls: sample => sample.glCalls,
    glTriangles: sample => sample.glTriangles,
  };
  return Object.fromEntries(Object.entries(columns).map(([name, value]) => [name,
    samples.filter(sample => sample.status === 'passed' && Number.isFinite(value(sample)))
      .map(sample => ({ id: sample.id, value: value(sample) })).sort((a, b) => b.value - a.value),
  ]));
}

export async function captureSceneSmoke(page, samples, pathFor) {
  const shots = [];
  for (const { id, status } of samples) {
    if (status !== 'passed' || !['B', 'C', 'E', 'F'].includes(id)) continue;
    try {
      await go(page, scenes[id].place);
      const pose = await page.evaluate(({ at, coordinates, heading }) => {
        const g = window.game;
        const [x, z] = at || g.proj(...coordinates);
        const y = g.groundY(x, z);
        const fx = Math.sin(heading), fz = Math.cos(heading);
        const eye = [x - fx * 7, y + 3.2, z - fz * 7];
        const target = [x + fx * 11, y + 1.8, z + fz * 11];
        g.filmCam = camera => {
          camera.position.set(...eye);
          camera.lookAt(...target);
          camera.updateMatrixWorld();
        };
        return { eye, target, vehicle: [g.car.x, g.car.z, g.car.th] };
      }, scenes[id].place);
      await page.evaluate(() => new Promise(resolve => {
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }));
      await page.waitForFunction(() => game.world.visiblePending() === 0, { timeout: 30000, polling: 150 });
      const file = pathFor(id);
      const canvas = await page.$('#view');
      if (!canvas) throw new Error('render canvas unavailable');
      await canvas.screenshot({ path: file });
      shots.push({ id, status: 'passed', file, ...pose });
    } catch (error) {
      shots.push({ id, status: 'failed', error: error.message });
    } finally {
      await page.evaluate(() => { if (window.game) window.game.filmCam = null; });
    }
  }
  return shots;
}
