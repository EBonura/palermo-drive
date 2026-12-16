import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { compile } from './geometry.mjs';
import { ROOF_PAIRS } from '../../src/city/reconstructed-heights.js';

const reviews = JSON.parse(fs.readFileSync(new URL('./geometry-reviews.json', import.meta.url)));
const roma = reviews.find(r => r.target === 'w279882146');
const queue = reviews.map(r => ({tile:r.tile, id:r.target, higher:[r.wing]}));
const tile = () => JSON.parse(fs.readFileSync(new URL('../../world/tiles/0_0.json',import.meta.url)));

test('checked-in pairs come from the review list and the original tile', () => {
  assert.deepEqual(compile(reviews,queue), ROOF_PAIRS);
  assert.deepEqual(compile([],queue), {});
  assert.deepEqual(compile([roma],queue)['0_0'][0], [roma.target,roma.wing,14.9,35.4,8.6,8.6,24,8]);
});
test('no inferred joins, duplicate approvals or undocumented sources', () => {
  assert.throws(() => compile([roma],[]), /adjacency/);
  assert.throws(() => compile([roma,roma],queue), /Duplicate/);
  assert.throws(() => compile([{...roma,reference:''}],queue), /evidence/);
});
test('future geometry changes require a fresh review', () => {
  for (const id of [roma.target,roma.wing]) {
    const data = tile();
    const building = data.buildings.find(b => b.id === id);
    building.p[0] += .1;
    assert.throws(() => compile([roma],queue,()=>data), /Survey changed/);
    building.split = true;
    assert.throws(() => compile([roma],queue,()=>data), /Unsupported/);
    data.buildings = data.buildings.filter(b => b.id !== id);
    assert.throws(() => compile([roma],queue,()=>data), /Missing/);
  }
});
