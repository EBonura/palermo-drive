import assert from 'node:assert/strict';
import { vendorNow, syncVendorClock } from '../../src/online/vendor-clock.js';

const original = Date.now;
const epoch = Date.UTC(2026, 11, 18, 16);
let local = epoch + 320;
const headers = (at = epoch, age = 0) => new Headers({ Date: new Date(at).toUTCString(), Age: String(age) });
try {
  Date.now = () => local;
  assert.equal(vendorNow(), local);
  syncVendorClock(headers(), 80);
  assert.equal(vendorNow(), local);
  for (const drift of [-86400000, 180000]) {
    local = epoch + drift;
    syncVendorClock(headers(), 80);
    assert.equal(vendorNow(), epoch + 540);
    local += 300000;
    syncVendorClock(headers(epoch + 300000), 360);
    assert.equal(vendorNow(), epoch + 300540);
    for (const [h, rtt] of [[undefined, 10], [new Headers(), 10], [new Headers({Date:'0'}), 12],
        [headers(), 2001], [headers(), NaN], [headers(), -5], [headers(epoch, 300), 40]]) {
      syncVendorClock(h, rtt);
      assert.equal(vendorNow(), epoch + 300540);
    }
  }
} finally { Date.now = original; }
console.log('Vendor time fallback, clock skew, refresh stability and rejected samples passed.');
