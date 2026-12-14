// tools/release/withbrowser.sh node tools/perf/fleet-budget.mjs dist-stg
import { createRequire } from 'node:module';
import path from 'node:path';
import { startServer } from '../build/serve.mjs';

async function census() {
  // Count real renderer submissions, including instanced batches and split draws.
  // This is a geometry census. Run timing separately without this instrumentation.
  const G = window.game, R = G.renderer;
  const player = new Set();
  G.vehicle.rig.root.traverse(o => player.add(o));
  const buildings = new Set();
  for (const t of G.world.tiles.values()) {
    for (const [name, part] of Object.entries(t.parts)) {
      if (/^(bldFull|bldLow|bldDet|lm:)/.test(name)) part.traverse(o => buildings.add(o));
    }
  }
  const original = R.renderBufferDirect;
  const frames = [];
  try {
    for (let i = 0; i < 30; i++) {
      const data = {};
      R.renderBufferDirect = function (camera, scene, geometry, material, obj, group) {
        const info = R.info.render, start = info.triangles, calls = info.calls;
        const value = original.apply(this, arguments);
        const draws = info.calls - calls;
        if (!draws) return value;
        const name = obj.name;
        const key = camera !== G.camera ? 'otherPass' :
          player.has(obj) ? 'player' : (obj.userData.viewTree || typeof geometry.userData.solidTree === 'boolean') ? 'trees' :
          buildings.has(obj) || /^farcity_/.test(name) ? 'buildings' :
          /^prop_(panda|punto|smart|van|ape|apetaxi|scooter)($|_)/.test(name) ? 'parked' :
          /^traffic_(sign|decal)/.test(name) ? 'markings' :
          /^traffic_/.test(name) ? (name.endsWith('_far') ? 'movingFar' : 'movingNear') : 'other';
        const row = data[key] ||= [0, 0, 0];
        row[0] += info.triangles - start;
        row[1] += draws;
        row[2] += obj.isInstancedMesh ? obj.count : 1;
        return value;
      };
      await new Promise(requestAnimationFrame);
      if (data.other) frames.push(data);
    }
  } finally { R.renderBufferDirect = original; }
  if (!frames.length) throw Error('No main camera draws');
  const mean = {};
  for (const frame of frames) for (const [key, row] of Object.entries(frame)) {
    const sum = mean[key] ||= [0, 0, 0];
    row.forEach((n, i) => sum[i] += n);
  }
  for (const row of Object.values(mean)) row.forEach((n, i) => row[i] = Math.round(n / frames.length));
  return { samples: frames.length, units: ['triangles', 'draws', 'batch instances including repeats'], mean };
}

const require = createRequire(new URL('../build/package.json', import.meta.url));
const browser = await require('puppeteer-core').launch({
  executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  const { server, port } = await startServer(path.resolve(process.argv[2] || 'dist-stg'), '');
  try {
    for (const at of ['1434,243.9,-2.61', '17.5,0,0', '1092,-163,-2.61', '932,-344,-2.61']) {
      const page = await browser.newPage();
      await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      page.on('pageerror', e => console.error(e.message));
      await page.evaluateOnNewDocument(() => {
        let seed = 42;
        Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      });
      await page.goto(`http://127.0.0.1:${port}/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=${at}&cam=0`);
      await page.waitForFunction(() => window.game?.world && !document.querySelector('#loading:not(.gone)'), { timeout: 100000 });
      await new Promise(r => setTimeout(r, 2800));
      console.log(JSON.stringify({ at, ...await page.evaluate(census) }));
      await page.close();
    }
  } finally { server.close(); }
} finally { await browser.close(); }
