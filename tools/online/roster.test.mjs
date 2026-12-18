// Unit tests for the roster frames the game reads (src/online/wire.js, docs/ONLINE.md "The list of everybody online"): the nearest-40 frame an older relay sends, the long frame a newer
// one sends to a game that asked for it, the CAPS frame that says which one to ask for, and every way a frame from a stranger can be wrong. No browser, no relay: node --test tools/online/roster.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFrame, rosterFrame, packInfo, IN, OUT, ROSTER_MAX, ROSTER_LONG_MAX, MAX_ROSTER_FRAME, MAX_ROSTER_LONG_FRAME } from '../../src/online/wire.js';

const entry = (i, name = 'p' + i) => {
  const info = packInfo(i % 4, 0, name), o = new Uint8Array(6 + info.length), dv = new DataView(o.buffer);
  dv.setUint16(0, i + 1, true); dv.setInt16(2, (i % 200) - 100, true); dv.setInt16(4, 50 - (i % 100), true); o.set(info, 6);
  return o;
};
const cat = parts => { const o = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { o.set(p, at); at += p.length; } return o; };
const bare = (n, name) => cat([Uint8Array.of(11, 7, 0, n & 255), ...Array.from({ length: n }, (_, i) => entry(i, name && name(i)))]);
const long = (n, name, count = n) => cat([Uint8Array.of(13, 7, 0, count & 255, count >> 8), ...Array.from({ length: n }, (_, i) => entry(i, name && name(i)))]);

test('the requests: bare is one byte, long is two', () => {
  assert.deepEqual([...rosterFrame()], [OUT.ROSTER]);
  assert.deepEqual([...rosterFrame(false)], [6]);
  assert.deepEqual([...rosterFrame(true)], [6, 1]);
});

test('the nearest-40 frame an older relay sends reads as before: 0 and 40 entries', () => {
  for (const n of [0, 1, 40]) {
    const f = parseFrame(bare(n));
    assert.ok(f, `n=${n}`); assert.equal(f.type, IN.ROSTER); assert.equal(f.online, 7); assert.equal(f.list.length, n);
  }
  const f = parseFrame(bare(3));
  assert.deepEqual(f.list.map(e => [e.handle, e.x, e.z, e.info.name]), [[1, -5000, 2500, 'p0'], [2, -4950, 2450, 'p1'], [3, -4900, 2400, 'p2']]);
});

test('the nearest-40 frame is still refused above 40 entries (a count byte of 41 or 255)', () => {
  assert.equal(parseFrame(bare(41)), null);
  assert.equal(parseFrame(bare(255)), null);
});

test('the long frame reads 0, 40, 41, 255 and 300 entries, as the same type the game already handles', () => {
  for (const n of [0, 40, 41, 255, 300]) {
    const f = parseFrame(long(n));
    assert.ok(f, `n=${n}`); assert.equal(f.type, IN.ROSTER); assert.equal(f.online, 7); assert.equal(f.list.length, n);
    if (n) { assert.equal(f.list[n - 1].handle, n); assert.equal(f.list[n - 1].info.name, 'p' + (n - 1)); }
  }
});

test('the long frame refuses more than 300 entries, whatever the count says', () => {
  assert.equal(ROSTER_LONG_MAX, 300);
  assert.equal(parseFrame(long(301)), null, '301 entries');
  assert.equal(parseFrame(long(0, null, 301)), null, 'count 301 with none behind it');
  assert.equal(parseFrame(long(0, null, 65535)), null, 'count 65535 with none behind it');
  assert.equal(parseFrame(long(3, null, 65535)), null);
});

