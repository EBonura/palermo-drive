import assert from 'node:assert/strict';
import { test } from 'node:test';
import { looks, lookIndex, wardrobeCode, wardrobeSeed, variedBuild, breadth, stature } from './crowd3d-looks.js';

test('civilian appearance varies without another atlas or per-frame randomisation', () => {
  assert.ok(looks.length <= 64);
  for (const id of ['ragazzo','signora','teen2']) {
    const outfits=new Set(), heights=new Set(), widths=new Set(), trousers=new Set();
    for (let identity=1;identity<=1000;identity++) {
      const row=lookIndex(id,identity);
      const seed=wardrobeSeed(row,identity);
      const code=wardrobeCode(row,identity,seed);
      assert.equal(code & 63,row);
      assert.ok(variedBuild(row,id));
      const dye=(code>>6)-1;
      assert.ok(dye>=0 && dye<256 && (dye&15)!==(dye>>4));
      outfits.add(code); trousers.add(dye>>4);
      heights.add(stature(seed)); widths.add(breadth(seed));
      assert.equal(row,lookIndex({id},identity));
      assert.equal(code,wardrobeCode(row,identity));
    }
    assert.ok(outfits.size>400);
    assert.equal(trousers.size,16);
    assert.equal(heights.size,16);
    assert.equal(widths.size,16);
  }
});

test('nightlife groups at the same pub have different silhouettes',()=>{
  for(const id of ['metal_f','metal_f2','metal_long','metal_bald','nightgirl3']) {
    assert.ok(new Set(Array.from({length:80},(_,i)=>lookIndex(id,i))).size>=3);
  }
});

test('authored cast, uniforms and fitted props retain their anchors', () => {
  for (const id of ['carabiniere','vigile','cameriere','wanderer','wanderer_tweed','mr_prince',
    'founder','shaka_jahmento','shaka_br1','shaka_lorre','shaka_marcolizzo','tifoso']) {
    const row=lookIndex(id,0);
    for (let i=1;i<=100;i++) {
      assert.equal(lookIndex(id,i),row);
      assert.equal(wardrobeCode(row,i),row);
      assert.equal(variedBuild(row,id),false);
    }
  }
  for(const id of ['wheelchair','mamma','dogwalker','dogwalker2','dogwalker3'])
    assert.equal(variedBuild(lookIndex(id,17),id),false);
});
