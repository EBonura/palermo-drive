// Run with tools/release/withbrowser.sh node tools/bench/landmark-build.mjs result.json [cpu] [baseline.json]
// Set LANDMARK_TEXTURES=path.json to inventory the painted canvases after each build.
// Isolate synchronous model construction from tile timing, rendering and network.
// Use the same baked ground on both runs. Hash final buffers outside the timed section.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));
const bundle = await require('esbuild').build({
  stdin: { contents: `
    export { slice } from './src/core/slice.js';
    export { CITY_LANDMARKS } from './src/landmarks/landmarks-city.js';
    export { CENTRO_LANDMARKS, prepareLandmarks } from './src/landmarks/landmarks.js';
    export { buildLater, finishNext, defMat, begin, box, end } from './src/landmarks/lmc-kit.js';
  `, resolveDir: root },
  define: { 'import.meta.url': JSON.stringify('http://localhost/src/core/asset-url.js') },
  nodePaths: [root + 'tools/build/node_modules'], bundle: true, globalName: 'models', write: false,
});
const browser = await require('puppeteer-core').launch({ executablePath: process.env.PD_CHROME, protocolTimeout: 300000 });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.addScriptTag({ path: root + 'palermo-data.js' });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.emulateCPUThrottling(Number(process.argv[3] || 1));
  const { rows, loadingMs, textures } = await page.evaluate(audit => {
    const { CITY_LANDMARKS, CENTRO_LANDMARKS, buildLater, finishNext } = models;
    const ctx = { skip: new Set() }, rows = [];
    const loadingStart = performance.now();
    models.prepareLandmarks({ skip: new Set(), renderer: true });
    const loadingMs = performance.now() - loadingStart;
    // Keep readback out of build timings. Read a shared map only once,
    // while retaining all the places that actually draw it.
    const owners = new WeakMap(), textures = [];
    function trackMaps(group, name) {
      const seen = new Set();
      group?.traverse(m => {
        if (!m.isMesh) return;
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          const map = mat?.map;
          if (!map?.isCanvasTexture || seen.has(map)) continue;
          seen.add(map);
          let record = owners.get(map);
          if (!record) {
            const cv = map.image, { width, height } = cv;
            if (!width || !height) throw Error('Empty canvas on '+name);
            const data = cv.getContext('2d').getImageData(0,0,width,height).data;
            let hash = 2166136261, visible = 0;
            for (let i=0; i<data.length; i++) {
              hash = Math.imul(hash ^ data[i], 16777619);
              if ((i&3)===3 && data[i]) visible++;
            }
            record = { mesh:m.name, width, height, visible, hash:hash>>>0, owners:[] };
            owners.set(map,record);
            textures.push(record);
          }
          record.owners.push(name);
        }
      });
    }
    function digest(group) {
      let hash = 2166136261, meshes = 0, tris = 0, instances = 2166136261, mosaic = 2166136261;
      group?.traverse(m => {
        if (!m.isMesh) return;
        const g = m.geometry;
        for (const attr of [m.instanceMatrix, m.instanceColor]) {
          if (!attr) continue;
          const a = attr.array, bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
          for (let i = 0; i < bytes.length; i++) instances = Math.imul(instances ^ bytes[i], 16777619);
        }
        if (m.name === 'curva-mosaic') {
          const cv = m.material.map.image, bytes = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          for (let i = 0; i < bytes.length; i++) mosaic = Math.imul(mosaic ^ bytes[i], 16777619);
        }
        meshes++; tris += (g.index || g.attributes.position).count / 3;
        for (const attr of [g.index, ...Object.keys(g.attributes).sort().map(k => g.attributes[k])]) {
          if (!attr) continue;
          const a = attr.array, bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
          for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 16777619);
        }
        g.dispose();
      });
      return { hash, meshes, tris, instances, mosaic, palms: group?.userData.palms?.length || 0, trees: group?.userData.trees?.length || 0 };
    }
    for (const l of [...CENTRO_LANDMARKS, ...CITY_LANDMARKS]) {
      const t = performance.now();
      const job = l.buildSteps?.(ctx);
      let group, worst = 0, steps = 0;
      for (;;) {
        const start = models.slice.t0 = performance.now();
        const step = buildLater(() => job ? job.next() : { value: l.build(ctx), done: true });
        worst = Math.max(worst, performance.now() - start);
        steps++;
        if (step.done) { group = step.value; break; }
      }
      const build = performance.now() - t;
      let pending;
      do {
        const start = models.slice.t0 = performance.now();
        pending = finishNext();
        worst = Math.max(worst, performance.now() - start);
      } while (pending);
      const total = performance.now() - t;
      if (audit) trackMaps(group,l.name);
      rows.push({ name: l.name, build, total, worst, steps, ...digest(group) });
    }

    // Force every checkpoint to suspend. Alternate independent jobs so an
    // accidentally shared collector cannot hide behind sequential execution.
    models.slice.ms = -1;
    const names = ['Monumento a Ruggero Settimo', 'Monumento a Carlo Cottone', 'Monumento a Ignazio Florio', 'Monumento a Vittorio Emanuele II',
      'Monumento ai Caduti e alla Libertà', 'Monumento a Giuseppe Garibaldi', 'Monumento a Francesco Crispi',
      'Chiesa di Santa Maria della Grotta al Cassaro', 'Baia del Corallo shore -17_-20', 'Stazione Centrale', 'Albero Falcone', 'Tempietto (Palchetto della Musica)', 'school Istituto Gonzaga',
      'Villa Zito', 'Villa Pajno', 'Villa Airoldi', 'Villa Whitaker', 'Villino Favaloro', 'Casina di Villa Trabia',
      "Conca d'Oro", 'La Torre', 'Forum Palermo', 'Politeama Garibaldi', 'Mondello beach front', 'Mondello beach gate', 'Antico Stabilimento Balneare di Mondello', 'Mondello cabins north', 'Villa Garibaldi (giant ficus)', 'Stadio Renzo Barbera', 'Giardino Inglese', 'Sferracavallo harbour boats', 'Via Barcarello east shore -15_-20'];
    const jobs = CITY_LANDMARKS.filter(l => names.includes(l.name) && l.buildSteps)
      .map(l => ({ name: l.name, job: l.buildSteps(ctx) }));
    while (jobs.length) {
      for (let i = jobs.length - 1; i >= 0; i--) {
        const { name, job } = jobs[i], step = buildLater(() => job.next());
        if (!step.done) continue;
        while (finishNext()) {}
        const actual = digest(step.value), expected = rows.find(r => r.name === name);
        for (const k in actual) if (actual[k] !== expected[k]) throw Error(name + ' changed when interleaved: ' + k);
        jobs.splice(i, 1);
      }
    }
    // A synchronous viewer can ask for a material while its streaming
    // paint job is paused. It must finish that canvas exactly once. A
    // subsequent texture restore starts with a fresh canvas.
    const key = 'testSuspendedPaint';
    let starts = 0, finishes = 0;
    models.defMat(key, 8, 8, [1, 1], function* (g) {
      starts++;
      g.fillStyle = '#ff0000'; g.fillRect(0, 0, 4, 8);
      yield;
      g.fillStyle = '#0000ff'; g.fillRect(4, 0, 4, 8);
      finishes++;
    });
    const sample = () => {
      models.begin(); models.box(key, 1, 1, 1);
      return models.end('testPaint').children[0].material.map;
    };
    const tex = buildLater(sample);
    if (!finishNext() || starts !== 1 || finishes !== 0) throw Error('Painter did not pause');
    if (sample() !== tex || finishes !== 1) throw Error('Synchronous paint did not resume');
    while (finishNext()) {}
    tex.dispose();
    const pixels = tex.image.getContext('2d').getImageData(0, 0, 8, 1).data;
    if (starts !== 2 || finishes !== 2 || pixels[0] !== 255 || pixels[30] !== 255) throw Error('Incomplete texture restore');

    return { rows, loadingMs, textures };
  }, !!process.env.LANDMARK_TEXTURES);
  if (process.env.LANDMARK_TEXTURES) {
    fs.writeFileSync(process.env.LANDMARK_TEXTURES, JSON.stringify(textures,null,2));
    console.log(textures.length,'landmark canvases,',textures.filter(t=>!t.visible).length,'fully transparent');
  }
  console.log("Landmark preparation (ms)", loadingMs);
  if (errors.length) throw Error(errors.join('\n'));
  if (process.argv[4]) {
    const baseline = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
    if (baseline.length !== rows.length) throw Error('Landmark count changed');
    rows.forEach((row, i) => {
      for (const key of ['name', 'meshes', 'tris', 'hash', 'instances', 'mosaic', 'palms', 'trees']) {
        if (!(key in baseline[i])) continue;
        if (row[key] !== baseline[i][key]) throw Error(row.name + ' differs from baseline: ' + key);
      }
    });
    console.log('Matched', rows.length, 'landmarks');
  }
  fs.writeFileSync(process.argv[2] || 'landmarks.json', JSON.stringify(rows, null, 2));
  for (const key of ['build', 'total', 'worst']) {
    const sorted = rows.slice().sort((a, b) => b[key] - a[key]);
    console.log(key, rows.length, 'sum', Math.round(rows.reduce((n, r) => n + r[key], 0)),
      'p95', sorted[Math.floor(rows.length * 0.05)][key].toFixed(1), sorted.slice(0, 5).map(r => [r.name, r[key].toFixed(1)]));
  }
} finally { await browser.close(); }
