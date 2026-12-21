import { test } from 'node:test';
import assert from 'node:assert/strict';
import { landmarkMapCache } from './map-cache.js';

function fixture(limit = 0) {
  const removed = [];
  const cache = landmarkMapCache(limit, key => removed.push(key));
  function use(key) {
    const geometry = new EventTarget();
    cache.retain(key, geometry, 3, 1); // 16 bytes including estimated mipmaps
    return () => geometry.dispatchEvent(new Event('dispose'));
  }
  return { use, painted: cache.painted, removed };
}

test('a shared map survives tile fades and duplicate disposal', () => {
  const { use, painted, removed } = fixture();
  const old = use('shared'), current = use('shared');
  painted('shared');
  old();
  old();
  assert.deepEqual(removed, []);
  current();
  assert.deepEqual(removed, ['shared']);
});

test('an abandoned pending job can finish before eviction and be rebuilt', () => {
  const { use, painted, removed } = fixture();
  use('pending')();
  assert.deepEqual(removed, []);
  painted('pending');
  assert.deepEqual(removed, ['pending']);
  const finish = use('pending');
  painted('pending');
  assert.equal(removed.length, 1);
  finish();
  assert.equal(removed.length, 2);
});

test('reusing an idle map protects it and updates its recency', () => {
  const { use, painted, removed } = fixture(32);
  for (const key of ['a', 'b']) {
    const release = use(key);
    painted(key);
    release();
  }
  const release = use('a');
  use('c')();
  painted('c');
  assert.deepEqual(removed, []);
  release();
  assert.deepEqual(removed, ['b']);
  use('d')();
  painted('d');
  assert.deepEqual(removed, ['b', 'c']);
});

test('an unseen map leaves with its last mesh and can be rebuilt normally', () => {
  const removed = [];
  let dormant = true;
  const cache = landmarkMapCache(1024, key => removed.push(key), () => dormant);
  const a = new EventTarget(), b = new EventTarget();
  cache.retain('wall', a, 4, 4);
  cache.retain('wall', b, 4, 4);
  a.dispatchEvent(new Event('dispose'));
  assert.deepEqual(removed, []);
  b.dispatchEvent(new Event('dispose'));
  assert.deepEqual(removed, ['wall']);
  dormant = false;
  cache.retain('wall', a, 4, 4);
  cache.painted('wall');
  a.dispatchEvent(new Event('dispose'));
  assert.deepEqual(removed, ['wall']);
});
