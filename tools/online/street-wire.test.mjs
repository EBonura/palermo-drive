import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { stateFrame, readOwnState, readState, IN, OUT, parseFrame } from '../../src/online/wire.js';
import { startBot } from './bot.mjs';
import { startRelaySim } from './relaysim.mjs';

const state = (x=0,h=0) => ({x,z:0,t:1,h,th:0,v:0,k:0,roll:0,steer:0,a:0,fl:0,lean:0});
const hits = Uint8Array.from([0x82,0x61,0x33,4].flatMap(k => [k,7,6,5,4,3,2,1]));

test('new wire leaves legacy state and receive parser strict, with or without altitude',()=>{
  for (const h of [0, 700]) {
    const plain=stateFrame(state(1,h));
    assert.equal(plain[0],OUT.STATE);
    for(let n=0;n<=32;n+=8) {
      const output=stateFrame(state(1,h),hits.subarray(0,n));
      assert.equal(output[0],OUT.STREET_STATE);
      assert.equal(output.length,plain.length+n);
      assert.deepEqual(readOwnState(output),readState(plain,1));
      if(n) assert.equal(readState(output,1),null);
    }
  }
  for(let n=0;n<=40;n++){
    const got=parseFrame(Uint8Array.of(IN.STREET,1,0,...new Uint8Array(n)));
    assert.equal(!!got,n>=8 && n<=32 && !(n%8));
  }
  assert.equal(parseFrame(Uint8Array.of(IN.STREET,0,0,...hits)),null);
  assert.throws(()=>stateFrame(state(),new Uint8Array(40)));
});

test('street clock enforces exact size and unsigned echoed tick',()=>{
  const reply=Buffer.alloc(9,255);
  reply[0]=17;
  reply.writeUIntLE(1800000000000,1,6);
  assert.deepEqual(parseFrame(reply), {type:IN.STREET_SYNC, ms:1800000000000, t16:65535});
  assert.equal(parseFrame(reply.subarray(0,8)),null);
  assert.equal(parseFrame(Buffer.concat([reply,Buffer.of(0)])),null);
});

test('one stationary state reaches opted-in watchers by distance and uses only one upload', async()=>{
  const sim=await startRelaySim();
  const clients=[];
  const until=async pred=>{for(let n=0;n<200;n++){if(pred())return;await sleep(10);}assert.fail('relay timeout');};
  async function peer(x,legacy=0) {
    const frames=[];
    const ws=await startBot(sim.url,{name:'p'+x,ver:legacy===2?2:3,onFrame:data=>frames.push(parseFrame(Uint8Array.from(data)))});
    clients.push(ws);
    if(legacy!==2) await until(()=>frames.some(f=>f?.type===IN.CAPS && f.street));
    ws.send(stateFrame(state(x),legacy?null:new Uint8Array()));
    await until(()=>sim.conns().some(c=>c.x===x));
    return {ws,frames,events:()=>frames.filter(f=>f?.type===IN.STREET)};
  }
  try {
    const a=await peer(0), b=await peer(55), c=await peer(120), d=await peer(180), e=await peer(181);
    const older=await peer(1,3), v2=await peer(2,2);
    const before=sim.stats().frames;
    a.ws.send(stateFrame(state(),hits));
    await until(()=>b.events().length && c.events().length && d.events().length);
    await sleep(40);
    assert.equal(sim.stats().frames-before,1);
    assert.deepEqual(b.events()[0].street,hits);
    assert.deepEqual(c.events()[0].street,hits.slice(0,16));
    assert.deepEqual(d.events()[0].street,hits.slice(8,16));
    for(const p of [e,older,v2]) assert.equal(p.events().length,0);
    for(const p of [a,b,c,d,e,older,v2]){
      const replies=p.frames.filter(f=>f?.type===IN.STREET_SYNC);
      assert.equal(replies.length,p===older || p===v2 ? 0 : 1);
      if(replies.length)assert.equal(replies[0].t16,1);
    }
    const mixed=hits.slice(); mixed[0]=0xf6; mixed[16]=0x16;
    a.ws.send(stateFrame(state(),mixed));
    await until(()=>b.events().length===2 && c.events().length===2 && d.events().length===2);
    assert.deepEqual(b.events()[1].street,mixed);
    assert.deepEqual(c.events()[1].street,Uint8Array.of(...mixed.slice(8,16),...mixed.slice(24)));
    assert.deepEqual(d.events()[1].street,mixed.slice(8,16));
    a.ws.send(stateFrame(state(),mixed.slice(0,8)));
    await until(()=>b.events().length===3);
    await sleep(40);
    assert.equal(c.events().length,2);
    assert.equal(d.events().length,2);
    assert.equal(sim.stats().frames-before,3);
    assert.equal(sim.stats().malformed,0);
    assert.ok(v2.frames.some(f=>f?.type===IN.STATE));
  } finally {await Promise.all(clients.map(c=>c.close()));await sim.close();}
});
