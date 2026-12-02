import assert from 'node:assert/strict';
import { createGraph } from '../../src/traffic-graph.js';

const graph = createGraph();
const roads = [
  { k: 'residential', n: 'Local', w: 6, p: [0, 0, 40, 0] },
  { k: 'motorway_link', n: 'Link', w: 5, p: [40, 0, 80, 0] },
  { k: 'pedestrian', n: 'Walk', w: 5, p: [80, 0, 120, 0] },
  { k: 'cycleway', n: 'Cycle', w: 2, p: [120, 0, 160, 0] },
];

function load() {
  const tile = graph.addTile('test', roads, 0, 0);
  assert.equal(graph.stepTile(tile, Infinity), true);
  return tile.edges;
}
function snapshot(edges) {
  return edges.map(e => ({
    id: e.id, roadClass: e.roadClass, name: e.name, from: [graph.NX[e.a], graph.NZ[e.a]],
    to: [graph.NX[e.b], graph.NZ[e.b]], ow: e.ow, fast: e.fast, ped: e.ped,
    allowed: [0, 1, 2, 3].map(k => graph.baseAllowed(e, k)),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.from[0] - b.from[0]);
}

const edges = load();
assert.equal(edges.length, 5, 'The unsupported cycleway must not become routable');
const first = snapshot(edges);
assert.deepEqual(first.map(e => e.roadClass), ['motorway_link', 'residential', 'residential', 'pedestrian', 'pedestrian']);
assert.deepEqual(first[0].allowed, [true, true, false, true]);
assert.deepEqual(first[1].allowed, [true, true, false, true]);
assert.deepEqual(first[3].allowed, [false, true, false, true]);
const retired = [...edges];
assert.equal(graph.dropTile('test'), 5);
assert.ok(retired.every(e => e.dead));
assert.ok(retired.every(e => graph.EDGES[e.id] === null));
const second = snapshot(load());
assert.deepEqual(second.map(({ id, ...edge }) => edge), first.map(({ id, ...edge }) => edge));
assert.deepEqual(new Set(second.map(e => e.id)), new Set(first.map(e => e.id)), 'Freed edge slots should be reused');
console.log('Traffic road-class metadata survives tile unload and reload without changing existing access rules.');
