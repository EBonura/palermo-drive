// Scenes: a place, a heading, and for a drive the line to follow (x, z pairs from the tile roads) and a speed in m/s.
export const SCENES = {
  foroBack: { name: 'Foro Italico towards Porta Felice', v: 14, line: [1434, 243.9, 1394.6, 176.1, 1331.3, 68.8, 1321.4, 54.9, 1259.8, 0, 1158, -88, 1127.2, -118, 1081.7, -167.7, 1043.5, -216.7, 1000, -284.6, 973.2, -332.3, 909.4, -444.5] },
  portaFelice: { name: 'Porta Felice to the port', v: 14, line: [1081.7, -167.7, 1043.5, -216.7, 1000, -284.6, 973.2, -332.3, 909.4, -444.5] },
  liberta: { name: 'Via della Libertà past Giardino Inglese towards Politeama', v: 17, line: [-1267.1, -2500, -1217, -2402, -1166.8, -2304.1, -1113.2, -2199.6, -1046.7, -2070, -1011.1, -2000, -1000, -1978.1, -938.2, -1857.8, -879.9, -1744.3, -846.6, -1680.3, -805.6, -1602, -753.4, -1500, -699.8, -1395.2, -636.7, -1271.9, -589.6, -1179.7, -511.7, -1027.4] },
  politeama: { name: 'Piazza Politeama facing the theatre', at: [-458, -1014, 2.04] },
  barbera: { name: 'Stadio Renzo Barbera, on the pitch', at: [-1666, -4097, Math.PI] },
  giardino: { name: 'Giardino Inglese, standing', at: [-830, -1830, 0] },
  magione: { name: 'Magione, outside the crowd spawn radius', at: [590, 156, 1] },
  // Look across the lawn towards the stage. Use time 23 and dancehall=on for the full crowd.
  magioneCrowd: { name: 'Magione, facing the stage', at: [788, 172, -2.513274] },
  qc: { name: 'Quattro Canti, standing', at: [17.5, 0, 0] },
  guadagna: { name: 'Via Guadagna, standing', at: [500, 1540, -2.31] },
  belmonte: { name: 'Belmonte Mezzagno, Corso Aldo Moro, standing', at: [2618, 7431, 0] },
  vucciria: { name: 'Vucciria, Piazza Garraffello, standing', at: [321.4, -245.4, 0] },
  monreale: { name: 'Monreale, the Duomo square, standing', at: [-6125, 3752, 1.25] },
  maqueda: { name: 'Via Maqueda, driving through Quattro Canti', v: 12, line: [133, 229, 102, 169, 78, 121, 63, 92, 44, 55, 30, 28, 16, 0, 0, -30, -50, -126, -69, -164, -94, -214, -115, -254, -136, -296, -179, -379, -211, -443, -240, -500, -255, -529, -277, -573, -297, -609] },
  vturn: { name: 'Vucciria, Via Vittorio Emanuele and the turn into Via Roma', v: 9, line: [117, -47, 145, -61, 184, -81, 204, -91, 196, -111, 178, -156, 174, -167, 144, -245, 122, -302] },
  ballaro: { name: 'Ballaro, Via Albergheria at market speed', v: 7, line: [-285, 645, -264, 630, -245, 618, -227, 608, -209, 599, -189, 588, -169, 578, -131, 558, -113, 544, -96, 533, -68, 513, -49, 500, -8, 469, 25, 489, 50, 500] },
  viale: { name: 'Viale Regione, driving fast (streaming)', v: 26, line: [-2826, -627, -2809, -818, -2791, -1000, -2775, -1176, -2751, -1449, -2728, -1514, -2724, -1579, -2712, -1692, -2705, -1763, -2692, -1890, -2685, -1958, -2677, -2022, -2670, -2089, -2656, -2212, -2646, -2298, -2637, -2387, -2624, -2506, -2614, -2570, -2602, -2635] },
  mondello: { name: 'Mondello seafront, Viale Regina Elena', v: 14, line: [-2682, -9072, -2722, -9110, -2769, -9157, -2802, -9194, -2833, -9228, -2864, -9262, -2898, -9299, -2928, -9333, -2961, -9377, -2994, -9436, -3017, -9482, -3024, -9521, -3055, -9582, -3075, -9623, -3103, -9655, -3123, -9692, -3149, -9745, -3161, -9797, -3168, -9851, -3173, -9892, -3174, -9943, -3166, -9986, -3143, -10034] },
};

