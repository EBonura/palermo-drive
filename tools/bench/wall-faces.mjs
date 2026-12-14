// tools/release/withbrowser.sh node tools/bench/wall-faces.mjs <before> <after> [--ranges]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
async function sample(root, id, at, ranges = false) {
  const { server, port } = await startServer(resolve(root), '');
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    // Compare the original triangle order before the renderer sorts by cell.
    await page.goto(`http://127.0.0.1:${port}/?play&debug&keepgeo&lean=occ,noparts,shadow,walk&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(id => window.game && [...game.world.tiles.values()].some(t => t.id === id && t.lod === 2), { timeout: 90000 }, id);
    return await page.evaluate(async (id, ranges) => {
      const t = [...game.world.tiles.values()].find(t => t.id === id);
      const wall = t.parts.fences.children.find(m => m.geometry?.attributes.aLayer && !m.isInstancedMesh);
      const g = wall.geometry, pos = g.attributes.position;
      const hash = async a => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', a))).map(n => n.toString(16).padStart(2, '0')).join('');
      const report = { tris: t.parts.fences.userData.tris };
      let bytes = g.index?.array.byteLength || 0;
      async function expanded(a) {
        if (!g.index) return hash(a.array);
        const ix = g.index.array, d = a.itemSize, out = new a.array.constructor(ix.length * d);
        for (let i = 0; i < ix.length; i++) {
          if (ix[i] >= a.count) throw Error('Invalid wall index');
          for (let j = 0; j < d; j++) out[i*d+j] = a.array[ix[i]*d+j];
        }
        return hash(out);
      }
      for (const [name, a] of Object.entries(g.attributes)) {
        bytes += a.array.byteLength;
        report[name] = await expanded(a);
      }
      const segs = new Map();
      for (const list of game.walls2d.ext.m.values()) for (const s of list) {
        if (s.fn?.wk && s.fn.tile?.wall === wall && !s.fn.gone) segs.set(s.fn.id, s);
      }
      let dirty = 0, full = 0;
      const sorted = [...segs.keys()].sort();
      report.pieces = sorted.length;
      for (const i of new Set([0, sorted.length >> 1, sorted.length - 1])) {
        if (!sorted.length) break;
        const seg = segs.get(sorted[i]);
        const start = pos.updateRanges.length;
        if (!game.hooks.breakFence(seg, 100, 1, 0, { vx: 100, vz: 0 })) throw Error('Break failed');
        const { v0, v1 } = seg.fn;
        if (ranges && v1 > v0) {
          const r = pos.updateRanges[start];
          if (!r || r.start !== v0 * 3 || r.count !== (v1 - v0) * 3) throw Error('Incorrect wall update');
          dirty += r.count * pos.array.BYTES_PER_ELEMENT;
          full += pos.array.byteLength;
        }
        report[sorted[i]] = await expanded(pos);
      }
      return { vertices: pos.count, bytes, report, dirty, full };
    }, id, ranges);
  } finally { await page.close(); server.close(); }
}
try {
  const ranges = process.argv.includes('--ranges');
  let pieces = 0;
  for (const [id, at] of [['-6_-4', '-2745,-1560,3'], ['1_-1', '970,-235,-2.6'], ['0_0', '72,25,0']]) {
    const a = await sample(process.argv[2], id, at), b = await sample(process.argv[3], id, at, ranges);
    console.log(id, a.vertices, b.vertices, a.bytes, b.bytes, b.report.pieces);
    assert.deepEqual(b.report, a.report);
    if (ranges) {
      assert.equal(b.vertices, a.vertices);
      assert.equal(b.bytes, a.bytes);
      console.log('Position bytes', b.full, 'to', b.dirty);
      if (b.report.pieces) assert.ok(b.dirty > 0 && b.dirty < b.full);
    } else assert.ok(b.vertices < a.vertices && b.bytes < a.bytes);
    pieces += b.report.pieces;
  }
  assert.ok(pieces > 0);
} finally { await browser.close(); }
