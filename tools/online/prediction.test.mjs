import {test} from 'node:test';
import assert from 'node:assert/strict';
import { stateFrame, readState } from '../../src/online/wire.js';
import { predict,trackMotion,cruiseRefresh,stillPose,preciseCruise } from '../../src/online/predict.js';
import {readFileSync} from 'node:fs';const drive=JSON.parse(readFileSync(new URL('netcompare-drive.json',import.meta.url))).samples;   // [ms, roll, th, v, x, z]
const TAU = Math.PI * 2, wrapPI = a => a - TAU * Math.floor((a + Math.PI) / TAU), clamp = (x, a, b) => x < a ? a : x > b ? b : x;

// the car at time t (ms): linear between the 20 ms samples, the heading unwrapped
function at(t) {
  const i = clamp(Math.floor(t / 20), 0, drive.length - 2), f = clamp((t - drive[i][0]) / (drive[i + 1][0] - drive[i][0]), 0, 1), a = drive[i], b = drive[i + 1];
  return { roll: a[1] + (b[1] - a[1]) * f, th: a[2] + wrapPI(b[2] - a[2]) * f, v: a[3] + (b[3] - a[3]) * f, x: a[4] + (b[4] - a[4]) * f, z: a[5] + (b[5] - a[5]) * f };
}
const R = {keepMoving:1000,keepParked:4000,pos:.3,th:.05,v:.75,roll:.075,scale:25};
function sender(hz,d,improved) {
  const out=[], kin={};let last=null;
  for(let t=0;t<=drive.at(-1)[0];t+=1000/hz){
    const c=at(t);
    if(improved) trackMotion(kin,t,c.x,c.z,c.th,c.v);
    else {
      // Original 80 ms filter with the unadjusted speedometer velocity.
      const dt=(t-kin.t)/1000,f=Math.min(1,dt/.08);
      if(kin.t){kin.w+=(wrapPI(c.th-kin.th)/dt-kin.w)*f;kin.a+=((c.v-kin.v)/dt-kin.a)*f;}
      else kin.w=kin.a=0;
      kin.t=t;kin.th=c.th;kin.v=c.v;
    }
    const v=kin.v;
    const band = d < 150 ? 100 : 200;
    let due = !last;
    if (last) {
      const age = t - last.t;
      if (age >= band - 5) {
        const moving = Math.abs(v) > 0.2 || Math.abs(last.v) > 0.2, f = Math.max(1, d / R.scale), pr = predict(last, Math.min(age, 1500) / 1000), roll = clamp(c.roll, -0.5, 0.5);
        due = improved && age>=1000 && !preciseCruise(Math.hypot(c.x-pr.x,c.z-pr.z),wrapPI(c.th-pr.th),v-pr.v) || age >= (moving ? (improved ? cruiseRefresh(last) : R.keepMoving) : R.keepParked) || Math.hypot(c.x - pr.x, c.z - pr.z) > R.pos * f || Math.abs(wrapPI(c.th - pr.th)) > R.th * f || Math.abs(v - pr.v) > R.v * f || Math.abs(roll - last.roll) > R.roll * f;
      }
    }
    if (!due) continue;
    const fr = stateFrame({ t, x: c.x, z: c.z, th: c.th, v, steer: 0, roll: clamp(c.roll, -0.5, 0.5), lean: 0, fl: 0, k: Math.abs(v) > 1 ? kin.w / v : 0, a: kin.a, h: 0 });
    last = { ...readState(fr, 1), t }; out.push({ t, s: { ...last } });
  }
  return out;
}
function errors(st,hz) {
  const pos = []; let j = 0;
  for (let t = 1000; t < drive[drive.length - 1][0]; t += 1000 / hz) {
    while (j + 1 < st.length && st[j + 1].t <= t) j++;
    const s = st[j].s, c = at(t), p = predict(s, Math.min(t - s.t, 1500) / 1000);
    pos.push(Math.hypot(c.x - p.x, c.z - p.z));
  }
  const pc = (a, q) => { const s = Float64Array.from(a).sort(); return +s[Math.min(s.length - 1, Math.floor(s.length * q))].toFixed(3); };
 return [st.length,pc(pos,.5),pc(pos,.95),pc(pos,1)]
}

test('replay recorded movement over the unchanged wire, isolating position, speed, heading and roll triggers',()=>{
  for(const hz of [15,24,30,45,60]){
    for(const d of [20,50,100,150,250]){
      const old=errors(sender(hz,d,false),hz),now=errors(sender(hz,d,true),hz);
      console.log({hz,d,old,now});
      if(d===20){
        assert.ok(now[0]<old[0]);
        assert.ok(now[2]<=old[2]);
        assert.ok(now[3]<=old[3]);
      }
    }
  }
});
test('stationary at the end of a brake, stale acceleration, reverse, teleports and frame stalls',()=>{
  const a={x:1,z:2,th:0,v:0,k:.04,a:-9};
  assert.deepEqual(predict(a,1),{x:1,z:2,th:0,v:0});
  const s={};
  for(let i=0;i<60;i++)trackMotion(s,i*20,0,i*.24,0,9);
  assert.ok(Math.abs(s.v-12)<.001);
  trackMotion(s,1200,0,300,0,9);
  assert.equal(s.v,9);
  trackMotion(s,1220,0,301,0,0);
  assert.equal(s.a,0);
  trackMotion(s,1900,0,300,0,-5);
  assert.equal(s.v,-5);
  assert.equal(s.a,0);
});

test('only a steady, straight, grounded cruise borrows the spare prediction window',()=>{
  const s={v:16,x:1,z:0,th:0,k:0,a:0,steer:0};
  assert.equal(cruiseRefresh(s),1250);
  assert.equal(predict(s,1.25).z,20);
  for(const change of [{fl:1},{fl:2},{fl:4},{k:.005},{a:-1},{steer:.1},{h:2},{v:21}])
    assert.equal(cruiseRefresh({...s,...change}),1000);
});

test('wire rounding permits sleep, but controls, motion, shoves, steps and lift wake immediately',()=>{
  const car={x:10.023,z:-3.024,th:-.01,v:0,fl:2,steer:-.05,lean:.01,roll:.01};
  const s=readState(stateFrame(car),1);
  function quiet(change) {
    const c={...car,...change};
    return stillPose(s,c,c.v,c.steer,c.lean,c.fl,c.h);
  }
  assert.ok(quiet({}));
  for(const change of [{v:.01},{fl:0},{steer:.05},{roll:.15},{lean:.4},{h:.7},{x:10.1},{z:-2.9},{th:-.3}])
    assert.equal(quiet(change),false);
  assert.ok(!stillPose({...s,v:.02},car,0,car.steer,car.lean,2,0));
});

test('a steady minute saves 12 states and a small deviation ends the extension',()=>{
  let count=0, last;
  for(let t=0; t<60000; t+=10) {
    const z=t*.016;
    if(last) {
      const age=t-last.t;
      const pr=predict(last,age/1000);
      assert.ok(Math.abs(pr.z-z)<.001);
      if(age<cruiseRefresh(last) && (age<1000 || preciseCruise(Math.abs(pr.z-z),0,0)))continue;
    }
    last={...readState(stateFrame({t,x:0,z,th:0,v:16}),1),t};
    count++;
  }
  assert.equal(count,48);
  for(const delta of [[.11,0,0],[0,.007,0],[0,0,-.11]])
    assert.ok(!preciseCruise(...delta));
});
