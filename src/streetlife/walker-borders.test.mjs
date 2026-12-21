import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createWalkerBorders } from './walker-borders.js';

test('Piazza Marina masks agree across opposite tile arrival orders, even two blocks past the seam', () => {
  const tile = JSON.parse(readFileSync(new URL('../../world/tiles/0_-1.json',import.meta.url)));
  const { p } = tile.buildings.find(b => b.id === 'r20450443.0');
  const xs = p.filter((_,i) => !(i%2)), zs = p.filter((_,i) => i%2);
  const palace = { a: Math.min(...xs), b: Math.min(...zs), c: Math.max(...xs), d: Math.max(...zs) };
  const owner = { i:0, j:-1, x0:0, x1:500, z0:-500, z1:0, bld:[palace] };
  const early = createWalkerBorders(() => undefined, 62.5);
  early.add(owner);
  const next = { blocks:Array(64).fill(true), parkingVersion:new Uint32Array(64) };
  const late = createWalkerBorders((i,j) => i===1 && j===-1 ? next : undefined, 62.5);
  late.add(owner);
  for (const x of [8,9]) {
    assert.deepEqual(late.at(x,-4), [palace]);
    assert.deepEqual(late.at(x,-4), early.at(x,-4));
    const k = 32 + (x & 7);
    assert.equal(next.blocks[k], null);
    assert.equal(next.parkingVersion[k], 1);
    next.blocks[k] = true;
  }
  assert.deepEqual(late.at(7,-4), []);
  assert.equal(next.blocks[34], true);
  late.remove(owner);
  assert.deepEqual(late.at(9,-4), []);
  assert.equal(next.blocks[33], null);
  assert.equal(next.parkingVersion[33], 2);
});

test('removing one footprint preserves other tile contributions to a shared corner', () => {
  const first = { i:0,j:0,x0:0,z0:0,x1:500,z1:500,bld:[{ a:490,b:490,c:510,d:510 }] };
  const second = { ...first, i:1,x0:500,x1:1000,bld:[{ a:510,b:490,c:525,d:512 }] };
  const borders = createWalkerBorders(() => undefined, 62.5);
  borders.add(first);
  borders.add(second);
  assert.equal(borders.at(8,8).length, 2);
  borders.remove(first);
  assert.deepEqual(borders.at(8,8), second.bld);
});
