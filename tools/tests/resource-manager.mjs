import assert from 'node:assert/strict';
import { createBoundedCache, createResourceManager, createScreenGate } from '../../src/resource-manager.js';

// 1. Bounded LRU cache eviction and disposal
{
  const evicted = [];
  const cache = createBoundedCache(2, { onEvict: (value, key) => evicted.push([key, value]) });
  cache.set('a', 1);
  cache.set('b', 2);
  assert.equal(cache.get('a'), 1); // 'a' becomes MRU; 'b' becomes LRU
  cache.set('c', 3);
  assert.deepEqual(evicted, [['b', 2]]);
  assert.equal(cache.has('b'), false);
  assert.equal(cache.size, 2);
  assert.equal(cache.take('a'), 1);
  assert.equal(cache.has('a'), false);
  assert.deepEqual(evicted, [['b', 2]], 'take transfers ownership without calling onEvict');
  cache.clear();
  assert.deepEqual(evicted, [['b', 2], ['c', 3]]);
}

// 2. Request deduplication & independent subscriber cancellation
{
  const rm = createResourceManager();
  let calls = 0, underlyingAborted = false, resolveLoad;
  const loader = signal => {
    calls++;
    signal.addEventListener('abort', () => { underlyingAborted = true; });
    return new Promise(resolve => { resolveLoad = resolve; });
  };
  const c1 = new AbortController();
  const c2 = new AbortController();
  const p1 = rm.acquire('manifest', loader, { signal: c1.signal, cache: true });
  const p2 = rm.acquire('manifest', loader, { signal: c2.signal, cache: true });
  assert.equal(calls, 1, 'concurrent callers share one in-flight request');

  c1.abort();
  await assert.rejects(p1, { name: 'AbortError' });
  assert.equal(underlyingAborted, false, 'cancelling one subscriber keeps the shared request alive for remaining subscribers');

  resolveLoad({ ok: true });
  assert.deepEqual(await p2, { ok: true });
  assert.deepEqual(await rm.acquire('manifest', loader, { cache: true }), { ok: true });
  assert.equal(calls, 1, 'cached value is reused without re-fetching');
}

// 3. Underlying request aborts only once all subscribers cancel
{
  const rm = createResourceManager();
  let underlyingAborted = false;
  const loader = signal => new Promise((_, reject) => {
    signal.addEventListener('abort', () => {
      underlyingAborted = true;
      reject(new DOMException('aborted', 'AbortError'));
    });
  });
  const c1 = new AbortController();
  const c2 = new AbortController();
  const p1 = rm.acquire('tile:0_0', loader, { signal: c1.signal });
  const p2 = rm.acquire('tile:0_0', loader, { signal: c2.signal });
  c1.abort();
  await assert.rejects(p1, { name: 'AbortError' });
  assert.equal(underlyingAborted, false);
  c2.abort();
  await assert.rejects(p2, { name: 'AbortError' });
  assert.equal(underlyingAborted, true);
}

// 4. Immediate reacquisition and stale completion after cancellation
{
  const rm = createResourceManager(), controller = new AbortController();
  let oldResolve, newResolve, calls = 0;
  const loader = () => new Promise(resolve => { if (++calls === 1) oldResolve = resolve; else newResolve = resolve; });
  const old = rm.acquire('map', loader, { cache: true, signal: controller.signal });
  controller.abort();
  const next = rm.acquire('map', loader, { cache: true });
  assert.equal(calls, 2, 'a new subscriber never joins an already cancelled request');
  await assert.rejects(old, { name: 'AbortError' });
  newResolve('new');
  assert.equal(await next, 'new');
  oldResolve('obsolete');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(rm.get('map'), 'new', 'a cancelled loader cannot overwrite the new cached value');
}

// 5. Screen gate invalidates previous screen transitions
{
  const gate = createScreenGate();
  const first = gate.begin();
  assert.equal(first.isCurrent(), true);
  const second = gate.begin();
  assert.equal(first.isCurrent(), false);
  assert.equal(first.signal.aborted, true);
  assert.equal(second.isCurrent(), true);
  gate.cancel();
  assert.equal(second.isCurrent(), false);
  assert.equal(second.signal.aborted, true);
}

console.log('Resource manager deduplication, independent cancellation, bounded LRU and screen gates passed.');
