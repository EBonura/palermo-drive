import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createUplink} from '../../src/online/uplink.js';
import {OUT,MAX_FRAME,stateFrame,partsFrame,infoFrame,packInfo,toFrame} from '../../src/online/wire.js';

function setup(){
  const out=[],stats={tx:0,txBytes:0,combined:0};
  const link={canSend:()=>true,send:b=>{out.push(b.slice());return true;}};
  return {out,link,stats,u:createUplink(link,stats)};
}
const pose=stateFrame({x:5,z:7,t:1,th:1,v:8});
const parts=partsFrame([1,2]);
const info=infoFrame(packInfo(1,2,'Lina'));
const ack=toFrame(8,Uint8Array.of(4,1));
function unpack(frame){
  if(frame[0]!==OUT.BUNDLE)return [frame];
  const frames=[];
  for(let i=1;i<frame.length;){
    const len=frame[i++];
    assert.ok(len>0 && i+len<=frame.length);
    frames.push(frame.slice(i,i+len));i+=len;
  }
  assert.ok(frames.length>=2 && frames.length<=4);
  return frames;
}
test('single and legacy messages have no overhead; outside-loop events go immediately',()=>{
  const {out,u}=setup();
  u.send(ack);u.send(info);
  assert.deepEqual(out,[ack,info]);
  u.begin();u.send(pose);u.end();
  assert.deepEqual(out.at(-1),pose);
});
test('ack, metadata, parts and motion use one message, same order, no timer',()=>{
  const {out,stats,u}=setup();
  const frames=[ack,info,parts,pose];
  u.begin();for(const f of frames)assert.ok(u.send(f));u.end();
  assert.equal(out.length,1);assert.equal(stats.tx,1);assert.equal(stats.combined,3);
  assert.deepEqual(unpack(out[0]),frames);
});
test('size and count boundaries preserve all frames on repeated reuse',()=>{
  const {out,u}=setup();
  const large=stateFrame({x:0,z:0,t:1,h:7},new Uint8Array(32).fill(1));
  const frames=[large,large,ack,info,pose,...Array(17).fill(parts)];
  for(let i=0;i<100;i++){
    u.begin();frames.forEach(u.send);u.end();
    assert.ok(out.every(f=>f.length<=MAX_FRAME));
    assert.deepEqual(out.flatMap(unpack),frames);out.length=0;
  }
});
test('backpressure and a failed socket cannot leak a queue into another session',()=>{
  const {link,out,u}=setup();
  u.begin();link.canSend=()=>false;assert.equal(u.send(info),false);
  link.canSend=()=>true;u.send(parts);const send=link.send;
  link.send=()=>false;assert.equal(u.end(),false);
  link.send=send;u.send(ack);assert.deepEqual(out,[ack]);
});
test('optional roster refresh never opens or splits a packet',()=>{
  const {u,out,link}=setup();
  const roster=new Uint8Array([OUT.ROSTER,1]);
  u.begin();
  assert.equal(u.canAppend(2),false);
  u.send(pose);
  assert.equal(u.canAppend(2),true);
  u.send(roster); u.end();
  assert.deepEqual(unpack(out[0]),[pose,roster]);
  u.begin(); for(let i=0;i<4;i++)u.send(ack);
  assert.equal(u.canAppend(1),false);
  u.end();
  u.begin();u.send(new Uint8Array(MAX_FRAME-3));
  assert.equal(u.canAppend(1),false);
  link.send=()=>false;
  assert.equal(u.end(),false);
  assert.equal(u.canAppend(1),false);
});

test('small fleet opt-in stays outside a legacy bundle',()=>{
  const {out,u}=setup();
  const fleet=Uint8Array.of(OUT.FLEET,pose.length,...pose);
  u.begin();u.send(ack);u.send(fleet);u.send(info);u.end();
  assert.deepEqual(out,[ack,fleet,info]);
});
