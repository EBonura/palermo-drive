// Relay state carries sender-relative ticks, not UTC. Reuse the game's
// uncached version response for shared route time, including after resume.
// Scheduled street motion and traffic lights use this estimate; local play and timers stay untouched.
let offset = 0;
const timeline = sharedClock();
// Pin even the provisional estimate to a monotonic clock. A slow connection
// may receive no low-latency echoes until the next 30-second interval.
let provisional=NaN;
export function startStreetClock(now){
  if(!timeline.ready && !Number.isFinite(provisional))provisional=Date.now()+offset-now;
}

export function streetNow() {
  return timeline.ready ? timeline.read(performance.now()) : Number.isFinite(provisional) ? provisional+performance.now() : Date.now() + offset;
}

export function syncStreetClock(headers, elapsed, received = Date.now()) {
  if (timeline.ready) return;
  if (!(elapsed >= 0 && elapsed <= 2000) || !Number.isFinite(received)) return;
  // A cached Date can be old even if this round trip was short.
  if (Number(headers?.get?.('Age') ?? 0) !== 0) return;
  const stamp = headers?.get?.('Date');
  const server = Date.parse(stamp);
  if (!Number.isFinite(server) || new Date(server).toUTCString() !== stamp) return;

  // HTTP dates are truncated to seconds. At receipt, server time lies
  // between the stamped second and its end plus the full round trip.
  // Keep an already plausible estimate (especially a phone's network
  // clock) instead of moving vendors on every refresh.
  const delta = received + offset - server;
  if (delta >= 0 && delta <= 1000 + elapsed) return;
  offset = server + 500 + Math.round(elapsed / 2) - received;
}

// Estimate one-way latency from the existing HELLO exchange. Discard samples
// from backgrounded tabs and slow handshakes. HTTP remains the fallback.
export function syncRelayTime(server, elapsed, received = Date.now()) {
  if (!Number.isSafeInteger(server) || server < 1700000000000 || server > 4102444800000 ||
      !(elapsed >= 0 && elapsed <= 250) || !Number.isFinite(received)) return;
  offset = server + Math.round(elapsed / 2) - received;
}

// Once online use monotonic time. Two phones changing their wall clocks
// cannot move the street. Small phase corrections run at up to +/- 1%,
// with a hard seek only at join or after a long clock discontinuity.
export function sharedClock() {
  let base=NaN, target=0, checked=0, best=Infinity, sampled=-Infinity, samples=0;
  function read(now) {
    const step=Math.max(0,now-checked)*.01;
    checked=now;
    base+=Math.max(-step,Math.min(step,target-base));
    return base+now;
  }
  function sample(server,elapsed,now) {
    if(!Number.isSafeInteger(server) || server<1700000000000 || server>4102444800000 ||
       !(elapsed>=0 && elapsed<=250) || !Number.isFinite(now)) return false;
    const estimate=server+elapsed*.5-now;
    const reset=!Number.isFinite(base) || Math.abs(estimate-base)>500;
    const expired=now-sampled>=75000;
    if(reset) {
      target=base=estimate; checked=now;
    } else {
      read(now);
      // Retain the low-water mark. Replacing it with every accepted RTT
      // lets a series of slightly slower frames ratchet up to 250 ms.
      if(!expired && elapsed>best+Math.max(10,best*.25))return false;
      target=estimate;
    }
    if(reset || expired || elapsed<=best){ sampled=now; best=elapsed; }
    samples++;
    return true;
  }
  return { read, sample, get delay(){return Number.isFinite(best)?best/2:0;}, get ready(){return samples>0;},
    state:()=>({samples,rtt:best,correction:target-base}) };
}
export function sampleStreetTime(server,elapsed,now){
  if(!timeline.ready && elapsed>250 && elapsed<=2000 && Number.isFinite(provisional)
      && Number.isSafeInteger(server) && server>=1700000000000 && server<=4102444800000){
    // A coarse handshake bounds arrival time. Preserve a plausible estimate
    // instead of adding half a browser stall to an already accurate clock.
    const t=provisional+now;
    if(t<server-10 || t>server+elapsed+10)provisional=server+elapsed/2-now;
    return false;
  }
  return timeline.sample(server,elapsed,now);
}
export const clockState=()=>({...timeline.state(),provisional:!timeline.ready && Number.isFinite(provisional),time:streetNow()});

export const oneWayMs=()=>timeline.delay;

// Rail schedules share the active session clock. A disconnected game keeps
// advancing locally from its current point instead of seeking back to spawn.
let railPeers=null;
export function shareRail(peers){railPeers=peers;}
export function railTime(){return railPeers ? streetNow()/1000 : null;}
export function railObservers(){return railPeers;}
