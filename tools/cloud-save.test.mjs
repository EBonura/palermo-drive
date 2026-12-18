// The upload rate of src/services/cloud-save.js, with a fake browser, a fake clock and a stub in place of fetch (nothing touches a network): the page changes its save every 2 s for five minutes and the number of
// POSTs to /save is counted; then the same with the page hidden (it uploads at once), a failed upload (it is tried again after RETRY), a change while waiting, and a quiet page (nothing is sent).
//   node --test tools/cloud-save.test.mjs          MODULE=<path> node --test tools/cloud-save.test.mjs   to run the same checks on another copy of the file (to compare with an older one)
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), MODULE = process.env.MODULE || path.join(HERE, '../src/services/cloud-save.js');
const GARAGE = 'palermoDrive.garage.v1';

async function world({ failFirst = 0 } = {}) {
  let t = 1_700_000_000_000; const timers = [], store = new Map(), posts = [], listeners = {}, doc = { visibilityState: 'visible', documentElement: {}, addEventListener: (n, f) => (listeners[n] ||= []).push(f) };
  let fails = failFirst;
  Object.assign(globalThis, {
    location: { search: '?relay=ws://127.0.0.1:9/r', hostname: '127.0.0.1' },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    document: doc, addEventListener: (n, f) => (listeners[n] ||= []).push(f), dispatchEvent: () => true, CustomEvent: class { constructor(n, o) { this.type = n; this.detail = o && o.detail; } },
    setInterval: (f, ms) => { timers.push({ f, ms, next: t + ms }); return timers.length; },
    fetch: async (url, opt) => { posts.push({ t, url: String(url).replace(/^http:\/\/127\.0\.0\.1:9/, ''), body: opt.body, keepalive: !!opt.keepalive }); if (fails > 0) { fails--; throw new Error('offline'); } return { status: 200, text: async () => 'ok' }; },
  });
  Date.now = () => t;
  const { createCloudSave } = await import(MODULE + '?' + Math.random());
  const cloud = createCloudSave(); cloud.start();
  const run = async ms => { const end = t + ms; while (t < end) { t += 1000; for (const x of timers) while (x.next <= t) { x.next += x.ms; x.f(); } await new Promise(r => setImmediate(r)); } };
  const change = n => store.set(GARAGE, JSON.stringify({ cash: n, owned: { a: 1 } }));
  const saves = () => posts.filter(p => p.url === '/save');
  return { cloud, run, change, saves, posts, doc, listeners, store, now: () => t };
}

test('changes every 2 s for five minutes: one routine checkpoint after the initial save (first one after 20 s)', async () => {
  const w = await world(); let n = 1;
  for (let i = 0; i < 150; i++) { w.change(n++); await w.run(2000); }
  const ts = w.saves().map(p => p.t), gaps = ts.slice(1).map((x, i) => (x - ts[i]) / 1000);
  console.log('   uploads in 300 s:', ts.length, 'gaps (s):', gaps.join(' '), 'first at', (ts[0] - 1_700_000_000_000) / 1000, 's');
  assert.equal(ts.length, 2);
  assert.ok(gaps.every(g => g >= 180), 'every routine gap is at least 180 s');
  assert.ok(ts[0] - 1_700_000_000_000 <= 21000, 'the first upload is still about 20 s in');
});

test('a change after a long quiet spell goes up at the next check, not a minute later', async () => {
  const w = await world(); w.change(1); await w.run(25000); assert.equal(w.saves().length, 1);
  await w.run(180000); assert.equal(w.saves().length, 1, 'quiet: nothing sent');
  const before = w.now(); w.change(2); await w.run(4000);
  assert.equal(w.saves().length, 2); assert.ok(w.saves()[1].t - before <= 4000);
});

test('a routine change waits for the checkpoint, and what goes up is the latest', async () => {
  const w = await world(); w.change(1); await w.run(25000); const first = w.saves()[0].t;
  w.change(2); await w.run(20000); w.change(3); await w.run(10000);
  assert.equal(w.saves().length, 1, 'still waiting');
  await w.run(150000);
  assert.equal(w.saves().length, 2); assert.ok(w.saves()[1].t - first >= 180000);
  assert.equal(w.saves()[1].body.split('\n')[1], '3');
  assert.ok(w.store.get(GARAGE).includes('"cash":3'));
});

test('hiding the page uploads at once, with keepalive, whatever the gap; so does pagehide', async () => {
  const w = await world(); w.change(1); await w.run(25000);
  w.change(2); await w.run(5000); assert.equal(w.saves().length, 1);
  w.doc.visibilityState = 'hidden'; for (const f of w.listeners.visibilitychange) f(); await w.run(1000);
  assert.equal(w.saves().length, 2); assert.equal(w.saves()[1].keepalive, true, 'keepalive so it survives the page');
  w.doc.visibilityState = 'visible'; w.change(3); await w.run(2000);
  for (const f of w.listeners.pagehide) f(); await w.run(1000);
  assert.equal(w.saves().length, 3, 'pagehide too');
});

