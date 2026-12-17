// Body motion only. Neither spring travel nor the body lean changes the
// contact probes, which keeps the tyres planted on a slope or after a jump.
export function settleBody(car, tune, roll, pitch, dt) {
  // Long wheelbases settle more slowly. Semi-implicit damping stays stable
  // across the fixed step and the longer ticks used in replay tests.
  const frequency = tune.bike ? 17 : tune.L >= 4 ? 10 : 13;
  const stiffness = frequency * frequency * dt;
  const damping = 1 / (1 + 1.48 * frequency * dt);
  car.rollV = (car.rollV + (roll - car.roll) * stiffness) * damping;
  car.pitchV = (car.pitchV + (pitch - car.pitch) * stiffness) * damping;
  car.roll += car.rollV * dt;
  car.pitch += car.pitchV * dt;
}

// The tyres take the first impulse. Compress a few centimetres before
// rebounding. A shallow touchdown preserves speed, a hard one scrubs it
// progressively, avoiding a 30% speed cliff at 8 m/s.
export function touchDown(car, hit, water, ramp) {
  const shock = Math.min(1, Math.max(0, hit / 12));
  car.hopV = Math.max(-.95, Math.min(0, car.hopV) - shock * (water ? .45 : .95));
  car.pitchV -= Math.min(.45, Math.max(-.45, car.pitch * 2)) * shock;
  const loss = ramp ? Math.min(.20, Math.max(0, hit - 12) * .02)
                    : Math.min(.30, Math.max(0, hit - 8) * .04);
  car.vx *= 1 - loss;
  car.vz *= 1 - loss;
}