export const PAGE_DRIVER = () => {
  const G = window.game, keys = G.keys, car = G.car; let timer = null, S = null;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const stop = () => { if (timer) clearInterval(timer); timer = null; keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false; };
  function tick() {
    const P = S.P; S.fr++;
    while (S.i < P.length - 2 && Math.hypot(P[S.i] - car.x, P[S.i + 1] - car.z) < clamp(car.vf * 0.8, 10, 40)) S.i += 2;
    const e = wrap(Math.atan2(P[S.i] - car.x, P[S.i + 1] - car.z) - car.th), v = Math.hypot(car.vx, car.vz), fwd = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
    S.dist += Math.hypot(car.x - S.x, car.z - S.z); S.x = car.x; S.z = car.z;
    if (S.rev > 0) { S.rev -= 1 / 30; keys.ArrowUp = false; keys.ArrowDown = true; keys.ArrowLeft = e < 0; keys.ArrowRight = e > 0; if (S.rev <= 0) keys.ArrowDown = false; return; }
    if (v < 0.8) { if ((S.slow += 1 / 30) > 2.5) { S.slow = 0; S.rev = 1.6; S.backs++; } } else S.slow = 0;
    const duty = Math.min(1, Math.abs(e) / 0.25), pulse = (S.fr % 4) < duty * 4 + 0.001 && duty > 0.05, cap = Math.abs(e) > 0.5 ? Math.min(S.v, 6) : S.v;
    keys.ArrowLeft = pulse && e > 0; keys.ArrowRight = pulse && e < 0; keys.ArrowUp = fwd < cap * 0.98; keys.ArrowDown = fwd > cap * 1.25;
  }
  window.__drv = {
    start(P, v) { stop(); S = { P, v, i: 2, fr: 0, slow: 0, rev: 0, backs: 0, dist: 0, x: car.x, z: car.z }; timer = setInterval(tick, 33); },
    stop, status: () => S && { dist: Math.round(S.dist), backs: S.backs, x: Math.round(car.x), z: Math.round(car.z), v: +Math.hypot(car.vx, car.vz).toFixed(1), i: S.i },
  };
};

