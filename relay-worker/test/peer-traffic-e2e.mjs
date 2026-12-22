// RELAY=http://127.0.0.1:8799 node test/peer-traffic-e2e.mjs
import assert from 'node:assert/strict';
import { BASE, Client, infoBytes, sleep, stateBody, stats } from './lib.mjs';
assert.match(BASE, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);

const clients = [];
async function join(name) {
  const c = await Client.open();
  clients.push(c);
  c.frames = [];
  c.ws.addEventListener('message', e => c.frames.push(new Uint8Array(e.data)));
  c.send(Uint8Array.from([1, 3, 0, ...infoBytes(name)]));
  c.handle = (await c.next(f => f.t === 'WELCOME')).handle;
  await c.next(f => f.t === '?12');
  assert(c.frames.some(f => f[0]===12 && (f[1]&64)));
  return c;
}
const wrap = (x, payload=[]) => {
  const pose = [8, ...stateBody(x, 0)];
  return Uint8Array.from([10,pose.length,...pose,...payload]);
};

try {
  const sender = await join('source'), near = await join('near');
  const old = await join('legacy'), far = await join('far');
  sender.send(wrap(0));
  near.send(wrap(10));
  old.send(Uint8Array.from([8,...stateBody(12,0)]));
  far.send(wrap(241));
  for (const c of [near, old, far]) await c.next(f => f.t==='ENTER' && f.handle===sender.handle);
  const before = await stats();
  const snapshot = [3,4,3,2,1,64,94,2,61,255,...Array.from({length:704},(_,i)=>i&255)];
  const wire = wrap(0,snapshot);
  sender.send(wire);
  await near.next(f => f.t==='?96');
  await sleep(100);
  const after = await stats();
  assert.equal(after.framesIn - before.framesIn,1);
  assert.equal(after.bytesIn - before.bytesIn,wire.length);
  assert.deepEqual(near.frames.filter(b => b[0]===96),
    [Uint8Array.from([96,sender.handle&255,sender.handle>>8,...snapshot])]);
  for (const c of [sender,old,far]) assert(!c.frames.some(b => b[0]===96));
  console.log('PASS: one charged pose, full snapshot to nearby opt-in only.');
} finally {
  for (const c of clients) c.close();
}
