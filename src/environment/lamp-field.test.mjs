import test from 'node:test';
import assert from 'node:assert/strict';
import { lampReach, paintLamp } from './lamp-field.js';

test('one fixed spill reaches every overlapping streamed cell, including across negative coordinates',()=>{
  for(const r of [7.35,7.45,8.5,10,10.8]){
    const extent=lampReach(r), x=-21.7, z=-210.4;
    const g={
      createRadialGradient(...args){
        assert.deepEqual(args,[x,z,0,x,z,extent]);
        return {addColorStop(){}};
      },
      fillRect(...args){assert.deepEqual(args,[x-extent,z-extent,2*extent,2*extent]);}
    };
    assert.equal(paintLamp(g,x,z,r),extent);
    assert.ok(extent<=26);
  }
});
test('the old pool stays red, the road channel is untouched and diffuse spill tapers to black',()=>{
  const samples=[];
  const gradient={addColorStop(d,color){samples.push([d,...color.match(/\d+/g).map(Number)]);}};
  const r=paintLamp({createRadialGradient:()=>gradient,fillRect(){assert.equal(this.fillStyle,gradient);}},0,0,10);
  assert.deepEqual(samples.slice(0,3).map(([d,red])=>[d*r,red]),[[0,128],[5.5,51],[11,0]]);
  assert.ok(samples.every(([,red,green])=>green===0));
  assert.ok(samples.every((row,i)=>!i || row[3]<samples[i-1][3]));
  assert.deepEqual(samples.at(-1),[1,0,0,0]);
});
