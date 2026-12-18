// Each pose occupies three 64 px cells. Canvas copies the pixels during
// putImageData, so the compositor's clamped buffers need no staging copy.
const directions = ['front', 'left', 'back'];
export function putDriverPose(g, pose, slot) {
  for (let i = 0; i < directions.length; i++) {
    const f = pose?.[directions[i]];
    if (!f) continue;
    const bytes = f instanceof Uint8ClampedArray ? f : new Uint8ClampedArray(f);
    g.putImageData(new ImageData(bytes, 64, 64), (3 * slot + i) * 64, 0);
  }
}

export function putDriverWalk(g, idle, walk) {
  putDriverPose(g, idle, 0);
  for (let phase = 0; phase < 4; phase++) putDriverPose(g, walk?.[phase], phase + 1);
}

// Shared by duel rivals and street observers. A negative side cell means
// mirror the sheet's left-facing pose. No per-frame allocation.
export function driverFacing(bearing, heading) {
  const delta = bearing - heading;
  const rel = Math.atan2(Math.sin(delta), Math.cos(delta));
  if (Math.abs(rel) < Math.PI / 4) return 0;
  if (Math.abs(rel) > Math.PI * 3 / 4) return 2;
  return rel < 0 ? -1 : 1;
}
