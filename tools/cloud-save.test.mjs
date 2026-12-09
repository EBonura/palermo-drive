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
    fetch: async (url, opt) => { posts.push({ t, url: String(url).replace(/^http:\/\/127\.0\.0\.1:9/, ''), keepalive: !!opt.keepalive }); if (fails > 0) { fails--; throw new Error('offline'); } return { status: 200, text: async () => 'ok' }; },
  });
  Date.now = () => t;
  const { createCloudSave } = await import(MODULE + '?' + Math.random());
  const cloud = createCloudSave(); cloud.start();
  const run = async ms => { const end = t + ms; while (t < end) { t += 1000; for (const x of timers) while (x.next <= t) { x.next += x.ms; x.f(); } await new Promise(r => setImmediate(r)); } };
  const change = n => store.set(GARAGE, JSON.stringify({ cash: n, owned: { a: 1 } }));
  const saves = () => posts.filter(p => p.url === '/save');
  return { cloud, run, change, saves, posts, doc, listeners, store, now: () => t };
}

test('changes every 2 s for five minutes: an upload at most once a minute (first one after 20 s)', async () => {
  const w = await world(); let n = 1;
  for (let i = 0; i < 150; i++) { w.change(n++); await w.run(2000); }
  const ts = w.saves().map(p => p.t), gaps = ts.slice(1).map((x, i) => (x - ts[i]) / 1000);
  console.log('   uploads in 300 s:', ts.length, 'gaps (s):', gaps.join(' '), 'first at', (ts[0] - 1_700_000_000_000) / 1000, 's');
  assert.ok(ts.length >= 4 && ts.length <= 5, 'about one a minute: ' + ts.length);
  assert.ok(gaps.every(g => g >= 60), 'every gap is at least 60 s');
  assert.ok(ts[0] - 1_700_000_000_000 <= 21000, 'the first upload is still about 20 s in');
});

test('a change after a long quiet spell goes up at the next check, not a minute later', async () => {
  const w = await world(); w.change(1); await w.run(25000); assert.equal(w.saves().length, 1);
  await w.run(120000); assert.equal(w.saves().length, 1, 'quiet: nothing sent');
  const before = w.now(); w.change(2); await w.run(4000);
  assert.equal(w.saves().length, 2); assert.ok(w.saves()[1].t - before <= 4000);
});

test('a change inside the minute waits for it, and what goes up is the latest', async () => {
  const w = await world(); w.change(1); await w.run(25000); const first = w.saves()[0].t;
  w.change(2); await w.run(20000); w.change(3); await w.run(10000);
  assert.equal(w.saves().length, 1, 'still waiting');
  await w.run(30000);
  assert.equal(w.saves().length, 2); assert.ok(w.saves()[1].t - first >= 60000);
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
