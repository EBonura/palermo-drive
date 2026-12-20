import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dancePose, groove } from './dance-groove.js';

function pose(t, i) {
  const vector = () => ({set(...v){this.v=v;}});
  const bones = Array.from({length:13}, () => ({position:vector(),rotation:vector()}));
  dancePose(bones,t,i);
  return [bones[0].position.v, ...bones.map(b=>b.rotation.v)].flat();
}

test('five distinct styles, finite footwork and a continuous loop for all looks', () => {
  const styles = new Set();
  for (let i=0; i<44; i++) {
    const start=pose(0,i), end=pose(1,i);
    styles.add(start.join());
    assert.ok(start.every((v,k)=>Math.abs(v-end[k])<1e-6));
    for (let j=0; j<6; j++) assert.ok(pose(j/6,i).every(Number.isFinite));
    assert.ok(start[0] * pose(.5,i)[0] < 0);
  }
  assert.equal(styles.size,5);
});

test('late arrivals agree on phase, jumps and rests for all 320 places', () => {
  for (let i=0;i<320;i++) {
    const a={mode:['front','group','idle'][i%3],ph:i/320,off:i%4}, b={...a};
    for(let j=0;j<128;j++) groove(a,j*.2,false,1);
    groove(a,28.5,false,1);
    groove(b,28.5,false,1);
    assert.deepEqual(a,b);
    if(a.mode==='front') assert.ok(a.lift>.18 && a.lift<=.31);
    if(a.mode==='idle') assert.equal(a.lift,0);
    groove(a,28.5,true,1);
    assert.ok(a.rest && !a.lift);
    groove(a,32.5,false,1);
    assert.equal(a.lift,0);
  }
});
