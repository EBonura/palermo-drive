// tools/release/withbrowser.sh node tools/build/expressway-smoke.mjs
// Verify real motorway tiles and directional signage in one headless browser.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import signs from '../../src/roads/expressway-signs.js';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const keys = new Set(signs.map(s => Math.floor(s.x / 500) + '_' + Math.floor(s.z / 500)));
  const sites = [...keys].filter(k => existsSync(new URL('../../world/tiles/' + k + '.json', import.meta.url)));
  const result = await page.evaluate(async sites => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const { hooks } = await import('/src/core/core.js');
    hooks.ground = () => 0;
    const { buildSigns } = await import('/src/roads/direction-signs.js');
    const { default: signs } = await import('/src/roads/expressway-signs.js');
    const { expresswayRails, fastIndex } = await import('/src/roads/expressway.js');
    const key = s => Math.floor(s.x / 500) + '_' + Math.floor(s.z / 500);
    // A19, A29 and the west arc of Viale Regione Siciliana.
    sites.push('-6_0', '-6_-1');
    let atlas, version, count = 0, bytes = 0, rails = 0;
    for (const k of sites) {
      const data = await (await fetch('/world/tiles/' + k + '.json')).json();
      const runs = expresswayRails(data, data.fences), index = fastIndex(data.roads);
      rails += runs.length;
      if (JSON.stringify(runs) !== JSON.stringify(expresswayRails(data, data.fences))) throw Error('unstable median');
      if (index) for (const r of runs) {
        const d = index.fast(r.p[0], r.p[1]);
        if (!Number.isFinite(d) || d > 40) throw Error('fast road distance');
      }
      const mine = signs.filter(s => key(s) === k);
      const built = buildSigns(data);
      if (!mine.length && !built) continue;
      const { group, segs } = built, [m] = group.children;
      if (group.children.length !== 1 || mine.length !== group.userData.signs || mine.length * 2 !== segs.length) throw Error(k + ' missing board or post');
      const g = m.geometry;
      if (g.index.count !== 3 * group.userData.tris || !g.attributes.uv.array.every(v => v >= 0 && v <= 1)) throw Error('bad index/UV');
      if (mine.length === 1 && mine[0].k === 'x') {
        const s = mine[0], p = g.attributes.position;
        const along = i => p.getX(i) * s.tx + p.getZ(i) * s.tz;
        for (let i = 8; i < p.count; i++) if (along(i) < along(0) + .035) throw Error('support obscures name');
      }
      count += mine.length;
      bytes += Object.values(g.attributes).reduce((sum, a) => sum + a.array.byteLength, g.index.array.byteLength);
      if (!atlas) { atlas = m.material.map; version = atlas.version; }
      if (m.material.map !== atlas || atlas.version !== version) throw Error('atlas repainted on tile load');
    }
    const { width, height } = atlas.image, pixels = () => atlas.image.toDataURL();
    const saved = pixels();
    atlas.onUpdate();
    if (atlas.image.width !== 1) throw Error('canvas held after upload');
    atlas.dispose();
    if (saved !== pixels()) throw Error('atlas repaint differs');
    return { width, height, count, bytes, rails };
  }, sites);
  console.log(result);
  assert.deepEqual(errors, []);
  assert.ok(result.count >= 27 && result.rails > 0);
  assert.ok(result.width * result.height <= 1600000 && result.bytes < 2300 * result.count);
} finally {
  await browser.close();
  server.close();
}
