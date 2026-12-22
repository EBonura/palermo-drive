// Whether the relay still hears us. A phone that changes network, or wakes from sleep, can keep a socket that looks open and leads nowhere for minutes: nothing arrives, nothing fails, and
// the player drives in a city of frozen people. The relay sends nothing on a timer (its clock costs), but it answers: a state sent more than 30 s after its last clock message is due one
// (STREET_SYNC, relay-worker/src/hub.rs on_state), and a list asked for is always sent. So this only notices an answer that does not come. It never sends anything itself.
//   heard(now)  any frame arrived      synced(now)  it was a STREET_SYNC: this relay answers states      sent(now)  a state went      asked(now)  the list was asked for
//   tick(now) -> true when the connection is dead (once)      reset()  a new connection
const DUE_MS = 31000;       // a state sent this long after the last clock message is answered
const STATE_MS = 12000;     // and the answer to it is given up on after this long
const ASK_MS = 6000;        // the list is asked for when the page has a reason to doubt (it was hidden, the network changed), so it waits less
const ASLEEP_MS = 3000;     // the page itself was not running for this long: what arrived in the meantime has not been handled yet, so the wait starts again

export function createPulse() {
  let sync = NaN, until = NaN, wait = 0, ticked = NaN;
  const expect = (now, ms) => { if (!(until <= now + ms)) { until = now + ms; wait = ms; } };
  return {
    heard() { until = NaN; },
    synced(now) { sync = now; until = NaN; },
    sent(now) { if (now - sync >= DUE_MS && !(until >= 0)) expect(now, STATE_MS); },
    asked(now) { expect(now, ASK_MS); },
    tick(now) {
      if (now - ticked > ASLEEP_MS && until >= 0) until = now + wait;
      ticked = now;
      if (!(now >= until)) return false;
      until = NaN; return true;
    },
    reset() { sync = until = NaN; },
  };
}
