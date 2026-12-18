import assert from 'node:assert/strict';
import { streetNow, syncStreetClock } from '../../src/online/street-clock.js';

const original = Date.now;
const epoch = Date.UTC(2026, 11, 18, 16);
let local = epoch + 320;
const headers = (at = epoch, age = 0) => new Headers({ Date: new Date(at).toUTCString(), Age: String(age) });
try {
  Date.now = () => local;
  assert.equal(streetNow(), local);
  syncStreetClock(headers(), 80);
  assert.equal(streetNow(), local);
  for (const drift of [-86400000, 180000]) {
    local = epoch + drift;
    syncStreetClock(headers(), 80);
    assert.equal(streetNow(), epoch + 540);
    local += 300000;
    syncStreetClock(headers(epoch + 300000), 360);
    assert.equal(streetNow(), epoch + 300540);
    for (const [h, rtt] of [[undefined, 10], [new Headers(), 10], [new Headers({Date:'0'}), 12],
        [headers(), 2001], [headers(), NaN], [headers(), -5], [headers(epoch, 300), 40]]) {
      syncStreetClock(h, rtt);
      assert.equal(streetNow(), epoch + 300540);
    }
  }
} finally { Date.now = original; }
console.log('Vendor time fallback, clock skew, refresh stability and rejected samples passed.');

import { syncRelayTime } from '../../src/online/street-clock.js';
import { parseFrame, IN } from '../../src/online/wire.js';
const frame = Buffer.alloc(7);
frame[0] = 15;
frame.writeUIntLE(epoch, 1, 6);
assert.deepEqual(parseFrame(frame), {type:IN.STREET_TIME,ms:epoch});
assert.equal(parseFrame(frame.subarray(0,6)),null);
assert.equal(parseFrame(Buffer.concat([frame,Buffer.of(0)])),null);
try {
  Date.now=()=>local;
  for (const drift of [-300000,1500]) {
    local=epoch+drift+30;
    syncRelayTime(epoch,60);
    assert.equal(streetNow(),epoch+30);
    for(const elapsed of [NaN,251,-1,Infinity])syncRelayTime(epoch+9999,elapsed);
    syncRelayTime(0,10);
    assert.equal(streetNow(),epoch+30);
  }
} finally { Date.now=original; }
