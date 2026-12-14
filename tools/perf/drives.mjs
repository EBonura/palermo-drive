// Scenes: a place, a heading, and for a drive the line to follow (x, z pairs from the tile roads) and a speed in m/s.
export const SCENES = {
  zen: { name: 'San Filippo Neri, Via Patti', v: 12, line: [-3940.7, -6500, -3968.1, -6532.4, -3981.4, -6549, -3999.8, -6573.7, -4032.7, -6617.8, -4049.6, -6649.7, -4084.7, -6729.8, -4112.4, -6800.7, -4121.7, -6825.9, -4144.1, -6900.5, -4153.6, -6938.6, -4160.9, -6964.8, -4161.8, -6968.3] },
  sperone: { name: 'Sperone, Via Sperone', v: 12, line: [3043.1, 1818.7, 3098.5, 1813.6, 3149.1, 1805.7, 3180.1, 1801.4, 3209.9, 1798.7, 3243.7, 1797.1, 3259.9, 1797.1, 3275.5, 1797.2, 3311.5, 1799.4, 3327.1, 1801.2, 3352.4, 1805.8, 3405.2, 1816.2, 3452.8, 1825.9, 3476.2, 1830.5, 3500, 1833.4, 3518.1, 1835.9, 3556.3, 1841.4, 3608, 1846.7, 3632.6, 1850.2, 3654, 1855.6, 3674.3, 1861, 3698.4, 1867, 3712.9, 1869.6, 3749.6, 1872] },
  brancaccio: { name: 'Brancaccio, Via Brancaccio', v: 12, line: [1932.7, 2259.6, 1906.6, 2208.9, 1880.9, 2157.2, 1872.6, 2140.3, 1859.1, 2107.8, 1846.2, 2071.4, 1839.2, 2052, 1834.1, 2029.7, 1823.2, 2000, 1817.1, 1983.2, 1801.3, 1941, 1787.1, 1905.2, 1772.6, 1872.1, 1767.9, 1858.7, 1762, 1841.9, 1755.4, 1822.6, 1748.7, 1806.2, 1730, 1771.9, 1713.4, 1749, 1688.3, 1719.5, 1648.2, 1669, 1624.6, 1642, 1604.8, 1623] },
  cep: { name: 'Borgo Nuovo, Via Tindari', v: 12, line: [-5450.6, -1475.8, -5494.4, -1475.3, -5631.4, -1472.1, -5649.1, -1467.4, -5702.1, -1447.6, -5747.6, -1429.5, -5809.8, -1403, -5855, -1383.8, -5983.4, -1396.1] },
  sferra: { name: 'Sferracavallo, Via Sferracavallo', v: 12, line: [-7000, -8705.8, -6986.3, -8719.3, -6996.5, -8737.3, -7017.7, -8757.2, -7049.4, -8785.9, -7061, -8796, -7080.2, -8812.5, -7096.4, -8825.4, -7118.7, -8841, -7134.4, -8851.2, -7149.6, -8861, -7170.7, -8875, -7194.2, -8890.2, -7213.8, -8903.2, -7234.8, -8919.8, -7294.9, -8976.8, -7320.2, -9000, -7333.6, -9012.3, -7376.1, -9053.4] },
  arenella: { name: 'Arenella, Via Papa Sergio Primo', v: 12, line: [812.9, -4332.3, 814.2, -4277.4, 816.3, -4245.1, 818.3, -4211.8, 820, -4108.7, 820.7, -4069.9, 822.1, -4039, 822.9, -4013.7, 824.7, -3967.5, 826.2, -3931.6, 827.5, -3898.5, 830.7, -3833.4, 832.5, -3814.1, 834.3, -3783.1, 834.9, -3716.7, 835.1, -3694.2, 836.6, -3646.3, 834.7, -3597.4, 831, -3581.2, 822.3, -3550.6, 817.8, -3533.5, 809.1, -3500, 807.9, -3495.3] },
  uditore: { name: 'Uditore, Via Uditore', v: 12, line: [-3489.1, -2069.5, -3440, -2002.3, -3414.5, -1967.5, -3381.9, -1923.6, -3354.3, -1886.2, -3296.5, -1809.4, -3249.3, -1746.6, -3214.9, -1703.1, -3189.9, -1671.4, -3151.2, -1617.2, -3129.5, -1587.2, -3105, -1553, -3067.5, -1500, -3045, -1468.3, -3000, -1410.4] },
  tn: { name: 'Tommaso Natale, Via Partanna Mondello', v: 12, line: [-5746.8, -8104.7, -5731.1, -8108.3, -5715.8, -8112.9, -5701.5, -8117, -5676.7, -8120.9, -5639, -8125.1, -5595.5, -8131.8, -5536.2, -8147.8, -5500, -8158.9, -5476.4, -8166.3, -5463.2, -8172.4, -5427.3, -8193.1, -5403, -8207.7, -5377.1, -8226.2, -5363.4, -8239.6, -5328.5, -8289.6, -5311.4, -8317.2, -5270, -8386.1, -5258.9, -8404.2, -5221.8, -8459.8, -5190.6, -8500, -5152, -8544.7] },
  oreto: { name: 'Oreto, Via Oreto', v: 12, line: [589, 1117.1, 608.7, 1155.7, 617.5, 1172.9, 643.6, 1224.1, 685, 1305.4, 721.8, 1374.6, 746.8, 1423.2, 783.7, 1499.8, 821.2, 1570.2, 821.6, 1593, 832.9, 1615.6, 849.1, 1648, 858.2, 1666.1, 874.4, 1698.5, 903.2, 1756.1, 933.1, 1816] },
  villini: { name: 'Valdesi, Viale Giunone', v: 12, line: [-3178.2, -9188.7, -3184.6, -9175.2, -3295.3, -9033.3, -3322, -9000, -3372.4, -8937.6, -3441.7, -8852.9, -3495.6, -8787.2, -3501.8, -8779.7] },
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

// Reuse the shoreline route and steer through the two reported troughs.
SCENES.foroFlight = {
  name: 'Foro Italico, low flight past Palazzo Butera', v: 45, altitude: 16,
  line: [...SCENES.foroBack.line.slice(0,14),1092,-163,984,-291,932,-344,911,-405,907,-488,907,-765],
};

export const PAGE_DRIVER = () => {
  const G = window.game, keys = G.keys, car = G.car; let timer = null, S = null;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    if (S?.altitude) {
      keys.KeyF = false;
      G.vehicle.garage.look = S.savedLook;
      car.wings = S.wings;
      G.vehicle.preview(null);
      S = null;
    }
    keys.ArrowUp = keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false;
  };
  function tick() {
    const P = S.P; S.fr++;
    if (S.altitude) {
      keys.KeyF = !car.flying || car.agl + car.fvy * .5 < S.altitude;
      if (car.agl > 5) S.air++;
      if (car.agl > 5 && car.vf > 33) S.fast++;
      S.peak = Math.max(S.peak, car.agl || 0);
      for (const m of S.markers) m.miss = Math.min(m.miss, Math.hypot(car.x-m.x,car.z-m.z));
    }
    while (S.i < P.length - 2 && Math.hypot(P[S.i] - car.x, P[S.i + 1] - car.z) < clamp(car.vf * 0.8, 10, 40)) S.i += 2;
    const e = wrap(Math.atan2(P[S.i] - car.x, P[S.i + 1] - car.z) - car.th), v = Math.hypot(car.vx, car.vz), fwd = car.vx * Math.sin(car.th) + car.vz * Math.cos(car.th);
    S.dist += Math.hypot(car.x - S.x, car.z - S.z); S.x = car.x; S.z = car.z;
    if (S.rev > 0) { S.rev -= 1 / 30; keys.ArrowUp = false; keys.ArrowDown = true; keys.ArrowLeft = e < 0; keys.ArrowRight = e > 0; if (S.rev <= 0) keys.ArrowDown = false; return; }
    if (v < 0.8) { if ((S.slow += 1 / 30) > 2.5) { S.slow = 0; S.rev = 1.6; S.backs++; } } else S.slow = 0;
    const duty = Math.min(1, Math.abs(e) / 0.25), pulse = (S.fr % 4) < duty * 4 + 0.001 && duty > 0.05, cap = Math.abs(e) > 0.5 ? Math.min(S.v, 6) : S.v;
    keys.ArrowLeft = pulse && e > 0; keys.ArrowRight = pulse && e < 0; keys.ArrowUp = fwd < cap * 0.98; keys.ArrowDown = fwd > cap * 1.25;
  }
  window.__drv = {
    start(P, v, altitude) {
      stop();
      S = { P, v, i: 2, fr: 0, slow: 0, rev: 0, backs: 0, dist: 0, x: car.x, z: car.z };
      if (altitude) {
        // Only the benchmark page changes. No garage purchase or save edits.
        const look = G.vehicle.look();
        Object.assign(S, { altitude, wings: car.wings, air: 0, fast: 0, peak: 0,
          markers: [{x:1092,z:-163,miss:Infinity},{x:932,z:-344,miss:Infinity}] });
        // Cash awards also notify the garage while the test is running.
        // Return the winged preview on sync, leaving the save data intact.
        S.savedLook = G.vehicle.garage.look;
        G.vehicle.garage.look = () => ({...look, parts:{...look.parts, fly:'ali'}});
        G.vehicle.preview(G.vehicle.garage.look());
        car.wings = true;
      }
      timer = setInterval(tick, 33);
    },
    stop, status: () => S && { dist: Math.round(S.dist), backs: S.backs, x: Math.round(car.x), z: Math.round(car.z), v: +Math.hypot(car.vx, car.vz).toFixed(1), i: S.i,
      flight: S.altitude ? { peak: S.peak, airborne: S.air / S.fr, fast: S.fast / S.fr, markers: S.markers } : undefined },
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
  // A failed tick, a different camera, and a stalled WebView all look like
  // a gap when counting only completed draws. Keep independent counts.
  const events = { ticks: 0, errors: 0, samples: [], maxGap: 0 };
  let lastTick;
  const recordError = e => {
    events.errors++;
    if (events.samples.length < 3) events.samples.push({
      time: performance.now(), message: String(e.message || e.reason).slice(0, 200),
      stack: String(e.error?.stack || e.reason?.stack || '').slice(0, 400)
    });
  };
  window.addEventListener('error', recordError);
  window.addEventListener('unhandledrejection', recordError);
  let skipped = 0;
  g.perf.frame = function (now) {
    events.ticks++;
    if (lastTick !== undefined) events.maxGap = Math.max(events.maxGap, now - lastTick);
    lastTick = now;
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
  finally {
    window.removeEventListener('error', recordError);
    window.removeEventListener('unhandledrejection', recordError);
    r.render = render; g.perf.frame = frame; for (const undo of restore.reverse()) undo(); }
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
  return { events, culling, streaming, probe, first, hud: document.querySelector('#framecheck')?.textContent, frames: frames.length, fps: +(1000 * gaps.length / (frames.at(-1).start - frames[0].start)).toFixed(2),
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
