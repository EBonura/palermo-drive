// tools/release/withbrowser.sh node tools/bench/surface-masks.mjs
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function compare() {
  const pool = await import(location.origin + '/src/workers/work-pool.js');
  const { surfaceBits } = await import(location.origin + '/src/city/surface-task.js');
  const { rasterBits } = await import(location.origin + '/src/core/raster-bits.js');
  function finish(it) { for (;;) { const r = it.next(); if (r.done) return r.value; } }
  const { surfaceSupport } = await import(location.origin + '/src/workers/probe.js');
  const support = await surfaceSupport();
  if (!support) throw Error('No surface worker support');
  const differences = [];
  // Compare a cold canvas with the same canvas after repeated reads.
  // Worker parity alone misses a page that switches rasterisers mid-tile.
  for (const id of ['-1_1', '1_0', '0_0', '-6_-6']) {
    const { streets: { asphalt } } = await (await fetch('/world/tiles/' + id + '.json')).json();
    const [x, z] = id.split('_').map(i => i * 500);
    const fresh = await import(location.origin + '/src/core/raster-bits.js?cold=' + id);
    const draw = () => finish(fresh.rasterBits([asphalt], [x, z, x + 500, z + 500], 2));
    const cold = draw(), repeat = draw();
    let changed = 0;
    for (let j = 0; j < cold.length; j++) {
      for (let bits = cold[j] ^ repeat[j]; bits; bits &= bits - 1) changed++;
    }
    if (changed) differences.push([id, 'cold asphalt cells', changed]);
  }
  for (const id of ['2_0', '0_-2', '-7_-20', '-6_-3', '-2_-4', '1_0', '0_0', '-6_-6']) {
    const { streets: st } = await (await fetch('/world/tiles/' + id + '.json')).json();
    const [x0, z0] = id.split('_').map(i => i * 500);
    const job = { st, x0, z0, RK: 2, RW: 1000, paint: support.paint };
    const worker = await pool.run('surfaces', job);
    if (!worker) throw Error('Worker did not produce masks');
    const { asphalt = [], paving = [], raised = [], green = [], median = [], verge = [] } = st;
    const aoi = [x0, z0, x0 + 500, z0 + 500];
    const make = (layers, k = 1) => finish(rasterBits(layers, aoi, k));
    const expected = {
      ...finish(surfaceBits(job)),
      road: make([asphalt]), block: make([paving, raised, green]),
      asphalt: make([asphalt], 2), paving: make([paving]),
      kerbed: make([raised.concat(median), green.concat(verge), paving]),
      lawn: make([green.concat(verge)])
    };
    const actual = { ...worker, ...worker.paint };
    for (const [key, a] of Object.entries(expected)) {
      if (!support.paint && !(key in worker)) continue;
      const b = actual[key];
      if (a === b) continue;
      if (!a || !b || a.length !== b.length) throw Error(id + ' invalid ' + key);
      let diff = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
      if (diff) differences.push([id, key, diff]);
    }
  }
  return { differences, paint: support.paint };
}

// Run with --webkit after building the WKWebView harness via gpucost.mjs.
async function webkit(url) {
  const dir = await mkdtemp(join(tmpdir(), 'pd-surface-'));
  try {
    const file = join(dir, 'probe.js');
    await writeFile(file, `const post = s => window.webkit.messageHandlers.probe.postMessage(s);
      (${compare})().then(r => post(JSON.stringify(r)), e => post(String(e))).finally(() => post('done'));`);
    const { stdout } = await promisify(execFile)('tools/build/.cache/wk', [url, file, '844', '390', '45']);
    return JSON.parse(stdout.split('\n')[0]);
  } finally { await rm(dir, { recursive: true, force: true }); }
}

async function chrome(url) {
  const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--use-angle=metal', '--enable-gpu'] });
  try {
    const page = await browser.newPage();
    await page.goto(url);
    return await page.evaluate(compare);
  } finally { await browser.close(); }
}

const { server, port } = await startServer(process.cwd(), '');
try {
  const run = process.argv.includes('--webkit') ? webkit : chrome;
  const report = await run('http://127.0.0.1:' + port + '/src/core/raster-bits.js');
  if (report.differences.length) throw Error('Mask byte differences ' + JSON.stringify(report));
  console.log('Four cold asphalt masks repeat exactly. Surface masks match across eight tiles. Worker placement masks enabled', report.paint);
} finally { server.close(); }
