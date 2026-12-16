import assert from 'node:assert/strict';
import { shopsOnWall } from '../src/buildings/shop-matches.js';

const wall = { p: [-21, -5, -11, -5, -11, 6, -21, 6] };
const shop = { k: 'shop', shop: 'bakery', x: -18, z: -4 };
const tile = (items, buildings = [wall]) => ({ buildings, props: { items } });
const front = data => shopsOnWall(data, wall, -21, -5, -11, -5);
const data = tile([shop, { ...shop, shop: 'clothes', x: -14 }]);
assert.deepEqual(front(data), [{ t: .3, lay: 'g_pane' }, { t: .7, lay: 'pwg_1' }]);
const reverse = shopsOnWall(data, wall, -11, -5, -21, -5);
assert.equal(reverse[0].lay, 'pwg_1');
assert.ok(Math.abs(reverse[0].t - .3) < 1e-6);
assert.equal(shopsOnWall(data, wall, -21, -5, -16, -5), null);
assert.equal(front(tile([{ ...shop, z: -9 }])), null);
assert.equal(front(tile([{ ...shop, shop: 'unknown' }])), null);
assert.equal(front(tile([shop], [wall, { p: [-21, -3, -11, -3, -11, 7, -21, 7] }])), null);
assert.equal(front(tile([{ ...shop, x: -20 }])), null);
assert.equal(front({ buildings: [wall] }), null);
