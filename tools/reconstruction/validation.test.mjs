import {surveyParking} from '../../src/props/survey-parking.js';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {camera,validatePair,compareDrives} from './validation.mjs';
import {surveyCanopy,fitSurveyTree} from '../../src/props/survey-canopy.js';

test('rejects stale camera angles and empty shots',()=>{
  const ref={x:1,z:2,yaw:.5}, a={eye:[1,5,2],calls:10,triangles:100,view:camera(ref)};
  validatePair(ref,a,a);
  assert.throws(()=>validatePair({...ref,yaw:.6},a,a));
  assert.throws(()=>validatePair(ref,a,{...a,triangles:0}));
});
test('rejects a changed resolution or start point even on a matching route',()=>{
  const d={name:'test',m:400,v:16,from:[1,2],to:[1,402],n:1500,s:25,iv:[16.7,16.8],over33:0,jsMean:10};
  const a={href:'?bench',dev:{canvas:[1792,828]},drives:[d]};
  assert.equal(compareDrives(a,a)[0][1][0],60);
  assert.throws(()=>compareDrives(a,{...a,dev:{canvas:[896,414]}}));
  assert.throws(()=>compareDrives(a,{...a,drives:[{...d,from:[1,5]}]}));
});
test('survey tree retry is bounded, never plants onto blocked ground and stops on success',()=>{
  const p=surveyCanopy(-163,757);
  let n=0;
  assert.equal(fitSurveyTree(-163,757,p,()=>true,()=>assert.fail()),false);
  assert.equal(fitSurveyTree(-163,757,p,()=>false,()=>++n===2),true);
  assert.equal(n,2);
  n=0;
  assert.equal(fitSurveyTree(-163,757,p,()=>false,()=>{n++;return false}),false);
  assert.equal(n,p.steps+1);
});

test('Regina Elena matches three unspeciated trees in the source tile',()=>{
  const verge = [[-2874.4,-9284.1],[-2881.2,-9293.1],[-2888.4,-9301]];
  const source = JSON.parse(readFileSync(new URL('../../world/tiles/-6_-19.json',import.meta.url)));
  const trees = verge.map(([x,z])=>{
    assert.ok(source.props.items.some(t=>t.k==='tree' && !t.ge && !t.sp && t.x===x && t.z===z));
    return surveyCanopy(x,z);
  });
  assert.deepEqual(trees.map(t=>t.kind),['palm_date_b','holm','holm']);
  assert.equal(surveyCanopy(-2874.4,-9284.2),null);
});

test('Guadagna survey uses the one-way road on both tiles and respects explicit parking tags',()=>{
  for (const z0 of [1000,1500]) {
    const {roads}=JSON.parse(readFileSync(new URL('../../world/tiles/0_'+z0/500+'.json',import.meta.url)));
    const slots=[...surveyParking(roads,0,z0)];
    assert.ok(slots.length>=4);
    for(let i=0;i<slots.length;i+=2){
      const a=slots[i], b=slots[i+1];
      assert.ok(a.z>z0+2 && a.z<z0+498 && a.hz<0);
      assert.ok(Math.abs(a.hx*a.nx+a.hz*a.nz)<1e-6);
      assert.equal(a.nx,-b.nx);
      assert.equal(a.nz,-b.nz);
    }
    for(const tag of [{pk:'nn'},{o:-1},{tn:true},{br:true}])
      assert.equal([...surveyParking(roads.map(r=>({...r,...tag})),0,z0)].length,0);
  }
});

import {wallShade} from '../../src/city/street-shade.js';
test('wall shade fades to open sky and leaves terrain scratch data intact',()=>{
  const dist = Float32Array.of(0,0,5,10,15,50,0);
  const dens = Float32Array.of(0,.25,.25,.25,.25,1,1);
  const original = [dist.slice(),dens.slice()];
  const shade = wallShade({dist,dens});
  assert.ok(shade instanceof Uint8Array);
  assert.deepEqual([...shade],[24,99,44,11,0,0,99]);
  assert.deepEqual([dist,dens],original);
});

import {apartmentFront, galleryBay} from '../../src/buildings/apartment-front.js';
test('gallery runs wrap a central stair without changing bay count',()=>{
  assert.equal(apartmentFront(6,190,12,.5,''),0);
  assert.equal(apartmentFront(20,400,15,.6,'Via della Libertà'),1);
  assert.equal(apartmentFront(14,170,12,.1,'Via Messina Marine'),3);
  for(let n=5;n<30;n++){
    const run=Array.from({length:n},(_,i)=>galleryBay(2,i,n));
    assert.deepEqual(run,[...run].reverse());
    assert.equal(run.filter(v=>!v).length,n%2?1:2);
    assert.equal(run[0],1);
  }
});
