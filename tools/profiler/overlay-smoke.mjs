// Browser smoke check for the opt-in profiler module without editing protected
// game integration files. Run from the repo root: node tools/profiler/overlay-smoke.mjs
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const require = createRequire(path.join(ROOT, 'tools/build/package.json'));
const puppeteer = require('puppeteer-core');
const { startServer } = await import('../build/serve.mjs');
const { CHROME, GPU_ARGS } = await import('../build/browser.mjs');
const { server, port } = await startServer(ROOT, '');
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/manifest.webmanifest`);
  const results = await page.evaluate(async () => {
    const { startProfiler } = await import('/src/profiler/profiler.js');
    const canvas = document.createElement('canvas'); document.body.appendChild(canvas);
    let draws = 0;
    const renderer = {
      domElement: canvas,
      info: { autoReset: true, render: { calls: 1, triangles: 12, lines: 0 }, memory: { geometries: 2, textures: 3 } },
      getContext: () => ({}),
      render() { draws++; },
    };
    const game = { state: 'play' };
    const world = { stats: () => ({ tiles: 7, queued: 2 }) };
    const perf = { stats: () => ({ refreshMs: 1000 / 60, ratio: 1, state: { mode: 60 } }), hud: () => 'gfx manual' };
    const step = async (profiler, n = 65) => {
      for (let i = 0; i < n; i++) {
        await new Promise(requestAnimationFrame);
        const t = performance.now(); profiler.beginFrame(t); renderer.render(null, null); profiler.endFrame(t, false);
      }
    };

    const light = startProfiler({ game, renderer, world, perf, mode: 'light' });
    await step(light);
    const text = document.querySelector('#pd-profiler .pd-info')?.textContent || '';
    const chart = document.querySelector('#pd-profiler canvas');
    light.startRecording(); await step(light, 3); light.stopRecording(); light.reset();
    light.startRecording(); await step(light, 3); light.stopRecording();
    const createObjectURL = URL.createObjectURL, clickAnchor = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = blob => { window.__pdpeExportBlob = blob; return createObjectURL.call(URL, blob); };
    HTMLAnchorElement.prototype.click = function () {};
    light.exportJson();
    const exported = JSON.parse(await window.__pdpeExportBlob.text());
    URL.createObjectURL = createObjectURL; HTMLAnchorElement.prototype.click = clickAnchor;
    light.dispose();
    const fps = startProfiler({ game, renderer, world, perf, mode: 'fps' });
    await step(fps, 5);
    const pill = document.querySelector('#pd-profiler-pill')?.textContent || '';
    const panelAbsent = !document.querySelector('#pd-profiler');
    fps.dispose();
    const deep = startProfiler({ game, renderer, world, perf, mode: 'deep' });
    await step(deep, 3);
    const gpuN = document.querySelector('#pd-profiler .pd-info')?.textContent.includes('GPU  N/A') || false;
    deep.dispose(); canvas.remove();
    return { draws, lightPanel: !!text, hasChart: !!chart?.width, hasControls: text.includes('DRAWN FPS'), exportFormat: exported.format, exportedSamples: exported.samples.length, fpsPill: pill, fpsPanelAbsent: panelAbsent, deepGpuUnavailableLabel: gpuN };
  });
  console.log(JSON.stringify(results, null, 2));
  if (!results.draws || !results.lightPanel || !results.hasChart || !results.hasControls || results.exportFormat !== 'palermo-drive-profiler' || !results.exportedSamples || !results.fpsPill.startsWith('FPS ') || !results.fpsPanelAbsent || !results.deepGpuUnavailableLabel) process.exitCode = 1;
} finally {
  await browser.close(); server.close();
}
