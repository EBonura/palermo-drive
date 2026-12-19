import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clean, defaults, opts, tattoos, suits } from '../player/character/garage.js';
import { packLook, unpackLook, LOOK_BYTES, INK_BYTES } from './look-wire.js';

test('original seven-byte looks remain wire compatible', () => {
  const legacy=Uint8Array.of(29,86,12,237,229,216,6);
  assert.deepEqual(packLook(null),Uint8Array.of(0,9,1,0,34,66,0));
  const anna=unpackLook(legacy);
  assert.equal(anna.body,'female');
  assert.equal(anna.top,'polo');
  assert.equal(anna.topCol,'teal');
  assert.equal(anna.braces,false);
  assert.deepEqual(packLook(anna),legacy);
  assert.equal(unpackLook(legacy.slice(1)),null);
});

test('every top, colour and braces combination fits the base message', () => {
  const all=new Set();
  for (const top of opts.top) for (const colour of opts.cloth) for (const braces of [false,true]) {
    const spec={...defaults,top:top.id,topCol:colour.id,braces};
    const bytes=packLook(spec);
    assert.equal(bytes.length,LOOK_BYTES);
    assert.deepEqual(unpackLook(bytes),spec);
    assert.ok(!all.has(bytes.join()));
    all.add(bytes.join());
  }
});

test('independent tattoo slots and full outfits round-trip with optional ink', () => {
  for (const key of tattoos) for (const value of opts[key]) {
    const spec={...defaults,tattoo:true,[key]:value.id};
    const bytes=packLook(spec);
    assert.equal(bytes.length,LOOK_BYTES+(value.id==='none'?0:INK_BYTES));
    assert.deepEqual(unpackLook(bytes),spec);
    assert.deepEqual(unpackLook(bytes.slice(0,LOOK_BYTES)),{...defaults,tattoo:true});
  }
  for (const suit of Object.values(suits))
    assert.deepEqual(unpackLook(packLook(suit)),clean(suit));
});
