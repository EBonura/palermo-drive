// tools/release/withbrowser.sh node tools/online/send-rate.mjs --root dist-stg
// A private copy of the site only connects to the local simulator. No cloud,
// analytics or external relay. Inject a fixed near audience because relaysim
// does not issue audience packets. Both clients remain within the first band.
import {start,player,until,arg,sleep} from './lib.mjs';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
assert.ok(!arg('relay',''));
const root=await mkdtemp(join(tmpdir(),'pd-send-rate-'));
let h;
try {
  await cp(arg('root'),root,{recursive:true});
  const index=join(root,'index.html');
  await writeFile(index,(await readFile(index,'utf8')).replace(/connect-src [^;]+;/,"connect-src 'self' ws://127.0.0.1:* http://127.0.0.1:*;"));
  h=await start({root});
  const spawn=(name,x)=>player(h,{name,x,z:-190,isolated:true,extra:'at='+x+',-190,0&weather=clear&time=13&fixres&bump=off'});
  const pair=[await spawn('Lina',160),await spawn('Paolo',169)];
  const both=(fn,a)=>Promise.all(pair.map(p=>p.page.evaluate(fn,a)));
  await both(()=>{
    const n=__p2p,c=game.car;
    n.inject([Uint8Array.of(9,1)]);
    // Script only the pose inputs. Rendering, sender, receiver, ambient world,
    // impact queues, prediction, repair cadence and wire quantisation are real.
    const x=c.x<164.5?160:169;
    const types=window.__rateTypes=Array(10).fill(0);
    const send=WebSocket.prototype.send;
    WebSocket.prototype.send=function(frame){
      types[new Uint8Array(frame.buffer||frame)[0]]++;
      return send.call(this,frame);
    };
    const pose=window.__ratePose={x,z:-190,th:0,vf:0,roll:0,lean:0,steer:0,lift:0,drift:0,nosAmt:0,braking:false};
    for(const key of Object.keys(pose))Object.defineProperty(c,key,{get:()=>pose[key],set:()=>{},configurable:true});
    window.__rateRun=(mode,start)=>{
      const tick=()=>{
        if(mode!==window.__mode)return;
        const t=Math.max(0,(performance.timeOrigin+performance.now()-start)/1000);
        if(mode==='cruise'){pose.vf=10;pose.z=-190+t*10;}
        if(mode==='bend'){pose.vf=10;pose.z=-100+20*Math.sin(t*.5);pose.x=x+20*(1-Math.cos(t*.5));pose.th=t*.5;pose.steer=.3;}
        requestAnimationFrame(tick);
      };
      window.__mode=mode;tick();
    };
  });
  const sample=()=>both(()=>{
    const n=__p2p,p=[...n.peers.values()][0];
    return {types:__rateTypes,shown:p?.shown,tx:n.stats.tx,sleep:n.stats.sleeping,repairs:n.streetStats.timingTx,received:n.streetStats.timingRx,
      advanced:n.streetStats.advanced,errors:n.stats.threw,enabled:n.sharedStreets(),age:p?performance.now()-p.lastRx:Infinity};
  });
  assert.ok(await until(async()=>(await sample()).every(p=>p.shown&&p.enabled),15000));
  await sleep(1200);
  for(const [mode,seconds] of [['park',17],['cruise',9],['bend',5]]) {
    const before=await sample();
    if(mode==='park')for(const p of before)assert.notEqual(p.sleep,false);
    const start=Date.now();
    await both(([mode,start])=>window.__rateRun(mode,start),[mode,start]);
    if(mode==='cruise'){
      assert.ok(await until(async()=>(await sample()).every((p,i)=>!p.sleep&&p.tx>before[i].tx&&p.age<500),1500,20),'clients missed wake');
      console.log('wake both ms',Date.now()-start);
    }
    await sleep(Math.max(0,seconds*1000-(Date.now()-start)));
    const after=await sample();
    console.log("types",after.map((p,i)=>p.types.map((v,k)=>v-before[i].types[k]).join(",")));
    console.log(mode,seconds,after.map((p,i)=>({tx:p.tx-before[i].tx,repairs:p.repairs-before[i].repairs,rx:p.received-before[i].received,advanced:p.advanced-before[i].advanced,sleep:p.sleep})));
    for(const p of after)assert.ok(p.shown&&p.enabled&&!p.errors);
  }
  const counters=h.relay.stats();
  console.log('local relay',counters);
  assert.equal(counters.malformed+counters.dropped+counters.rateDropped,0);
}finally{
  if(h)await h.close();
  await rm(root,{recursive:true,force:true});
}
