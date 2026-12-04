import assert from 'node:assert/strict';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { createGraph } from '../../src/traffic-graph.js';

const threeUrl = pathToFileURL(path.resolve('tools/build/node_modules/three')).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: `${threeUrl}/build/three.module.js`, shortCircuit: true };
    return next(specifier, context);
  },
});
globalThis.window = { PALERMO_DATA: { bounds: [-10_000, -10_000, 10_000, 10_000] } };
globalThis.document = { getElementById: () => null };
const { fastIndex, hwOf } = await import('../../src/expressway.js');

const motorway = { k: 'motorway', w: 10, p: [0, 0, 100, 0] }, residential = { k: 'residential', w: 6, p: [0, 40, 100, 40] };
const spatialIndex = fastIndex([motorway, residential]);
assert.equal(spatialIndex.fast(50, 8), 4, 'fast-road gap uses point-to-segment distance minus half width');
assert.equal(spatialIndex.other(50, 40), -hwOf(residential), 'other-road gap uses the shared point-to-segment distance');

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
    to: [graph.NX[e.b], graph.NZ[e.b]], ow: e.ow, fast: e.fast, ped: e.ped, cycleway: e.cycleway,
    allowed: [0, 1, 2, 3, 4, 5].map(k => graph.baseAllowed(e, k)),
  })).sort((a, b) => a.name.localeCompare(b.name) || a.from[0] - b.from[0]);
}

const edges = load();
assert.equal(edges.length, 7, 'The cycleway must retain both directions');
const first = snapshot(edges);
assert.deepEqual(first.map(e => e.roadClass), ['cycleway', 'cycleway', 'motorway_link', 'residential', 'residential', 'pedestrian', 'pedestrian']);
const expectedAccess = {
  cycleway: [false, false, false, false, true, true],
  motorway_link: [true, true, false, true, false, false],
  residential: [true, true, false, true, true, true],
  pedestrian: [false, true, false, true, false, false],
};
for (const edge of first) assert.deepEqual(edge.allowed, expectedAccess[edge.roadClass], edge.roadClass);
assert.equal(graph.path(121, 0, 159, 0, 100, 4).complete, true, 'bicycles should route along cycleways');
assert.equal(graph.path(121, 0, 159, 0, 100, 0).pts.length, 2, 'car routing must not traverse cycleways');
const retired = [...edges];
assert.equal(graph.dropTile('test'), 7);
assert.ok(retired.every(e => e.dead));
assert.ok(retired.every(e => graph.EDGES[e.id] === null));
const second = snapshot(load());
assert.deepEqual(second.map(({ id, ...edge }) => edge), first.map(({ id, ...edge }) => edge));
assert.deepEqual(new Set(second.map(e => e.id)), new Set(first.map(e => e.id)), 'Freed edge slots should be reused');

const cycleGraph = createGraph(), loop = [];
for (let i = 0; i < 44; i++) {
  const angle = i / 44 * Math.PI * 2;
  loop.push(250 + Math.cos(angle) * 70, 250 + Math.sin(angle) * 70);
}
loop.push(loop[0], loop[1]);
const cycleTile = cycleGraph.addTile('cycle', [{ k: 'cycleway', n: 'Cycle loop', w: 3, p: loop }], 0, 0);
cycleGraph.stepTile(cycleTile, Infinity);
cycleGraph.recomputeAlive();
assert.equal(cycleGraph.alive.length, 4, 'legacy traffic classes retain their public array shape');
assert.ok(cycleTile.edges.every(edge => cycleGraph.isAlive(4, edge.id) && cycleGraph.isAlive(5, edge.id)), 'cycle traffic classes should retain viable cycleway edges');
assert.ok(cycleTile.edges.every(edge => !cycleGraph.isAlive(0, edge.id)), 'cars must never consider cycleways alive');
console.log('Traffic road-class metadata, cycle-specific liveness and tile reload access checks passed.');
