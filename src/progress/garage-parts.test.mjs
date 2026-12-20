import {test} from 'node:test';
import assert from 'node:assert/strict';
import {garage, VEHICLES, categoriesFor, TREES, partOpts, treeNodes} from '../garage/garage.js';
import {partTarget,ownedParts} from './garage-parts.js';

test('all paid modifications can be earned in the garage and restored from a save', async () => {
  const save=new Map();
  globalThis.localStorage={getItem:k=>save.get(k), setItem:(k,v)=>save.set(k,v)};
  try {
    assert.equal(ownedParts(garage),0,'free bus routes are not purchases');
    garage.credit(100000);
    let bought=0;
    for(const {id:v} of VEHICLES) {
      for(const category of categoriesFor(v)) for(const part of category.parts || []) {
        if(TREES[part]) {
          for(const n of treeNodes(part,v)) if(!garage.ownsNode(part,n.id)) {
            assert.ok(garage.buyNode(part,n.id,v));
            assert.equal(ownedParts(garage),++bought);
          }
        } else for(const o of partOpts(part,v)) if(!garage.ownsPart(part,o.id)) {
          assert.ok(garage.buyPart(part,o.id));
          assert.equal(ownedParts(garage),++bought);
        }
      }
    }
    assert.ok(bought>10);
    assert.equal(bought,partTarget);
    const {garage:restored}=await import('../garage/garage.js?reload');
    assert.equal(ownedParts(restored),partTarget);
    assert.equal(restored.cash,garage.cash);
  } finally {delete globalThis.localStorage;}
});
