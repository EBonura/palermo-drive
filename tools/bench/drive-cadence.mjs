// node tools/bench/drive-cadence.mjs
import assert from 'node:assert/strict';
import { measureFrames } from '../perf/drives.mjs';

let clock = 0, draw = 0;
const game = {
  renderer: { info: { programs: [], render: { calls: 1, triangles: 2 } }, render() { clock += draw; } },
  perf: { frame() {} }, scene: {}, camera: {}, car: { x: 0, z: 0 },
};
// The WebKit probe injects the function as source into an isolated page.
const measure = Function('window', 'document', 'performance', 'setTimeout', 'return (' + measureFrames + ')')(
  { game }, { querySelector() {} }, { now: () => clock }, done => {
    for (const [at, update, render] of [[0, 1, 2], [17, 1, 14], [34, 13, 1], [67, 1, 1]]) {
      clock = at;
      game.perf.frame(at);
      clock += update;
      draw = render;
      game.renderer.render(game.scene, game.camera);
    }
    done();
  });
const { cadence, max, over25 } = await measure(1);
assert.equal(max, 29);
assert.equal(over25, 1);
assert.deepEqual(cadence.raf, { p99: 33, max: 33, over25: 1 });
assert.deepEqual(cadence.submitted, { p99: 29, max: 29, over25: 1 });
assert.deepEqual(cadence.cpu, { p99: 15, max: 15, over25: 0 });
console.log('Animation, CPU and submission timings match the synthetic drive.');
