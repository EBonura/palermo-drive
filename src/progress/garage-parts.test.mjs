import {test} from 'node:test';
import assert from 'node:assert/strict';
import {garage, VEHICLES, categoriesFor, TREES, partOpts, treeNodes} from '../garage/garage.js';
import {partTarget,ownedParts,garageProgress,nextMissingPart} from './garage-parts.js';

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

test('nine vehicles and the Calessino catalogue leave exactly four bike upgrades', async () => {
  const {garage:g}=await import('../garage/garage.js?bike-test');
  assert.deepEqual(garageProgress(g),{have:1,of:71});
  g.credit(100000);
  for (const v of VEHICLES) assert.ok(g.buyVehicle(v.id));
  for (const p of categoriesFor('calessino').flatMap(c=>c.parts||[])) {
    if (TREES[p]) for (const n of treeNodes(p,'calessino')) assert.ok(g.buyNode(p,n.id,'calessino'));
    else for (const o of partOpts(p,'calessino')) assert.ok(g.buyPart(p,o.id));
  }
  assert.equal(ownedParts(g),58);
  assert.deepEqual(garageProgress(g),{have:67,of:71});
  for (const id of ['bauletto','borse','basso','alto']) {
    const next=nextMissingPart(g);
    assert.equal(next.vehicle.kind,'bike');
    assert.equal(next.option.id,id);
    assert.ok(g.buyNode(next.part,id,next.vehicle.id));
  }
  assert.equal(nextMissingPart(g),null);
  assert.deepEqual(garageProgress(g),{have:71,of:71});
});

test('a legacy purchase counts its migrated upgrades once, never the finish or bus lines', async () => {
  globalThis.localStorage={getItem:key=>key==='palermoDrive.garage.v1'
    ? JSON.stringify({ver:2,owned:{'p:screen:alto':1,'v:motorino':1,'p:line:803':1}}) : null};
  try {
    const {garage:g}=await import('../garage/garage.js?old-save');
    assert.ok(g.ownsNode('screen','basso') && g.ownsNode('screen','alto'));
    assert.equal(ownedParts(g),2);
    assert.deepEqual(garageProgress(g),{have:4,of:71});
  } finally {delete globalThis.localStorage;}
});