// Sent directly into Chrome or WebKit. Add sections&frameprobe for nonblocking GPU completion checks.
export const measureFrames = async (seconds, sections = false) => {
  const g = window.game, r = g.renderer, render = r.render, frames = [];
  const concert = window.__dancehall?.state();
  let began, raf, costs;
  const reads = sections ? {} : undefined;
  const links = sections && new URLSearchParams(location.search).has('shadertrace') ? [] : undefined;
  const glLinks = links ? [] : undefined;
  const uploads = sections && new URLSearchParams(location.search).has('uploads');
  const buffers = uploads && new URLSearchParams(location.search).has('meshtrace') ? [] : undefined;
  const updates = buffers ? [] : undefined;
  const textures = uploads ? [] : undefined;
  let lastSlow = sections ? g.world.stats().slow?.at(-1) : null;
  const restore = [];
  // Optional tracer. A posted task runs after the animation callback returns.
  // Poll the fence only on the following animation tick, never wait for it.
  let checkpoint, poll;
  if (sections && new URLSearchParams(location.search).has('frameprobe')) {
    const { port1, port2 } = new MessageChannel();
    const gl = r.getContext();
    let fence, owner;
    port1.onmessage = e => { frames[e.data].taskAt = performance.now(); };
    const clear = () => {
      if (fence) gl.deleteSync(fence);
      fence = null;
    };
    checkpoint = () => {
      clear();
      owner = frames.at(-1);
      fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      port2.postMessage(frames.length - 1);
    };
    poll = () => {
      if (!fence) return;
      const status = gl.clientWaitSync(fence, 0, 0);
      if (status === gl.WAIT_FAILED) owner.pollFailed = true;
      else owner.ready = status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED;
      owner.pollMs = performance.now() - began;
      clear();
    };
    restore.push(() => { clear(); port1.close(); port2.close(); });
  }
  if (sections) {
    const watch = (obj, key, label) => {
      if (!obj?.[key]) return;
      const fn = obj[key];
      obj[key] = function (...args) {
        const t = performance.now();
        try { return fn.apply(this, args); }
        finally {
          const ms = performance.now() - t;
          if (label === 'pixelRead') {
            const key = args[2] + 'x' + args[3];
            const row = reads[key] ||= { count: 0, total: 0, max: 0 };
            row.count++;
            row.total += ms;
            row.max = Math.max(ms, row.max);
          }
          if (costs && ms) costs[label] = (costs[label] || 0) + ms;
        }
      };
      restore.push(() => { obj[key] = fn; });
    };
    for (const key of ['world', 'traffic', 'pedestrians', 'clouds', 'dayNight', 'missions', 'tapes', 'sea']) watch(g[key], 'update', key);
    watch(window.__pdMinimap, 'draw', 'map');
    watch(CanvasRenderingContext2D.prototype, 'getImageData', 'pixelRead');
    watch(g.vehicle, 'updateVisual', 'vehicle');
    watch(g.traffic, 'draw', 'trafficDraw');
    for (const key of ['props', 'traffic', 'pedestrians']) watch(g[key], 'collidePlayer', key + 'Collision');
    for (const key of ['sfida', 'cityAudio', 'ambience', 'drunk', 'suca', 'ramps', 'markets', 'gg']) watch(g[key], 'update', key);
    watch(g.pedestrians, 'draw', 'pedestrianDraw');
    watch(g.vehicle, 'drawCockpitDisplays', 'cockpit');
    if (links) {
      // A draw can link a variant without renderer.compile, even on a
      // frame where another program was disposed and the count is flat.
      const gl = r.getContext(), link = gl.linkProgram;
      gl.linkProgram = function (program) {
        const start = performance.now();
        const result = link.call(this, program);
        glLinks.push({ frame: frames.length, ms: performance.now() - start,
          x: Math.round(g.car.x), z: Math.round(g.car.z) });
        return result;
      };
      restore.push(() => { gl.linkProgram = link; });
      const compile = r.compile;
      r.compile = function (o, ...args) {
        const n = r.info.programs.length;
        const result = compile.call(this, o, ...args);
        if (r.info.programs.length > n) {
          const m = o.material || {};
          links.push({ frame: frames.length, name: o.name, parent: o.parent?.name, material: m.type,
            instanced: !!o.isInstancedMesh, instanceColor: !!o.instanceColor, receive: o.receiveShadow,
            map: !!m.map, color: m.vertexColors, side: m.side, alpha: m.alphaTest, transparent: m.transparent,
            attributes: Object.keys(o.geometry?.attributes || {}), keys: r.info.programs.slice(n).map(p => p.cacheKey) });
        }
        return result;
      };
      restore.push(() => { r.compile = compile; });
    }
    watch(r, 'compile', 'compile');
    // ?sections&uploads records buffer traffic and texture uploads. Use
    // the WebGL overloads' source offsets and element counts, without a GPU sync.
    if (uploads) {
      const gl = r.getContext();
      // Optional attribution pass. Index arrays while the lean renderer
      // exposes the projected scene, including detached upload proxies.
      const owners = buffers && new WeakMap();
      if (buffers) {
        const seen = new WeakSet(), before = g.scene.onBeforeRender;
        g.scene.onBeforeRender = function (...args) {
          before.apply(this, args);
          this.traverse(o => {
            const geo = o.geometry;
            if (!geo || seen.has(geo)) return;
            seen.add(geo);
            const name = o.name || o.parent?.name || o.material?.type || o.type;
            for (const [key, a] of Object.entries({ ...geo.attributes, index: geo.index })) {
              const array = a?.isInterleavedBufferAttribute ? a.data.array : a?.array;
              if (array) owners.set(array, [geo.id, name, key, array.constructor.name]);
            }
          });
        };
        restore.push(() => { g.scene.onBeforeRender = before; });
      }
      for (const key of ['bufferData', 'bufferSubData']) {
        const fn = gl[key], sub = key === 'bufferSubData', label = sub ? 'changed' : 'newBytes';
        gl[key] = function (...args) {
          const data = args[sub ? 2 : 1];
          if (costs && data) {
            const bytes = typeof data === 'number' ? data :
              args[4] ? args[4] * data.BYTES_PER_ELEMENT : data.byteLength - (args[3] || 0) * (data.BYTES_PER_ELEMENT || 1);
            if (buffers && bytes >= 32768) (sub ? updates : buffers).push([frames.length, bytes, ...(owners.get(data) || [])]);
            costs[label] = (costs[label] || 0) + bytes;
            costs.buffers = (costs.buffers || 0) + 1;
          }
          return fn.apply(this, args);
        };
        restore.push(() => { gl[key] = fn; });
        watch(gl, key, 'uploadMs');
      }
      for (const key of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'generateMipmap']) {
        const fn = gl[key];
        gl[key] = function (...args) {
          const t = performance.now();
          const result = fn.apply(this, args);
          const ms = performance.now() - t;
          if (ms && costs) costs.textureMs = (costs.textureMs || 0) + ms;
          if (key !== 'generateMipmap') {
            const src = args.at(-1);
            const w = key === 'texImage2D' ? 3 : key === 'texSubImage2D' ? 4 : 5;
            const implicit = args.length === w + 3;
            textures.push([frames.length, key, ms, implicit ? src?.width : args[w],
              implicit ? src?.height : args[w + 1], key === 'texSubImage3D' ? args[7] : 1]);
          }
          return result;
        };
        restore.push(() => { gl[key] = fn; });
      }
    }
    watch(g.scene, 'onBeforeRender', 'prepare');
    watch(r.shadowMap, 'render', 'shadow');
  }
  let programCount = r.info.programs.length;
  const frame = g.perf.frame;
  const ticks = sections ? [] : undefined;
  const initialRefresh = g.perf.stats().refreshMs;
  const leanStart = sections && g.lean?.stats();
  const tiles = sections && g.props?.tileStats;
  const streaming = tiles && g.world?.propsPending ? { built: tiles.built, initial: tiles.queued(), nearSamples: 0, pendingNear: 0 } : undefined;
  const worldStart = streaming && g.world.stats();
  if (streaming) streaming.lowDetailFrames = 0;
  let skipped = 0;
  g.perf.frame = function (now) {
    began = performance.now(); raf = now; if (sections) costs = {};
    poll?.();
    const skip = frame.call(this, now);
    if (skip) skipped++;
    if (ticks) ticks.push(now);
    return skip;
  };
  r.render = function (scene, camera) {
    const start = performance.now();
    render.call(this, scene, camera);
    if (scene !== g.scene || camera !== g.camera) return;
    const prev = frames[frames.length - 1];
    const renderMs = performance.now() - start;
    // Faster streaming is only useful if the car stays on full-detail
    // tiles. Count even single-frame misses while crossing a tile edge.
    if (streaming && g.world.detailAt(g.car.x, g.car.z) !== 2) streaming.lowDetailFrames++;
    if (streaming && frames.length % 15 === 0) {
      streaming.nearSamples++;
      if (g.world.propsPending(g.car.x, g.car.z)) streaming.pendingNear++;
    }
    // Read diagnostic counters only after an expensive frame. The world
    // retains task steps over 6 ms, including work during the load screen.
    let task;
    if (costs?.world > 6) {
      const slow = g.world.stats().slow?.at(-1);
      if (slow && slow !== lastSlow && Math.abs(slow[0] - costs.world) < 3) task = slow;
      lastSlow = slow;
    }
    const programs = r.info.programs;
    const added = sections && programs.length > programCount ? programs.slice(programCount).map(p => p.name || p.cacheKey?.slice(0, 120)) : undefined;
    programCount = programs.length;
    frames.push({ start, began, raf, costs, task, added, gap: prev ? start - prev.start : 0, render: renderMs,
      calls: r.info.render.calls, triangles: r.info.render.triangles, x: Math.round(g.car.x), z: Math.round(g.car.z) });
    checkpoint?.();
  };
  try { await new Promise(resolve => setTimeout(resolve, seconds * 1000)); }
  finally { r.render = render; g.perf.frame = frame; for (const undo of restore.reverse()) undo(); }
  if (frames.length < 2) throw Error('Insufficient main camera frames');
  // A long interval between render starts can be a late animation tick,
  // simulation work before the draw, or a slow previous draw. Compare
  // the timestamps already captured in the loop after recording ends.
  // A slow draw can miss a submission deadline even with regular render
  // starts. Keep both frames so these stalls survive summary filtering.
  const late = sections ? [] : undefined;
  const cadence = {};
  for (const key of ['raf', 'submitted', 'cpu']) {
    const samples = [];
    for (let i = 1; i < frames.length; i++) {
      const f = frames[i], prev = frames[i - 1];
      const ms = key === 'raf' ? f.raf - prev.raf : key === 'cpu' ? f.start + f.render - f.began :
        (f.start + f.render) - (prev.start + prev.render);
      if (late && key === 'submitted' && ms > 25) {
        late.push({ interval: ms, animation: f.raf - prev.raf, previous: prev, current: f });
      }
      samples.push(ms);
    }
    samples.sort((a, b) => a - b);
    cadence[key] = { p99: +samples[Math.ceil(samples.length * .99) - 1].toFixed(2),
      max: +samples.at(-1).toFixed(2), over25: samples.filter(ms => ms > 25).length };
  }
  const gaps = frames.slice(1).sort((a, b) => a.gap - b.gap);
  const pct = p => +gaps[Math.ceil(gaps.length * p) - 1].gap.toFixed(2);
  const avg = key => +(frames.reduce((sum, f) => sum + f[key], 0) / frames.length).toFixed(2);
  const leanEnd = leanStart && g.lean.stats();
  const count = leanEnd && leanEnd.fr - leanStart.fr;
  const culling = count > 0 ? { frames: count, fanMs: (leanEnd.fanT - leanStart.fanT) / count,
    leafMs: (leanEnd.leafT - leanStart.leafT) / count } : undefined;
  if (streaming) {
    const worldEnd = g.world.stats();
    streaming.fetched = worldEnd.fetched - worldStart.fetched;
    streaming.errors = worldEnd.errors - worldStart.errors;
    streaming.built = tiles.built - streaming.built;
    streaming.final = tiles.queued();
    if (leanEnd) streaming.rebuilds = leanEnd.rebuilds - leanStart.rebuilds;
  }
  const probe = checkpoint ? {
    polled: frames.filter(f => f.ready !== undefined).length,
    failed: frames.filter(f => f.pollFailed).length,
    unsignaled: frames.filter(f => f.ready === false).length,
    lateTasks: frames.filter(f => f.taskAt - f.start - f.render > 8).length,
    costlyPolls: frames.filter(f => f.pollMs > 1).length,
  } : undefined;
  // The first frame has no preceding interval, so it is absent from cadence.
  const first = sections ? { loopMs: frames[0].start + frames[0].render - frames[0].began,
    renderMs: frames[0].render, costs: frames[0].costs } : undefined;
  return { culling, streaming, probe, first, hud: document.querySelector('#framecheck')?.textContent, frames: frames.length, fps: +(1000 * gaps.length / (frames.at(-1).start - frames[0].start)).toFixed(2),
    cadence, p50: pct(.5), p95: pct(.95), p99: pct(.99), max: pct(1), over25: gaps.filter(f => f.gap > 25).length,
    over50: gaps.filter(f => f.gap > 50).length, render: avg('render'), calls: avg('calls'), triangles: avg('triangles'),
    // Compact rows keep long drives within WebKit's message limit.
    buffers, updates, textures, transfers: uploads ? frames.map(f => [f.render, f.costs?.newBytes || 0, f.costs?.changed || 0, f.costs?.buffers || 0, f.costs?.uploadMs || 0, f.costs?.textureMs || 0, f.costs?.prepare || 0, f.costs?.shadow || 0, f.x, f.z]) : undefined,
    refresh: { initial: initialRefresh, final: g.perf.stats().refreshMs, skipped }, ticks,
    reads, links, glLinks, late,
    concert: concert && { start: concert, end: window.__dancehall.state() },
    busy: sections ? frames.filter(f => f.start - f.began >= 8 || f.render >= 10 || f.gap > 25) : undefined,
    worst: gaps.slice(-8).reverse().map(f => ({ ...f, previous: frames[frames.indexOf(f) - 1] })) };
};
