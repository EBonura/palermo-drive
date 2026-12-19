import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, extras, labels, opts, randomDriverLook } from './garage.js';
import { packLook, unpackLook } from '../../sciarra/look-wire.js';

test('A cummegghé reaches every editable option and survives multiplayer serialization', () => {
  let seed = 23;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const seen = Object.fromEntries(Object.keys(labels).map(key => [key, new Set()]));
  for (let i = 0; i < 2500; i++) {
    const spec = randomDriverLook(rnd);
    assert.deepEqual(clean(spec), spec);
    assert.deepEqual(unpackLook(packLook(spec)), spec);
    for (const key in seen) seen[key].add(spec[key]);
  }
  for (const key in seen) {
    const choices = key in extras ? [true, false] : opts[key].map(o => o.id);
    assert.deepEqual(seen[key], new Set(choices), key);
  }
});
