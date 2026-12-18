import assert from 'node:assert/strict';
import {test} from 'node:test';
import {sharedClock} from '../../src/online/street-clock.js';
const epoch=Date.UTC(2026,11,18);
test('independent clocks, 60 vs 12 fps, unequal latency, 2h simulated drive',()=>{
  const a=sharedClock(),b=sharedClock();
  const aa=t=>8000+t*1.00005, bb=t=>2000+t*.99995;
  const readings=[];
  for(let frame=0;frame<=2*3600*60;frame++){
    const t=frame*1000/60;
    if(frame%1800===0){
      // uplink/downlink are 20/24 and 42/34 ms respectively.
      a.sample(epoch+Math.round(t)-24,44,aa(t));
      b.sample(epoch+Math.round(t)-34,76,bb(t));
    }
    const at=a.read(aa(t));
    if(frame%5===0)readings.push(Math.abs(at-b.read(bb(t))));
  }
  const max=readings.reduce((a,b)=>Math.max(a,b));
  console.log('Max simulated phase error, ms',max,'metres at 25 m/s',max*.025);
  assert.ok(max<10);
});
test('reject stalls, ignore a bad RTT and slew without jumps',()=>{
  const c=sharedClock();
  assert.ok(c.sample(epoch,30,100));
  assert.equal(c.read(100),epoch+15);
  for(const ms of [-1,NaN,Infinity,280,2000])assert.equal(c.sample(epoch,ms,300),false);
  assert.equal(c.sample(epoch+200,190,400),false);
  assert.equal(c.read(400),epoch+315);
  c.sample(epoch+400,40,500);
  assert.equal(c.read(500),epoch+415);
  assert.ok(c.read(600)-epoch<=516);
  assert.equal(c.read(1100),epoch+1020);
});
test('resume after monotonic timer paused in system sleep',()=>{
  const c=sharedClock();
  c.sample(epoch,20,500);
  c.sample(epoch+3600000,20,600);
  assert.equal(c.read(600),epoch+3600010);
});
test('no accepted echoes during startup, then a phone wall-clock jump',async()=>{
  const {startStreetClock,streetNow,sampleStreetTime,clockState}=await import('../../src/online/street-clock.js');
  const now=performance.now(), wall=Date.now;
  startStreetClock(now);
  try {
    const original=streetNow();
    Date.now=()=>wall()+300000;
    assert.equal(sampleStreetTime(Math.round(original)-60,440,now),false);
    assert.ok(clockState().provisional);
    assert.ok(Math.abs(streetNow()-original)<50);
    assert.ok(sampleStreetTime(Math.round(original)-25,50,now));
    assert.equal(clockState().provisional,false);
  } finally {Date.now=wall;}
});
test('progressive receive stalls cannot raise the latency floor, a changed network can recover',()=>{
  const c=sharedClock();
  c.sample(epoch-10,20,0);
  for(const dt of [27,35,50,80,130,200]){
    // Request took 10 ms. Extra time was spent in the receiver's event loop.
    c.sample(epoch+dt*100+10-dt,dt,dt*100);
    assert.equal(c.delay,10);
    assert.ok(Math.abs(c.read(dt*100)-epoch-dt*100)<5);
  }
  assert.ok(c.sample(epoch+80000-55,110,80000));
  assert.equal(c.delay,55);
});
