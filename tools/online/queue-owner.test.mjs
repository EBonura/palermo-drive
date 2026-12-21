import {test} from 'node:test';
import assert from 'node:assert/strict';
import {queueOwner} from '../../src/online/queue-owner.js';
import {streetEvents} from '../../src/online/street-events.js';

const group=xs=>xs.map((x,i)=>({x,z:0,shown:true,handle:i+1,lastRx:0}));
const peers=(all,p)=>new Map(all.filter(q=>p!==q).map(q=>[q.handle,q]));

test('the middle player covers a street with two ends beyond one another’s reach',()=>{
  const all=group([0,100,50]);
  for(const order of [all,all.slice().reverse()]){
    for(const p of all){
      const q=queueOwner(p,peers(order,p),()=>p.handle);
      assert.equal(q.select(100),3);
      assert.equal(q.probe,1);
    }
  }
});
test('a longer chain retains a reachable local sender and nobody receives through a third party',()=>{
  const all=group([0,50,100,150]);
  for(const p of all){
    const q=queueOwner(p,peers(all,p),()=>p.handle);
    assert.equal(q.select(0),p.handle<=2?1:3);
    assert.equal(q.probe,p.handle<=2?2:4);
    for(const far of all)if(Math.abs(far.x-p.x)>55)assert.equal(q.lease(far,0,()=>true,()=>0),undefined);
  }
});
test('invalidated leases stay invalid even when an owner returns',()=>{
  const all=group([0,10,20]),[a,b,me]=all, others=peers(all,me);
  let t=0;
  const q=queueOwner(me,others,()=>me.handle);
  const lease=()=>q.lease(a,t,()=>true,()=>t);
  const first=lease();
  assert.ok(first());
  a.away=true;
  assert.equal(q.select(5),b.handle);
  a.away=false;
  assert.equal(q.select(6),a.handle);
  assert.equal(first(),false);
  const next=lease();
  others.set(a.handle,{...a});
  assert.equal(next(),false);
  others.set(a.handle,a);
  const stopped=lease();
  a.parked=true;t=10000;
  assert.ok(stopped());
  t=16001;
  assert.equal(stopped(),false);
  a.lastRx=t;
  const reset=lease();
  q.reset();
  assert.equal(reset(),false);
});
test('only the bridge appends clocks and only on ordinary poses',()=>{
  const all=group([0,100,50]);
  for(const p of all){
    const v={streetId:2,x:52,z:0,inLane:true,v:0,freeSpeed:5,sampleTime:5000,
      path:{kind:1},parkingHold:{speed:0,debt:0}};
    const traffic={streetVehicles:new Map([[2,v]])};
    const w=streetEvents({car:p,traffic,others:peers(all,p),handle:()=>p.handle,active:()=>true,now:()=>1000});
    w.enable(true);w.sent(w.pack(0),0,false);
    assert.equal(w.due(1000),false);
    assert.ok(!w.pack(1000,true)?.length);
    assert.equal(w.pack(1000)?.length||0,p.handle===3?8:0);
  }
});

test('a tail always has a real sender, with one probe per sender and no unused senders',()=>{
  for(const xs of [[0,50,100,150,200],[0,150,100,50],[50,100,0,150,200,250,300,350],[0,100,50,180,230,340]]){
    const all=group(xs);
    const qs=all.map(p=>queueOwner(p,peers(p.handle%2?all:all.slice().reverse(),p),()=>p.handle));
    for(let tick=0;tick<3;tick++){
      const ids=qs.map(q=>q.select(tick));
      for(let i=0;i<all.length;i++){
        const sender=ids[i]-1;
        if(sender<0){
          assert.ok(all.every(p=>p===all[i] || Math.abs(p.x-xs[i])>55));
          continue;
        }
        assert.equal(ids[sender],sender+1);
        assert.ok(Math.abs(xs[sender]-xs[i])<=55);
        assert.equal(qs[i].probe,qs[sender].probe);
        assert.notEqual(qs[i].probe,ids[i]);
        assert.equal(ids[qs[i].probe-1],ids[i]);
      }
    }
  }
});
test('two dense crowds separated by a gap need exactly one sender and one probe each',()=>{
  const all=group(Array.from({length:64},(_,i)=>i%2*100+i%11));
  for(const p of all){
    const q=queueOwner(p,peers(all,p),()=>p.handle);
    assert.equal(q.select(0),p.x<50?1:2);
    assert.equal(q.probe,p.x<50?3:4);
  }
});
