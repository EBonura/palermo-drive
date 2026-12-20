import test from 'node:test';
import assert from 'node:assert/strict';
import { releaseCell } from './collider-grid.js';

test('a repeated removal never takes the place of a new collider in the same cell', () => {
  const car = {}, other = {}, buckets = new Map([[1, [car]]]);
  assert.equal(releaseCell(buckets, 1, car), true);
  assert.equal(buckets.size, 0);
  assert.equal(releaseCell(buckets, 1, car), false);
  buckets.set(1, [other]);
  assert.equal(releaseCell(buckets, 1, car), false);
  assert.equal(buckets.get(1)[0], other);
});

test('removing adjacent blocks and moving cars preserves the order of surviving contacts', () => {
  const buckets = new Map();
  const props = Array.from({length: 3000}, (_, i) => ({i, cell: i % 109}));
  for (const p of props) {
    if (!buckets.has(p.cell)) buckets.set(p.cell, []);
    buckets.get(p.cell).push(p);
  }
  for (const step of [7, 5, 2, 1]) {
    for (let i = props.length - 1; i >= 0; i--) {
      const p = props[i];
      if (i % step) continue;
      assert.equal(releaseCell(buckets, p.cell, p), !p.gone);
      p.gone = true;
    }
    const remaining = props.filter(p => !p.gone);
    assert.equal(buckets.size, new Set(remaining.map(p => p.cell)).size);
    for (const [key, group] of buckets)
      assert.deepEqual(group, remaining.filter(p => p.cell === key));
  }
});
