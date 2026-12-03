import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

const { createVendorStopUpdater, createVenueFootprints } = await import('../../src/food-vendors.js');

{
  const added = [], removed = [];
  const footprints = createVenueFootprints({
    addSeg: (...args) => { added.push(args); args[5]?.add('cell'); },
    removeSegments: (segments, keys) => removed.push([segments, keys]),
  });
  assert.equal(footprints.add([-1, -2, 1, 2], (x, z) => [x + 10, z + 20]), true);
  assert.equal(added.length, 4);
  assert.deepEqual(added[0].slice(0, 5), [[9, 18, 11, 18], 9, 18, 11, 18]);
  assert.equal(added[0][5], added[1][5], 'one footprint shares its registered bucket keys');
  assert.equal(footprints.add([0, 0, 1, 1]), true);
  assert.equal(footprints.dispose(), true);
  assert.equal(footprints.dispose(), false, 'manager disposal is idempotent');
  assert.equal(removed.length, 1, 'one owner releases its complete footprint set once');
  assert.equal(footprints.add([0, 0, 1, 1]), false);
}

function fixture({ cooldown = 0, shout = 0, x = 0, z = 0, speed = 0 } = {}) {
  const calls = [];
  const vendor = { cd: cooldown, shoutT: shout, sx: 3, sz: 4, x: 10, z: 20, gy: 2,
    ring: { u: { uAlpha: { value: 0 } } }, marker: { color: '' } };
  const randomBetween = (a, b) => { calls.push(['range', a, b]); return 9; };
  const randomChoice = values => { calls.push(['choice', values]); return values[0]; };
  const updateStop = createVendorStopUpdater({
    car: { x, z }, velocity: () => { calls.push(['speed']); return speed; }, pin: '#f80', hear: 8,
    cry: ['hello'], eat: () => calls.push(['eat']), say: (...args) => calls.push(['say', ...args]),
    head: target => () => ({ x: target.x, y: target.gy + 0.4, z: target.z }), randomBetween, randomChoice,
  });
  const update = (dt, velocity) => updateStop(vendor, dt, velocity);
  return { calls, vendor, update };
}

{
  const state = fixture({ cooldown: 0.5, shout: 0.1 });
  assert.equal(state.update(0.25), 5);
  assert.equal(state.vendor.cd, 0.25);
  assert.equal(state.vendor.ring.u.uAlpha.value, 0.25);
  assert.equal(state.vendor.marker.color, '#8a6a44');
  assert.deepEqual(state.calls.slice(0, 2), [['range', 7, 13], ['choice', ['hello']]]);
  assert.equal(state.calls[2][0], 'say');
  assert.equal(state.calls[2][1], 'hello');
  assert.deepEqual(state.calls[2][2](), { x: 10, y: 2.4, z: 20 });
  assert.equal(state.calls[2][3], 0);
}

{
  const state = fixture({ shout: 2, x: 3, z: 4 });
  assert.equal(state.update(0.25), 0);
  assert.equal(state.vendor.cd, 0);
  assert.equal(state.vendor.ring.u.uAlpha.value, 1);
  assert.equal(state.vendor.marker.color, '#f80');
  assert.deepEqual(state.calls, [['speed'], ['eat']]);
}

{
  const state = fixture({ shout: 2, x: 3, z: 4 });
  state.update(0.25, 2.2);
  assert.deepEqual(state.calls, [], 'the exact speed limit does not trigger a treat');
}

{
  const state = fixture({ shout: 0.1, x: 3, z: -4 });
  state.update(0.25, 3);
  assert.deepEqual(state.calls, [], 'the exact hearing radius does not trigger a cry');
}

{
  const state = fixture({ shout: 2, x: 20, z: 20 });
  assert.equal(state.update(0.25), Math.hypot(-17, -16));
  assert.deepEqual(state.calls, [], 'out-of-range stops do not read speed or choose ambient lines');
}

console.log('Food vendor runtime checks passed');
