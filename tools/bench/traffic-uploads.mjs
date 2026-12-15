// tools/release/withbrowser.sh node tools/bench/traffic-uploads.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const at of ['78,121,-2.6', '1434,243.9,-2.61']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.pedestrians && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    // Start once there are live slots. A fixed sleep could end before
    // traffic streamed in under load, leaving the attribute map empty.
    await page.waitForFunction(() => {
      let live = false;
      game.scene.traverse(m => {
        if (m.name.startsWith('traffic_') && m.userData.owner && m.count && m.geometry.attributes.wheelMotion)
          live = true;
      });
      return live;
    }, { timeout: 60000, polling: 300 });
    const result = await page.evaluate(async () => {
      const gl = game.renderer.getContext();
      const attrs = new Map();
      game.scene.traverse(m => {
        // Ownership arrays are lazy. A batch still empty when this test
        // begins can receive every visible car after a camera or LOD change.
        if (!m.name.startsWith('traffic_') || !m.instanceColor || !m.userData.viewMaterial) return;
        attrs.set(m.instanceColor.array, { mesh:m, width:3, kind:'paint' });
        attrs.set(m.instanceMatrix.array, { mesh:m, width:16, kind:'matrix' });
        const motion = m.geometry.attributes.wheelMotion;
        if (motion) attrs.set(motion.array, { mesh:m, width:2, kind:'wheel' });
      });
      // A parked camera can face away from every moving vehicle. Track
      // the nearest occupied wheel batch, keeping its source in view.
      // This changes only the benchmark camera, never the draw lists.
      const previousCamera = game.filmCam;
      game.filmCam = camera => {
        let nearest = Infinity, x, y, z;
        for (const {mesh,kind} of attrs.values()) {
          if (kind !== 'wheel') continue;
          const a = mesh.instanceMatrix.array;
          for (let j=0; j<mesh.count*16; j+=16) {
            const d = (a[j+12]-game.car.x)**2 + (a[j+14]-game.car.z)**2;
            if (d>=nearest) continue;
            nearest=d; x=a[j+12]; y=a[j+13]; z=a[j+14];
          }
        }
        if (Number.isFinite(nearest)) {
          camera.position.set(x+4,y+7,z+6);
          camera.lookAt(x,y,z);
        }
      };
      const original = gl.bufferSubData;
      const stats = {};
      for (const key of ['paint','matrix','wheel']) stats[key] = { checks:0, full:0, sent:0 };
      let error = '';
      gl.bufferSubData = function (target, offset, array, first, length) {
        const res = original.apply(this, arguments);
        const slot = attrs.get(array);
        if (slot && stats[slot.kind].checks < 36) {
          const { mesh, width, kind } = slot, need = mesh.count * width;
          if (kind !== 'paint' && (first !== 0 || length !== need)) error = 'invalid active prefix';
          if (offset !== first * 4 || first % width || !length || length % width || first + length > array.length)
            error = 'invalid slot range';
          const live = new Uint32Array(need), cpu = new Uint32Array(array.buffer, array.byteOffset, need);
          gl.getBufferSubData(target, 0, live);
          if (live.some((word, i) => word !== cpu[i])) error = 'GPU data differs';
          stats[kind].full += array.byteLength;
          stats[kind].sent += 4 * length;
          stats[kind].checks++;
        }
        return res;
      };
      try {
        for (let i = 0; i < 240 && Object.values(stats).some(s => s.checks < 36); i++) {
          // Simulate owner changes at both ends without moving the vehicles.
          for (const {mesh,kind} of attrs.values()) {
            if (kind !== 'paint' || !mesh.count || !mesh.userData.owner) continue;
            const n = i % 2 ? mesh.count - 1 : 0;
            mesh.userData.owner[n] = -1;
            mesh.instanceColor.array[n * 3] = -1;
          }
          await new Promise(requestAnimationFrame);
        }
      } finally { gl.bufferSubData = original; game.filmCam = previousCamera; }
      return { stats, error, tracked:attrs.size, live:[...attrs.values()].filter(v=>v.kind==='paint'&&v.mesh.count).length };
    });
    console.log(at, result);
    assert.equal(result.error, '');
    for (const s of Object.values(result.stats))
      assert.ok(s.checks > 0 && s.sent > 0 && s.sent < s.full);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
