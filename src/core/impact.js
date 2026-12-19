// Closing speeds in m/s. Low speed bumps use the normal contact solver.
// The arc opens up at speed, with a cap even for a nitro head-on.
export const CAR_LAUNCH = 7;
export const WALKER_KNOCK = 3.1;
export const liftCar = speed => Math.min(10.5, 1.2 + speed * .44);
export const throwCar = speed => Math.min(24, speed * 1.08);
export const spinCar = vy => Math.min(1, .2 + vy * .07);
export const liftWalker = speed => Math.min(10.75, 2.65 + speed * .4);
export const carryWalker = speed => Math.min(.75, 17 / Math.max(1, speed));
// Turn onto one side, adding one or two somersaults only with enough airtime.
// Use the same angle for root motion and loose joints during network replays.
export const tumbleAngle = duration => Math.PI * (duration < 1.08 ? .5 : duration < 1.65 ? 2.5 : 4.5);
