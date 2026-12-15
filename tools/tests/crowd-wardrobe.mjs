// node tools/tests/crowd-wardrobe.mjs
import assert from 'node:assert/strict';
import { VARIANTS as cast, variantIndex, EXTRA_POSE } from '../../assets/peds/sprites.js';
import { makeWardrobe } from '../../src/streetlife/crowd-wardrobe.js';

const variants = new Uint8Array(1000), dye = variants.slice();
const X = new Float32Array(1000), Z = X.slice(), ready = new Uint8Array(cast.length).fill(1);
const outfit = makeWardrobe(cast, ready, variants, dye, X, Z, true);
const fallback = makeWardrobe(cast, ready, variants, dye, X, Z, false);
const add = (i, v, x = i, z = 0, pick = outfit) => {
  X[i] = x; Z[i] = z;
  variants[i] = pick(i, v, x, z);
  return variants[i] * 32 + dye[i];
};
const random = Math.random;
try {
  Math.random = () => assert.fail('outfit spacing must leave the game RNG untouched');
  for (let v = 0; v < cast.length; v++) {
    const p = cast[v];
    for (let i = 0; i < 20; i++) {
      add(i, v);
      const q = cast[variants[i]];
      for (const k of ['id', 'speed', 'phone', 'run', 'ride', 'sit', 'dance', 'w', 'wn']) assert.deepEqual(q[k], p[k], p.id + '/' + k);
      assert.equal(!!p.drink, !!q.drink);
      assert.equal(EXTRA_POSE(q), EXTRA_POSE(p));
      assert.ok(dye[i] < 32); // survives seat and immersion encoding
      if (!i) assert.equal(variants[i], v);
    }
    assert.equal(add(20, v, -50), v * 32);
    ready.fill(0); ready[v] = 1;
    for (let i = 0; i < 8; i++) {
      add(i, v, i, 0, fallback);
      assert.equal(variants[i], v);
      assert.equal(dye[i], 0);
    }
    ready.fill(1);
  }
  for (const id of ['beach_w', 'beach_m', 'kid', 'kid2', 'scuola', 'summer_w']) {
    const v = variantIndex(id);
    const choices = Array.from({length:4}, (_, i) => add(i, v));
    assert.equal(new Set(choices).size, 4, id);
    assert.equal(new Set(dye.slice(0,4)).size, 4, id);
    if (cast[v].n === 1) assert.equal(add(4,v), choices[0]); // furthest away
  }
  const v = variantIndex('teen');
  assert.notEqual(add(0,v), add(1,v));
  assert.equal(add(2,v,30), v * 32);
} finally {
  Math.random = random;
}

// Repeated weighted draws along a pair of busy pavements. Count outfits
// (including dye) that repeat within the same short sightline.
for (const ids of ['beach_w beach_w summer_w beach_m beach_m tourist swim_m', 'kid kid2 scuola ragazzo teen teen2 tuta']) {
  const pool = ids.split(' ').map(variantIndex);
  let seed = 42, before = 0, after = 0;
  const roll = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296;
  const lottery = [];
  for (let i = 0; i < 200; i++) {
    const v = pool[Math.floor(roll() * pool.length)];
    lottery.push(v + Math.floor(roll() * cast[v].n));
    add(i, lottery[i], i * 0.85, (i % 2) * 6);
    for (let j = 0; j < i; j++) {
      if (Math.hypot(X[i]-X[j],Z[i]-Z[j]) > 12) continue;
      if (lottery[i] === lottery[j]) before++;
      if (variants[i] === variants[j] && dye[i] === dye[j]) after++;
    }
  }
  console.log(ids, {before, after});
  assert.ok(after < before * 0.5);
}
