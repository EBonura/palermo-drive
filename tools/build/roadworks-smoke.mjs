// tools/release/withbrowser.sh node tools/build/roadworks-smoke.mjs
// Check roadwork signs, both Ponte Corleone decks and a mobile closure in one headless browser.
import assert from 'node:assert/strict';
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
  await page.setContent(`<base href="/"><link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three'), scene = new T.Scene(), { default: setup } = await import('/src/jobs/job-roadworks.js');
    const B = await import('/src/roads/bridges.js'), ground = () => 0;
    B.initStructs({ wallGrid: null, ground, hasTile: () => true, exact: ground });
    B.registerStructs(await (await fetch('/world/tiles/-3_5.json')).json(), '-3_5');
    const kinds = {}, car = { x: -1472, z: 2849 }, walls = [];
    const G = { NX: [], NZ: [], EDGES: [], eachEdgeNear() {}, tileLoaded: () => true, edgeFor: () => false };
    const lang = { code: 'it' }, ctx = {
      car, scene, kinds, traffic: { debug: { G } }, params: new URLSearchParams('debug'),
      isDark: () => false, groundAt: ground, lang: () => lang.code, guide: { has: () => false },
      walls2d: { cell: 10, query() {}, key: (a, b) => a * 100003 + b, m: new Map(), addSeg: w => walls.push(w) },
      pedestrians: {}, snapRoad: (x, z) => ({ x, z, dx: 0, dz: 1, w: 8, d: 0 }),
    };
    setup(ctx);
    kinds.roadworks.tick(.6);
    const site = ctx.roadworks.closeRoadAt(0, 0, { workers: false });
    const out = {};
    for (const mesh of scene.children.filter(o => o.name.startsWith('roadworks'))) {
      const g = mesh.geometry, pos = g.attributes.position, a = new T.Vector3(), b = a.clone(), c = a.clone(), n = a.clone();
      let back = 0;
      for (let i = 0; i < g.drawRange.count; i += 3) {
        const j = g.index.getX(i);
        a.fromBufferAttribute(pos, j); b.fromBufferAttribute(pos, g.index.getX(i + 1)); c.fromBufferAttribute(pos, g.index.getX(i + 2));
        n.fromBufferAttribute(g.attributes.normal, j);
        if (b.sub(a).cross(c.sub(a)).dot(n) <= 0) back++;
      }
      const bytes = Object.values(g.attributes).reduce((v, k) => v + k.array.byteLength, g.index.array.byteLength);
      out[mesh.name] = { bytes, tris: g.drawRange.count / 3, back };
    }
    const mobile = scene.getObjectByName('roadworks'), slot = window.__works.pool[0];
    const initial = mobile.material.map.image.toDataURL(), originalWalls = walls.slice(-2);
    site.remove();
    if (site.alive() || mobile.visible || mobile.geometry.drawRange.count) throw Error('release');
    lang.code = 'en';
    const again = ctx.roadworks.closeRoadAt(0, 0, { workers: false });
    if (window.__works.pool.length !== 1 || slot.mesh !== mobile || !mobile.visible) throw Error('pool reuse');
    if (JSON.stringify(originalWalls) !== JSON.stringify(walls.slice(-2))) throw Error('closure changed');
    if (mobile.material.map.image.toDataURL() === initial) throw Error('language change');
    for (const a of Object.values(mobile.geometry.attributes)) {
      if (a.updateRanges.length !== 1 || a.updateRanges[0].count !== slot.buf.nv * a.itemSize) throw Error('upload range');
    }
    ctx.isDark = () => true; kinds.roadworks.tick(.02);
    if (!slot.lampMesh.visible || !window.__works.corleone.lampMesh.visible) throw Error('night lighting');
    again.remove();
    return out;
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.equal(Object.keys(result).length, 4);
  assert.ok(result.roadworks_corleone.tris > 2500 && result.roadworks.tris > 800);
  assert.ok(Object.values(result).every(o => o.back === 0 && o.bytes < 310000));
} finally {
  await browser.close();
  server.close();
}
