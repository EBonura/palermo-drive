import assert from 'node:assert/strict';
import routes from '../../assets/gameplay/arrotino-routes.json' with { type: 'json' };
import { createArrotini } from '../../src/arrotini.js';

const camera = { position: { x: 1e6, z: 1e6 } };
const traffic = { camera, spawnAt() { assert.fail('distant arrotini must not take shape'); } };
const graph = { NX: [], NZ: [], NOUT: [], nearestNode: () => -1 };
const random = Math.random;
Math.random = () => 0;
try {
  const arrotini = createArrotini(traffic, graph);
  arrotini.bindClock({ hour: 12 });
  arrotini.update(100000);

  assert.equal(arrotini.list.length, routes.length);
  for (let i = 0; i < routes.length; i++) {
    const points = routes[i].pts, segments = points.length / 2 - 1;
    let length = 0;
    for (let k = 0; k < segments; k++) {
      length += Math.hypot(points[2 * k + 2] - points[2 * k], points[2 * k + 3] - points[2 * k + 1]);
    }
    const expected = (4.6 * 100000) % length;
    assert.ok(arrotini.list[i].s >= 0 && arrotini.list[i].s < length, `${routes[i].name} distance must stay within its loop`);
    assert.ok(Math.abs(arrotini.list[i].s - expected) < 1e-6, `${routes[i].name} distance must retain the full elapsed progress`);
  }
} finally {
  Math.random = random;
}

console.log('arrotini-routes: long-step route progress wraps correctly on all routes');
