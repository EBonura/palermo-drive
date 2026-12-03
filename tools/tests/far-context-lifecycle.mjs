import assert from 'node:assert/strict';
import { build } from '../build/node_modules/esbuild/lib/main.js';

const bundle = await build({ entryPoints: ['src/context.js'], bundle: true, write: false, format: 'esm', platform: 'node', nodePaths: ['tools/build/node_modules'] });
const { createFarCity, createHills } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const originalFetch = globalThis.fetch;
try {
  for (const create of [createFarCity, createHills]) {
    let finish, signal;
    globalThis.fetch = (_, options) => { signal = options.signal; return new Promise(resolve => { finish = resolve; }); };
    const root = { add() { throw new Error('disposed layer added a mesh'); } };
    const layer = create({ root, F: { nx: 2, nz: 2, h: [0, 0, 0, 0], x0: 0, z0: 0, s: 100 }, T: 500, nk: (i, j) => i * 1000 + j, url: 'far.bin' });
    const pending = layer.load();
    layer.dispose(); layer.dispose();
    assert.equal(signal.aborted, true);
    finish({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) });
    await pending;
    assert.equal(layer.loaded, false, 'late completion must not decode a disposed layer');
    await layer.load();
  }
  const bytes = new Uint8Array(28), view = new DataView(bytes.buffer);
  bytes.set([80, 70, 67, 50, 1, 1]);
  view.setUint16(6, 1, true); view.setUint32(8, 1, true);
  bytes.set([100, 100, 100], 12);
  view.setUint16(19, 1, true);
  bytes.set([0, 0, 1, 1, 0, 0, 15], 21);
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => bytes.buffer });
  const children = new Set();
  const root = { add(mesh) { children.add(mesh); mesh.parent = this; }, remove(mesh) { children.delete(mesh); mesh.parent = null; } };
  const city = createFarCity({ root, F: { nx: 2, nz: 2, h: [0, 0, 0, 0], x0: 0, z0: 0, s: 100 }, T: 500, nk: (i, j) => i * 1000 + j, url: 'far.bin' });
  await city.load();
  for (const _ of city.sync(0, 0, 1000, () => true));
  assert.equal(children.size, 1);
  const mesh = [...children][0]; let disposed = 0;
  mesh.geometry.addEventListener('dispose', () => disposed++);
  city.dispose(); city.dispose();
  assert.equal(children.size, 0);
  assert.equal(disposed, 1, 'owned geometry is disposed once');

  const many = new Uint8Array(21 + 7 * 256), manyView = new DataView(many.buffer);
  many.set([80, 70, 67, 50, 1, 1]);
  manyView.setUint16(6, 1, true); manyView.setUint32(8, 256, true);
  many.set([100, 100, 100], 12); manyView.setUint16(19, 256, true);
  many.fill(1, 21 + 2 * 256, 21 + 4 * 256);
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => many.buffer });
  const interrupted = createFarCity({ root, F: { nx: 2, nz: 2, h: [0, 0, 0, 0], x0: 0, z0: 0, s: 100 }, T: 500, nk: (i, j) => i * 1000 + j, url: 'far.bin' });
  await interrupted.load();
  const task = interrupted.sync(0, 0, 1000, () => true);
  assert.equal(task.next().done, false, 'large chunk yields before mesh creation');
  interrupted.dispose();
  for (const _ of task);
  assert.equal(children.size, 0, 'a resumed task cannot recreate a disposed mesh');
} finally { globalThis.fetch = originalFetch; }
console.log('Far context disposal cancels requests and ignores late completions.');
