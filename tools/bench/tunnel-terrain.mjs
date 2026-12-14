// tools/release/withbrowser.sh node tools/bench/tunnel-terrain.mjs <reference> <candidate>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
async function measure(root, id, at) {
  const { server, port } = await startServer(root, '');
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&keepgeo&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(id => window.game && [...game.world.tiles.values()].some(t => t.id === id && t.lod === 2 && t.phys), { timeout: 90000 }, id);
    return await page.evaluate(async id => {
      const tile = [...game.world.tiles.values()].find(t => t.id === id);
      const terrain = tile.parts.terrain, g = terrain.geometry;
      const hash = async a => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', a))).map(n => n.toString(16).padStart(2, '0')).join('');
      const report = { cut: terrain.userData.cut, vertices: g.attributes.position.count, index: await hash(g.index.array) };
      for (const [name, attr] of Object.entries(g.attributes)) report[name] = await hash(attr.array);
      for (const key of ['raised', 'hard', 'sandb']) if (tile[key]) report[key] = await hash(tile[key]);
      if (id === '0_-2') {
        report.structures = {};
        for (const name of ['struct_b361705666', 'struct_b389257525', 'struct_b926609497']) {
          const groups = game.scene.getObjectsByProperty('name', name);
          if (!groups.length) throw new Error(name + ' count ' + groups.length);
          const geometries = [];
          for (const group of groups) group.traverse(o => { if (o.geometry) geometries.push(o.geometry); });
          if (!geometries.length) throw new Error('Empty ' + name);
          report.structures[name] = await Promise.all(geometries.map(async geo => {
            const hashes = {};
            if (geo.index) hashes.index = await hash(geo.index.array);
            for (const [key, attr] of Object.entries(geo.attributes)) hashes[key] = await hash(attr.array);
            return hashes;
          }));
        }
      }
      return report;
    }, id);
  } finally {
    await page.close();
    server.close();
  }
}
try {
  for (const [id, at] of [['0_-2', '190,-735,0'], ['-6_-6', '-2700,-2570,0']]) {
    const before = await measure(process.argv[2], id, at);
    assert.ok(before.cut && before.raised && before.hard);
    const after = await measure(process.argv[3], id, at);
    assert.deepEqual(after, before);
    console.log(id, after.vertices, 'vertices, terrain attributes, indices and surface masks match');
  }
} finally {
  await browser.close();
}
