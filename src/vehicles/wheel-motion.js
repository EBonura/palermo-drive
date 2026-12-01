const TAU = Math.PI * 2;

export function advanceWheelSpin(angle, distance, radius) {
  return (((angle || 0) + distance / radius + Math.PI) % TAU + TAU) % TAU - Math.PI;
}
