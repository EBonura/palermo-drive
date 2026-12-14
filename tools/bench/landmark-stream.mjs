// tools/release/withbrowser.sh node tools/bench/landmark-stream.mjs dist [other-dist ...]
// Force cold tile changes, waiting for active builders between teleports.
// Frame gaps include the renderer and GPU. The slow-step log identifies CPU stalls.
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath: process.env.PD_CHROME,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});

async function stream(x, z) {
  const game = window.game, world = game.world, initial = world.stats();
  const lmCount = initial.lm?.length || 0, seen = new Set(initial.slow || []), slow = [], frames = [];
  const first = performance.now();
  let last = first;
  window.__missions.X.vehicle.teleport(x, z, 0);
  for (;;) {
    await new Promise(resolve => requestAnimationFrame(resolve));
    const now = performance.now();
    frames.push(now - last);
    last = now;
    if (frames.length % 10) continue;
    const stats = world.stats();
    for (const entry of stats.slow || []) {
      if (seen.has(entry)) continue;
      seen.add(entry);
      slow.push(entry);
    }
    if (now - first > 30000 || (now - first > 8000 && !stats.queued && !stats.pending && !stats.inflight)) break;
  }
  const stats = world.stats();
  frames.sort((a, b) => b - a);
  const landmarkSteps = slow.filter(([, task, stage]) =>
    stage === 'bldFull:lm' || stage === 'bldFull:finish' || task === 'landmarks');
  return {
    position: [Math.round(game.car.x), Math.round(game.car.z)], frames: frames.length,
    over50: frames.filter(ms => ms > 50).length, over100: frames.filter(ms => ms > 100).length,
    p99: Math.round(frames[Math.floor(frames.length * 0.01)]), max: Math.round(frames[0]),
    slowSteps: landmarkSteps.sort((a, b) => b[0] - a[0]).slice(0, 4),
    models: (stats.lm || []).slice(lmCount).sort((a, b) => b[1] - a[1]).slice(0, 3),
    queued: stats.queued,
  };
}

try {
  for (const root of process.argv.length > 2 ? process.argv.slice(2) : ['dist']) {
    const stops = process.env.PD_MALLS
      ? [[-4650, -7330], [-1666, -4097], [-458, -1014], [4465, 3100], [-5320, -1960]]
      : [[-7350, -9600], [17, 0]];
    const { server, port } = await startServer(path.resolve(root), '');
    const page = await browser.newPage();
    const errors = [];
    try {
      page.on('pageerror', err => errors.push(err.message));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
      await page.goto('http://127.0.0.1:' + port + '/?help=0&play&debug&fixres&at=17,0,0&time=13&p2p=off&weather=clear',
        { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__missions?.X?.vehicle && window.game?.world && !document.querySelector('#loading:not(.gone)'),
        { timeout: 90000 });
      await new Promise(resolve => setTimeout(resolve, 6500));
      await page.emulateCPUThrottling(3);
      for (const [x, z] of stops) {
        const result = await page.evaluate(stream, x, z);
        console.log(root, JSON.stringify(result));
        if (Math.hypot(result.position[0] - x, result.position[1] - z) > 50) errors.push('Teleport missed the requested tile');
      }
      if (errors.length) throw Error(errors.join('\n'));
    } finally { await page.close(); server.close(); }
  }
} finally { await browser.close(); }
