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
