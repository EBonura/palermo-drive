import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encode } from '../build/codec.mjs';
import { decode } from '../build/runtime/decode.js';
import { bakeShopFronts, shopsOnWall } from '../../src/buildings/shop-matches.js';

test('baked shop assignments survive the binary format, winding and tile reordering', () => {
  const tile = { buildings: [{p:[-9,0, 2,0, 2,10, -9,10]}, {p:[6,0, 12,0, 12,5, 6,5]}],
    props:{items:[{x:-6,z:1,k:'shop',shop:'bakery'},{x:-2,z:0,k:'shop',shop:'clothes'}]} };
  const dynamic = shopsOnWall(tile,tile.buildings[0],2,0,-9,0);
  assert.equal(dynamic.length,2);
  bakeShopFronts(tile);
  const baked = decode(new Uint8Array(encode(tile)));
  baked.buildings.reverse();
  baked.props.items = []; // production must not need to find the points again
  assert.deepEqual(shopsOnWall(baked,baked.buildings[1],2,0,-9,0), dynamic);
  assert.equal(shopsOnWall(baked,baked.buildings[0],6,0,12,0),null);
});
