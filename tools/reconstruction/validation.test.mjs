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
