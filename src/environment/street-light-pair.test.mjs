import test from 'node:test';
import assert from 'node:assert/strict';
import { streetLightPair } from './street-light-pair.js';

function rig() {
  const lights = [0, 1].map(() => ({
    position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, {x, y, z}); } },
    intensity: 0
  }));
  const pair = streetLightPair(lights);
  const select = (x, bulbs) => pair.select({ pos: Float32Array.from(bulbs.flatMap(b => [b, 8, 0])), n: bulbs.length }, {x, z: 0});
  const step = (dt = 1 / 60, on = 1) => {
    const before = lights.map(l => [l.position.x, l.intensity]);
    pair.update(dt, on);
    lights.forEach(({position, intensity}, i) => {
      assert.ok(intensity >= 0 && intensity <= 55);
      if (before[i][1] && intensity) assert.equal(position.x, before[i][0], 'a lit bulb moved');
    });
  };
  const state = () => lights.map(l => [l.position.x, l.intensity]);
  return { lights, pair, state, select, step };
}

test('crossing the midpoint, tile reordering and a near tie leave both lit bulbs in place', () => {
  const { state, select, step } = rig();
  select(1, [-10, 10, 30]); step(0.25);
  const start = state();
  assert.deepEqual(start, [[10, 55], [-10, 55]]);
  for (const x of [-1, 1, 10.1, 9.9, -1]) {
    select(x, [30, -10, 10]); step();
    assert.deepEqual(state(), start);
  }
});

test('switches one bulb at a time at a double pole, always from zero brightness', () => {
  for (const fps of [10, 24, 30, 60, 120]) {
    const { state, select, step } = rig();
    select(1, [-1, 1]); step(0.25);
    for (let i = 0; i < fps; i++) {
      if (i % Math.round(fps / 4) === 0) select(30, [29, 31, -1, 1]);
      step(1 / fps);
      assert.ok(state().some(p => p[1] > 0), 'both bulbs dipped together');
    }
    assert.deepEqual(state(), [[29, 55], [31, 55]]);
  }
});

test('fades obsolete bulbs when only one or no lamps remain, then handles a day teleport', () => {
  const { state, pair, select, step } = rig();
  select(10, [-20, 10]); step(0.25);
  select(10, [-20]); step(0.25);
  assert.equal(state()[0][1], 0);
  assert.ok(state()[1][1] > 0 && state()[1][1] < 55);
  pair.select({none:true}, {x:0,z:0}); step(0.25);
  assert.ok(state().every(p => p[1] === 0));
  select(100, [100, 103]); step(.25, 0);
  assert.ok(state().every(p => p[1] === 0));
  step(.016, 1);
  assert.deepEqual(state(), [[100, 55], [103, 55]]);
});
