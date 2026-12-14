// tools/release/withbrowser.sh node tools/tests/discarica-scene.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';
const req = createRequire(new URL('../build/package.json', import.meta.url));
const code = req('esbuild').buildSync({
  stdin: { contents: `
    export * as T from 'three';
    export { createDiscarica } from './src/events/discarica.js';
    export * from './src/events/discarica-ground.js';
  `, resolveDir: process.cwd() },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, format: 'iife', globalName: 'yard',
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
}).outputFiles[0].text;
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  for (const phone of [true, false]) {
    const p = await browser.newPage();
    await p.evaluate(phone => {
      window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
      window.matchMedia = () => ({ matches: phone });
      window.AudioContext = window.webkitAudioContext = undefined;
    }, phone);
    await p.addScriptTag({ content: code });
    const metrics = await p.evaluate(() => {
      const { T, createDiscarica, PIT, TRACK, RIM_Y, dumpDepth, dumpGround } = yard;
      let night = false;
      const scene = new T.Scene(), camera = new T.PerspectiveCamera(), segments = [];
      const car = { x: TRACK.x0, z: TRACK.z }, game = { state: 'test' };
      const dump = createDiscarica({
        scene, camera, car, game, walls2d: { addSeg(s) { segments.push(s); } },
        groundY: (x, z) => dumpGround(x, z, RIM_Y), isNight: () => night,
      });
      const step = dist => {
        camera.position.set(PIT.x - dist, RIM_Y + 3, PIT.z);
        dump.update(.016);
      };
      step(1100);
      if (dump.built()) throw Error('loaded while distant');
      step(150);
      if (!segments.length || segments.some(s => s.some((v, i) => v !== s.o[i]))) throw Error('inactive fence');
      const { g, bags, beams } = dump.parts;
      if (beams.some(m => m.visible)) throw Error('daytime beam overdraw');
      const track = g.getObjectByName('DumpTrack').geometry;
      for (let i = 0; i < track.attributes.normal.count; i++) {
        if (track.attributes.normal.getY(i) <= 0) throw Error('inverted road');
      }
      let bytes = 0, triangles = 0, meshes = 0, pixels = 0;
      const resources = new Map();
      const watch = r => {
        if (!r || resources.has(r)) return false;
        resources.set(r, 0);
        r.addEventListener('dispose', () => resources.set(r, resources.get(r) + 1));
        return true;
      };
      g.traverse(m => {
        if (!m.isMesh) return;
        meshes++;
        const geo = m.geometry;
        triangles += (geo.index?.count || geo.attributes.position.count) / 3 * (m.count ?? 1);
        if (watch(geo)) {
          bytes += geo.index?.array.byteLength || 0;
          for (const a of Object.values(geo.attributes)) {
            if (!a.array.every(Number.isFinite)) throw Error('invalid vertex');
            bytes += a.array.byteLength;
          }
        }
        if (m.isInstancedMesh) {
          watch(m);
          bytes += m.instanceMatrix.array.byteLength + (m.instanceColor?.array.byteLength || 0);
        }
        watch(m.material);
        const t = m.material.map;
        if (watch(t)) pixels += t.image.width * t.image.height;
      });
      night = true; step(100);
      if (beams.some(m => !m.visible || m.material.opacity !== .1)) throw Error('missing night beams');
      step(1100);
      if (dump.built() || segments.some(s => s[0] === s.o[0])) throw Error('unload');
      if ([...resources.values()].some(n => n !== 1)) throw Error('incorrect disposal');
      step(150);
      if (!dump.parts.beams.every(b => b.visible) || dump.builds !== 2) throw Error('night re-entry');
      if (!bags.instanceMatrix.array.every((x, i) => x === dump.parts.bags.instanceMatrix.array[i])) throw Error('moved bags');
      // An airborne car touching down at the bottom still registers the
      // same mission fall, impact and camera deck height.
      car.x = PIT.x; car.z = PIT.z;
      const depth = dumpDepth(PIT.x, PIT.z);
      const ball = { y: RIM_Y, air: true, hit: 0 };
      dump.plunge(car, ball);
      if (!dump.state.air || Math.abs(car.deck - depth) > .01) throw Error('airborne deck');
      ball.air = false; ball.y -= depth; dump.plunge(car, ball);
      if (dump.state.air || !dump.inPit() || dump.state.landings !== 1 ||
          Math.abs(dump.state.lastFall - depth) > .01 || ball.hit !== 24) throw Error('landing');
      return { bytes, pixels, meshes, triangles, bags: bags.count };
    });
    console.log(phone ? 'Mobile' : 'Desktop', metrics);
    assert.ok(metrics.meshes <= 23 && metrics.pixels <= 180000);
    assert.ok(metrics.triangles < (phone ? 35000 : 60000));
    assert.ok(metrics.bags > (phone ? 900 : 1600));
    await p.close();
  }
} finally {
  await browser.close();
}
