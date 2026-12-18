// Where a car is dt seconds after the state s { x, z, th, v, k, a }: along an arc of curvature k (1/m, the heading turns by k per metre driven), the speed changing by a (m/s2)
// and stopping at 0 rather than going backwards. Shared by the sender (src/online/online.js, which sends a new state when its car is no longer where this puts it) and the
// receiver (src/online/remotes.js, which draws the car along it past the latest state): both must run the same function.
export function predict(s, dt) {
  let v = s.v, d;
  const a = v ? s.a || 0 : 0, stop = a * v < 0 ? -v / a : Infinity, t = Math.min(dt, stop);
  d = v * t + 0.5 * a * t * t; v += a * t;
  const k = s.k || 0, th1 = s.th + k * d;
  if (Math.abs(k * d) < 1e-4) return { x: s.x + Math.sin(s.th) * d, z: s.z + Math.cos(s.th) * d, th: th1, v };
  return { x: s.x + (Math.cos(s.th) - Math.cos(th1)) / k, z: s.z + (Math.sin(th1) - Math.sin(s.th)) / k, th: th1, v };
}

// A vehicle can travel faster or slower along its path than the physics
// speedometer reports (e.g. assisted corners). Measure distance over a
// window so the fixed physics step doesn't become acceleration jitter.
// Only correct persistent disagreement. Discard jumps and direction changes.
export function trackMotion(s, now, x, z, th, speed, free = true) {
  const elapsed = now - s.t, dt = elapsed * .001;
  if (dt > 0 && dt < .5) {
    const f = Math.min(1, dt / .08);
    const dh = th - s.th;
    s.w += ((dh - 2*Math.PI*Math.round(dh/(2*Math.PI))) / dt - s.w) * f;
    s.a += ((speed - s.speed) / dt - s.a) * f;
    if (!speed) s.a = 0;
  } else {
    s.w = s.a = 0;
  }
  const dx=x-s.x, dz=z-s.z;
  if (free && Math.abs(s.a)<1 && dt>0 && dt<.15 && Math.abs(speed)>3 && speed*s.speed>0 &&
      dx*dx+dz*dz < (Math.abs(speed)*dt*1.6+1)**2) {
    const distance=dx*Math.sin(th)+dz*Math.cos(th);
    s.sum += distance - .5*(speed+s.speed)*dt;
    s.window += dt;
    if (s.window>=.22) {
      const e = s.sum/s.window;
      const limit = Math.min(5, Math.abs(speed)*.4);
      s.bias = Math.abs(e) <= limit && Math.abs(e) > .7 && s.prev*e > 0
        ? Math.min(Math.abs(s.prev), Math.abs(e))*Math.sign(e) : 0;
      s.prev = Math.abs(e) <= limit ? e : 0;
      s.window = s.sum = 0;
    }
  } else s.prev=s.bias=s.sum=s.window=0;
  s.x=x; s.z=z; s.t=now; s.th=th; s.speed=speed;
  s.v=speed+s.bias;
}
