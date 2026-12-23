// node tools/tests/tile-prep.mjs [build-directory]
// Compare every tile against sorted outlines and single hex digit parsing.
// Optional build directory tests the binary data served on mobile.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeTint, dropTwins, mergeMarinaBlock } from '../../src/city/tile-prep.js';
import { decode } from '../build/runtime/decode.js';

function checkTint(str) {
  const expected = str ? new Uint8Array(1458) : null, own = v => Math.max(0, Math.min(24, v - 1));
  if (str) for (let j = 0; j < 27; j++) for (let i = 0; i < 27; i++) for (let q = 0; q < 2; q++)
    expected[(j * 27 + i) * 2 + q] = parseInt(str[(str.length === 1458 ? j * 27 + i : own(j) * 25 + own(i)) * 2 + q], 16);
  assert.deepEqual(decodeTint(str), expected);
}
for (const str of [null, '', 'ffeD9b00', '0g9fXxà', 'F'.repeat(1400)]) checkTint(str);
function outline(p) {
  const c = [];
  for (let i = 0; i < p.length; i += 2) c.push(Math.round(p[i]*10)*1e6 + Math.round(p[i+1]*10));
  return c.sort((a,b)=>a-b).join(',');
}
function winners(items, key, score) {
  const best = new Map();
  for (const item of items) {
    const k = key(item);
    if (!best.has(k) || score(item) > score(best.get(k))) best.set(k,item);
  }
  const keep = new Set(best.values());
  return items.filter(item=>keep.has(item));
}
// Piazza Marina: the same 64 edges with different heights and disjoint
// courtyards must become a single solid before planning the low and full LOD.
function checkMarina(rows) {
  const shell = rows.find(b => b.id === 'r20450443.0');
  const second = rows.find(b => b.id === 'r20450444.0');
  assert.deepEqual(shell.p, second.p);
  const shifted = { ...second, p: second.p.slice() };
  shifted.p[0] += 0.5;
  const future = [shell, shifted];
  mergeMarinaBlock(future);
  assert.equal(future.length, 2, 'a new outline must survive a map update');
  const holes = [...shell.holes, ...second.holes];
  const count = rows.length;
  mergeMarinaBlock(rows);
  mergeMarinaBlock(rows);
  assert.equal(rows.length, count - 1);
  assert.deepEqual(rows.filter(b => outline(b.p) === outline(shell.p)), [shell]);
  assert.equal(shell.holes.length, 6);
  assert.deepEqual(shell.holes, holes);
  assert.equal(new Set(shell.holes.map(outline)).size, 6);
}
function check(rows) {
  if (!rows || rows.length < 2) return;
  const expected = winners(rows, b => outline(b.p)+':'+Math.round(b.h||0), b => Object.keys(b).length);
  const parts = new Map();
  for (const b of expected) if (b.split && b.parts?.length > 1) {
    parts.set(b,winners(b.parts,q=>outline(q[0]),q=>q[1]));
  }
  const tile = {buildings:rows};
  dropTwins(tile);
  assert.equal(tile.buildings.length,expected.length);
  for (let i=0; i<expected.length; i++) assert.equal(tile.buildings[i],expected[i]);
  for (const [b, kept] of parts) {
    assert.equal(b.parts.length,kept.length);
    for (let i=0; i<kept.length; i++) assert.equal(b.parts[i],kept[i]);
  }
}
const p = [0,0, 0,1, 1,1, 1,0], q = [1,1, 0,1, 0,0, 1,0];
check([{p,h:5}, {p:q,h:5,lv:2}, {p,h:-1}, {p,h:65535}, {p,h:65536}, {p,h:0}]);
check([{p,h:1}, {p,h:2,split:true,parts:[[p,1],[q,3],[p,3],[[0,0, 2,1, 1,0],2]]}]);
const build = process.argv[2], dir = join(build||'.','world/tiles');
let tiles=0, buildings=0, parts=0, grids=0;
for (const name of readdirSync(dir)) {
  if (!name.endsWith(build?'.bin':'.json')) continue;
  const data=readFileSync(join(dir,name));
  const d=build ? decode(data) : JSON.parse(data);
  tiles++;
  buildings+=d.buildings?.length||0;
  for (const b of d.buildings||[]) parts+=b.parts?.length||0;
  if (name === (build ? '0_-1.bin' : '0_-1.json')) checkMarina(d.buildings);
  check(d.buildings);
  if (d.gt) for (const k of ['t','a']) { checkTint(d.gt[k]); if(d.gt[k]) grids++; }
}
assert.ok(tiles && buildings && parts && grids);
console.log({tiles,buildings,parts,grids});