test('truncated and over-long frames are refused, in both forms', () => {
  for (const mk of [n => bare(n), n => long(n)]) {
    for (const n of [1, 40, 41 <= 40 ? 41 : 40]) {
      const f = mk(n);
      assert.ok(parseFrame(f));
      assert.equal(parseFrame(f.subarray(0, f.length - 1)), null, 'one byte short');
      assert.equal(parseFrame(f.subarray(0, 7)), null, 'cut inside the first entry');
      assert.equal(parseFrame(cat([f, Uint8Array.of(0)])), null, 'one byte over');
      assert.equal(parseFrame(cat([f, f.subarray(0, 9)])), null, 'a partial entry behind the last');
    }
    assert.equal(parseFrame(mk(0).subarray(0, 3)), null, 'no count');
  }
  assert.equal(parseFrame(long(5).subarray(0, 4)), null, 'half a u16 count');
  assert.equal(parseFrame(long(300).subarray(0, 3000)), null, '300 promised, 3000 bytes sent');
  const f = long(300); assert.equal(parseFrame(cat([f, Uint8Array.of(1)])), null, '300 and a stray byte');
});

test('the largest frames the game accepts, and one byte more is refused before it is read', () => {
  const name = () => 'è'.repeat(16);   // 16 runes of 2 bytes: 32 bytes, the longest name the game keeps
  const big = long(300, name); assert.ok(parseFrame(big)); assert.ok(big.length <= MAX_ROSTER_LONG_FRAME);
  assert.equal(MAX_ROSTER_LONG_FRAME, 5 + 300 * 73);
  assert.equal(MAX_ROSTER_FRAME, 4 + 40 * 73);
  assert.equal(parseFrame(new Uint8Array(MAX_ROSTER_LONG_FRAME + 1).fill(13, 0, 1)), null);
  assert.equal(parseFrame(new Uint8Array(MAX_ROSTER_FRAME + 1).fill(11, 0, 1)), null);
  assert.equal(parseFrame(cat([Uint8Array.of(13, 0, 0, 0, 0), new Uint8Array(MAX_ROSTER_FRAME)])), null);
});

test('an entry with handle 0, a name over 64 bytes, a bad name or a position outside the world is refused', () => {
  for (const mk of [bare, long]) {
    const f = mk(2), o = mk === long ? 5 : 4;
    const zero = f.slice(); zero[o] = 0; zero[o + 1] = 0; assert.equal(parseFrame(zero), null, 'handle 0');
    const far = f.slice(); new DataView(far.buffer).setInt16(o + 2, 400, true); assert.equal(parseFrame(far), null, 'x at 20 km');
    const farz = f.slice(); new DataView(farz.buffer).setInt16(o + 4, -401, true); assert.equal(parseFrame(farz), null, 'z beyond -20 km');
    const nl = f.slice(); nl[o + 8] = 65; assert.equal(parseFrame(nl), null, 'name length 65');
    const ctl = f.slice(); ctl[o + 9] = 7; assert.ok(parseFrame(ctl), 'a control character in a name is cleaned, not fatal');
  }
});

test('CAPS: two bytes, bit 0 is the long roster, bit 1 the parts, bit 2 street impacts, other bits are ignored', () => {
  assert.deepEqual(parseFrame(Uint8Array.of(12, 1)), { type: IN.CAPS, rosterLong: true, parts: false, street: false });
  assert.deepEqual(parseFrame(Uint8Array.of(12, 0)), { type: IN.CAPS, rosterLong: false, parts: false, street: false });
  assert.deepEqual(parseFrame(Uint8Array.of(12, 0xfe)), { type: IN.CAPS, rosterLong: false, parts: true, street: true });
  assert.deepEqual(parseFrame(Uint8Array.of(12, 3)), { type: IN.CAPS, rosterLong: true, parts: true, street: false });
  assert.equal(parseFrame(Uint8Array.of(12)), null);
  assert.equal(parseFrame(Uint8Array.of(12, 1, 0)), null);
});

test('a roster of 300 parses fast enough to take every 3 s (a rough bound, not a benchmark)', () => {
  const f = long(300, i => 'Giocatore' + i), t = performance.now();
  for (let i = 0; i < 100; i++) parseFrame(f);
  assert.ok((performance.now() - t) / 100 < 5, 'under 5 ms a frame');
});
