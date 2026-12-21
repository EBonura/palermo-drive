import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGraph } from './traffic-graph.js';
import { sharedDensity } from './shared-admission.js';
import { streetFocus } from './lane-schedule.js';
import { pairedSteps } from './paired-steps.js';

function load(g, key) {
  const [i, j] = key.split('_').map(Number);
  const { roads } = JSON.parse(readFileSync(new URL('../../world/tiles/' + key + '.json', import.meta.url)));
  return g.addTile(key, roads, 500 * i, 500 * j);
}

test('Piazza Marina starts with the same budget on first admission and late join', () => {
  const cold = createGraph(), warm = createGraph();
  const budget = sharedDensity(cold, 36, 60);
  const tile = load(cold, '1_-1');
  cold.stepTile(tile, -1);
  assert.ok(tile.edges.length && !tile.done);
  assert.equal(budget(604, -192), 6);
  cold.stepTile(tile, Infinity);
  assert.ok(tile.edges.every(e => !e.alive));
  const first = budget(604, -192);
  assert.ok(first > 20 && first <= 60);
  for (const key of ['0_0', '0_-1', '1_0', '1_-1']) warm.stepTile(load(warm, key), Infinity);
  warm.recomputeAlive();
  assert.equal(first, sharedDensity(warm, 36, 60)(604, -192));
  assert.equal(sharedDensity(cold, 36, 12)(604, -192), 12);
  cold.dropTile('1_-1');
  assert.equal(budget(604, -192), 6);
});

test('the traffic budget ignores dead ends and reuses the same focus until a tile changes', () => {
  const g = createGraph();
  const roads = [
    {k:'residential', p:[110,220,160,220,210,220,270,220,310,220]},
    {k:'pedestrian', p:[90,200,360,200]},
  ];
  g.stepTile(g.addTile('0_0', roads, 0, 0), Infinity);
  let scans = 0;
  const scan = g.eachEdgeNear;
  g.eachEdgeNear = (...args) => { scans++; scan(...args); };
  const budget = sharedDensity(g, 36, 60);
  for (let i=0;i<120;i++) assert.equal(budget(208, 220), 6);
  assert.equal(scans, 1);
  budget(212, 220);
  assert.equal(scans, 2);
});

test('online solo camera orbits and first peer discovery share the same traffic ticks', () => {
  const epoch = 1797848646000;
  function run(fps, cameraOffset, joinAt) {
    const ticks = [], clock = {tick:-1}, focus = {};
    const player = {x:604,z:-192}, peer = {x:605,z:-192,shown:true};
    for (let i=0;i<=fps*2;i++) {
      const joined = i>=joinAt;
      streetFocus(focus, player, joined?[peer]:[], player.x+cameraOffset, player.z, true);
      assert.equal(focus.paired, joined);
      assert.equal(focus.x, 604);
      pairedSteps(clock, epoch+i*1000/fps, focus.shared, false);
      for(let tick=clock.first;tick<=clock.tick;tick++)ticks.push(tick);
    }
    return ticks;
  }
  const warm = run(60, -12, 0);
  assert.equal(warm.length, 61);
  assert.deepEqual(run(24, 15, 21), warm);
  assert.deepEqual(run(120, 5, Infinity), warm);
});
