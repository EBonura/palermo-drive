// node src/traffic/traffic-graph.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from './traffic-graph.js';

const graph = createGraph();
const { EDGES, NOUT, NIN } = graph;

// Independent reference: repeatedly prune dead ends, then flood each component.
function check() {
  const present = EDGES.filter(Boolean);
  graph.recomputeAlive();
  for (let k = 0; k < 4; k++) {
    const left = new Set(present.filter(e => graph.baseAllowed(e, k)));
    let previous;
    do {
      previous = left.size;
      for (const e of left) if (!NOUT[e.b].some(o => left.has(o) && o.id !== e.rev)) left.delete(e);
    } while (previous !== left.size);
    const expected = new Uint8Array(EDGES.length);
    for (const e of left) {
      const group = [e];
      left.delete(e);
      for (const edge of group) for (const n of [edge.a, edge.b]) {
        for (const neighbour of [...NIN[n], ...NOUT[n]]) if (left.delete(neighbour)) group.push(neighbour);
      }
      if (group.length >= 40) for (const edge of group) expected[edge.id] = 1;
    }
    assert.deepEqual(graph.alive[k], expected);
  }
  for (const e of present) assert.equal(e.alive, graph.alive.some(bits => !!bits[e.id]));
}
function load(key) {
  const [i, j] = key.split('_').map(Number);
  const { roads } = JSON.parse(readFileSync(new URL('../../world/tiles/' + key + '.json', import.meta.url)));
  graph.stepTile(graph.addTile(key, roads, i * 500, j * 500), Infinity);
}
check();
load('0_0');
check();
for (const key of ['0_1', '1_0', '1_1']) load(key);
check();
graph.dropTile('0_0');
check();
load('-1_0');
check();
console.log('Road eligibility agrees across four classes, streamed tiles and recycled edge ids.');
