// Closed, piecewise timed routes. Compiled once per loaded path, shared by
// its users. A repeated waypoint with a positive duration is a scheduled stop.
// No simulation history or random stream to replay after joining or resuming.
export function timeline(xz, durations) {
  const n = durations.length;
  if (n < 2 || xz.length !== n * 2 || !xz.every(Number.isFinite)) throw Error('Bad street path');
  const ends = new Float64Array(n), heading = new Float32Array(n), speed = new Float32Array(n);
  let period = 0, moving = -1;
  for (let i = 0; i < n; i++) {
    const ms = durations[i], j = (i + 1) % n;
    if (!Number.isSafeInteger(ms) || ms < 1) throw Error('Bad street duration');
    ends[i] = period += ms;
    const dx = xz[2*j] - xz[2*i], dz = xz[2*j+1] - xz[2*i+1];
    speed[i] = 1000 * Math.hypot(dx,dz) / ms;
    if (speed[i]) { moving = i; heading[i] = Math.atan2(dx,dz); }
  }
  if (moving < 0) throw Error('Stationary path');
  for (let i=0; i<n; i++) {
    if (speed[i]) moving=i;
    else heading[i]=heading[moving];
  }
  return {xz, ends, heading, speed, period};
}

// Caller owns the output. Use the same instant for all actors in a frame.
export function sampleStreet(path, phaseMs, nowMs, out) {
  const {xz,ends,heading,speed,period} = path;
  let t = (nowMs + phaseMs) % period;
  if (t < 0) t += period;
  let i=0, r=ends.length-1;
  while (i<r) {
    const mid=(i+r)>>>1;
    if (t<ends[mid]) r=mid;
    else i=mid+1;
  }
  const start=i ? ends[i-1] : 0, f=(t-start)/(ends[i]-start);
  const a=i*2, b=a+2===xz.length ? 0 : a+2;
  out.x=xz[a]+f*(xz[b]-xz[a]);
  out.z=xz[a+1]+f*(xz[b+1]-xz[a+1]);
  out.h=heading[i]; out.v=speed[i];
  return out;
}