test('a failed upload is tried again after 40 s, and the minute does not stretch that', async () => {
  const w = await world({ failFirst: 1 }); w.change(1); await w.run(25000);
  assert.equal(w.saves().length, 1); assert.equal(w.cloud.status().state, 'error');
  await w.run(30000); assert.equal(w.saves().length, 1, 'not yet');
  await w.run(40000); assert.equal(w.saves().length, 2, 'tried again'); assert.equal(w.cloud.status().state, 'saved');
});

test('nothing is sent with no progress, or with nothing new', async () => {
  const w = await world(); await w.run(90000); assert.equal(w.posts.length, 0, 'no save to keep yet');
  w.change(1); await w.run(25000); await w.run(200000); assert.equal(w.saves().length, 1);
});

test('ownership, stock and completed milestones checkpoint promptly while counters coalesce', async () => {
  const w = await world();
  const goals = 'palermoDrive.goals.v1';
  w.change(30); w.store.set(goals, JSON.stringify({ done: {}, n: {} }));
  await w.run(21000);
  w.change(35); w.store.set(goals, JSON.stringify({ done: {}, n: { km: 10 } }));
  w.store.set('palermoDrive.events.v1', JSON.stringify({ fares: 1 }));
  await w.run(30000);
  assert.equal(w.saves().length, 1);
  const owned = { a: 1, 'v:bus': 1 };
  for (const [key,value] of [
    [GARAGE, { owned, cash: 20 }],
    [GARAGE, { owned, cash: 10, spisa: { bag: { cannolo: 1 } } }],
    [goals, { done: { first: 1 } }],
    ['palermoDrive.events.v1', { fares: 1, done: { tour: 1 } }],
    ['pd.sfida.bought', ['mossa']],
    ['palermoDrive.tapes.v1', ['one']]
  ]) {
    const n = w.saves().length;
    w.store.set(key, JSON.stringify(value));
    await w.run(12000);
    assert.equal(w.saves().length,n+1,key);
    assert.equal(JSON.parse(w.saves().at(-1).body.split('\n')[2]).e[key], JSON.stringify(value));
  }
});

test('background during a pending write queues the latest snapshot once', async () => {
  const w = await world();
  const original = fetch;
  let release;
  const waiting = new Promise(resolve => release = resolve);
  globalThis.fetch = async (...args) => { const response = await original(...args); await waiting; return response; };
  w.change(10); await w.run(22000);
  w.change(11); w.doc.visibilityState='hidden';
  w.listeners.visibilitychange[0](); w.listeners.pagehide[0]();
  assert.equal(w.saves().length,1);
  release(); await w.run(1000);
  assert.equal(w.saves().length,2);
  assert.equal(w.saves()[1].keepalive,true);
  assert.equal(w.saves()[1].body.split('\n')[1],'11');
});

test('rate limit or transient HTTP error preserves confirmed hash and retries the latest progress', async () => {
  for(const code of [429,503]){
    const w = await world(); w.change(1); await w.run(22000);
    const original = fetch, confirmed = w.cloud._state.h;
    globalThis.fetch = async () => ({ status:code, text:async()=>'' });
    w.change(2); await w.cloud.upload();
    assert.equal(w.cloud.status().state,'error');
    assert.equal(w.cloud._state.h,confirmed);
    globalThis.fetch = original;
    w.change(3); await w.run(45000);
    assert.equal(w.saves()[1].body.split('\n')[1],'3');
  }
});

test('15 minute drive, six progression events, changing cash and goals, one exit', async () => {
  const w = await world(), goals = {}, owned = { a:1 };
  for(let t=0;t<900;t+=3){
    if([120,330,720].includes(t))goals[t]=1;
    if([240,540,750].includes(t))owned[t]=1;
    w.store.set(GARAGE, JSON.stringify({cash:t,owned}));
    w.store.set('palermoDrive.goals.v1',JSON.stringify({done:goals,n:{distance:t*7}}));
    await w.run(3000);
  }
  w.listeners.pagehide[0]();await w.run(1000);
  console.log('mixed drive saves',w.saves().length,'at seconds',w.saves().map(p=>(p.t-1700000000000)/1000).join(','));
  assert.equal(w.saves().at(-1).body.split('\n')[1],'897');
  assert.ok(w.saves().length<=10);
});

test('wallet rejection does not replace the confirmed wallet or repeat until progress changes', async () => {
  const w = await world(); w.change(5); await w.run(22000);
  const hash = w.cloud._state.h, original = fetch;
  let rejected = 0;
  globalThis.fetch = async () => { rejected++; return {status:409,text:async()=>'wallet'}; };
  w.change(9999999); await w.cloud.upload(); await w.run(240000);
  assert.equal(w.cloud.status().state,'refused');
  assert.equal(w.cloud._state.h,hash);
  assert.equal(rejected,1);
  globalThis.fetch = original;
  w.change(12); await w.run(3000);
  assert.equal(w.saves()[1].body.split('\n')[1],'12');
});
