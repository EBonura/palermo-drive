import { looks } from '../player/character/looks.js';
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

test('reference looks are ordinary editable fields and keep every legacy byte limit',()=>{
  for(const spec of Object.values(looks)){
    assert.deepEqual({...clean(spec),...spec},clean(spec));
    for(const key of ['hat','hatCol','beard','hair','glasses','top','rightArm','bottom','botCol','shoeCol']){
      for(const value of opts[key]){
        const expected=clean({...spec,[key]:value.id});
        const b=packLook(expected);
        assert.ok(b.length===7||b.length===11);
        assert.deepEqual(unpackLook(b),expected);
      }
    }
  }
});

test('tall build and facial scar are independent of each other, build and ink', () => {
  for (const tall of [false, true]) for (const scar of [false, true]) {
    for (const faceInk of ['none', 'heart']) {
      const spec = clean({ tall, scar, faceInk, broad: true, earring: true, hair: 'none' });
      const packet = packLook(spec);
      assert.equal(packet.length, LOOK_BYTES + (tall || scar || faceInk !== 'none' ? INK_BYTES : 0));
      assert.deepEqual(unpackLook(packet), spec);
      assert.deepEqual(unpackLook(packet.slice(0, LOOK_BYTES)), clean({...spec, tall:false, scar:false, faceInk:'none'}));
    }
  }
});

test('all hair and beard pairs fit the original look and survive optional ink', () => {
  const seen=new Set();
  for(const hair of opts.hair)for(const beard of opts.beard){
    const spec=clean({...defaults,hair:hair.id,beard:beard.id});
    const bytes=packLook(spec);
    assert.equal(bytes.length,LOOK_BYTES);
    assert.deepEqual(unpackLook(bytes),spec);
    seen.add(bytes.join(','));
    const ink={...spec,scar:true,tall:true,leftArm:'Marina'};
    assert.deepEqual(unpackLook(packLook(ink)),ink);
  }
  assert.equal(seen.size,opts.hair.length*opts.beard.length);
});
