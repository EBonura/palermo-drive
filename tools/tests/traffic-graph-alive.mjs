import assert from 'node:assert/strict';
import { createGraph } from '../../src/traffic-graph.js';

const graph = createGraph();
function ring(name, k, x) {
  const p = [];
  for (let i = 0; i < 44; i++) {
    const theta = i / 44 * Math.PI * 2;
    p.push(x + Math.cos(theta) * 70, 4250 + Math.sin(theta) * 70);
  }
  p.push(p[0], p[1]);
  return { k, w: 12, n: name, p };
}
function add(key, roads) {
  const [i, j] = key.split('_').map(Number);
  assert.equal(graph.stepTile(graph.addTile(key, roads, i * 500, j * 500), Infinity), true);
}
function classes(edge) { return graph.alive.map(table => table[edge.id]); }
function expectRing(name, count, expected) {
  const edges = graph.EDGES.filter(edge => edge?.name === name);
  assert.equal(edges.length, count);
  for (const edge of edges) {
    assert.deepEqual(classes(edge), expected);
    assert.equal(edge.alive, expected.some(Boolean));
  }
}

const primary = ring('Primary loop', 'primary', 4250);
const walkway = ring('Pedestrian loop', 'pedestrian', 4750);
const motorway = ring('One-way fast loop', 'motorway', 5250);
const spur = { k: 'primary', w: 12, n: 'Dead-end spur', p: [primary.p[0], primary.p[1], 4560, 4260] };
add('8_8', [primary]);
add('9_8', [walkway]);
add('10_8', [motorway]);
add('8_9', [spur]);
function verify() {
  graph.recomputeAlive();
  expectRing('Primary loop', 88, [1, 1, 1, 1]);
  expectRing('Pedestrian loop', 88, [0, 1, 0, 1]);
  expectRing('One-way fast loop', 44, [1, 1, 1, 0]);
  const spurEdges = graph.EDGES.filter(edge => edge?.name === spur.n);
  assert.equal(spurEdges.length, 2);
  for (const edge of spurEdges) assert.deepEqual(classes(edge),
    graph.NX[edge.a] === spur.p[0] ? [0, 0, 0, 0] : [1, 1, 1, 1]);
}
verify();
graph.dropTile('8_9');
graph.dropTile('10_8');
graph.recomputeAlive();
expectRing('Primary loop', 88, [1, 1, 1, 1]);
assert.equal(graph.EDGES.filter(edge => edge?.name === spur.n || edge?.name === motorway.n).length, 0);
add('8_9', [spur]);
add('10_8', [motorway]);
verify();
console.log('Traffic class eligibility remains exact after reversal and streamed edge-ID reuse.');
