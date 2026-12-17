// tools/release/withbrowser.sh node tools/bench/scene-rebuild.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const at of ['1434,243.9,-2.61','-830,-1830,0']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=${at}`);
    await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    await new Promise(r => setTimeout(r, 4500));
    const result = await page.evaluate(() => {
      const { renderer: r, camera, scene, lean } = game;
      const prepare = () => {
        scene.onBeforeRender(r, scene, camera);
        const visible = new Set(scene.children);
        scene.onAfterRender(r, scene, camera);
        return visible;
      };
      for (let i = 0; i < 32; i++) prepare();
      const leaves = lean.debug.leaves();
      const original = leaves.slice();
      const template = leaves.find(o => o.type === 'Mesh' && !o.isInstancedMesh && o.geometry.boundingBox &&
        o.geometry.attributes.position.count < 500 && !o.geometry.boundingBox.isEmpty());
      const make = behind => {
        const o = new template.constructor(template.geometry, template.material);
        o.matrixAutoUpdate = false;
        o.visible = true;
        o.scale.setScalar(0.001);
        move(o, behind);
        return o;
      };
      function move(o, behind) {
        const center = o.geometry.boundingBox.getCenter(camera.position.clone());
        o.position.copy(camera.position).addScaledVector(camera.getWorldDirection(center.clone()), behind ? -50 : 2);
        o.position.addScaledVector(center, -0.001);
        o.updateMatrix();
      }
      lean.trackHidden = true;
      const a = make(false), b = make(true);
      const check = (inside, outside) => {
        const visible = prepare();
        if (!visible.has(inside) || visible.has(outside) || !lean.hiddenNow.includes(outside)) throw Error('Incorrect mesh visibility');
      };
      scene.add(a, b);
      check(a, b);
      // Trigger a rebuild and a matrix change together without shifting either slot.
      const extra = make(false);
      move(a, true); move(b, false);
      scene.add(extra);
      check(b, a);
      scene.remove(a);
      prepare();
      if (leaves.includes(a)) throw Error('Stale leaf');
      scene.add(a);
      check(b, a);
      // A nested group can replace a non-terminal child without changing
      // its length or last child. The neighbouring settled group must keep
      // its slot, while this one must replace its box on the same frame.
      const group = () => {
        const g = new (scene.children.find(o => o.isGroup).constructor)();
        g.name = 'props_test';
        g.matrixAutoUpdate = false;
        return g;
      };
      const fixed = group(), variable = group(), nested = group();
      const first = make(false), second = make(false), last = make(true);
      fixed.add(first);
      nested.add(second, last);
      variable.add(nested);
      scene.add(fixed, variable);
      for (let i = 0; i < 4; i++) prepare();
      const before = lean.stats().reusedLeaves;
      const replacement = make(true);
      nested.remove(second);
      nested.add(replacement);
      nested.children.reverse(); // preserve the old last child
      check(first, replacement);
      if (leaves.includes(second) || !leaves.includes(last)) throw Error('Stale nested span');
      if (!(lean.stats().reusedLeaves > before)) throw Error('No stable span reused');
      nested.add(first);
      check(first, last);
      if (leaves.filter(l => l === first).length !== 1) throw Error('Reparented leaf duplicated');
      scene.remove(fixed, variable);
      prepare();
      // Force the packed array to grow, then shrink back to its original contents.
      const many = Array.from({ length: original.length + 512 }, () => make(false));
      for (const m of many) scene.add(m);
      check(b, a);
      for (const m of many) scene.remove(m);
      scene.remove(a, b, extra);
      lean.trackHidden = false;
      prepare();
      if (original.length !== leaves.length || original.some((o, i) => leaves[i] !== o)) throw Error('Leaf list changed');
      return { original: original.length, added: many.length, hidden: lean.hiddenNow.length };
    });
    console.log(at, result);
    assert.equal(result.hidden, 0);
    await page.close();
  }
} finally { await browser.close(); server.close(); }
