// Each baked cycle covers two beats. At the downbeats the weight is on
// opposite feet. Bake the same six samples per look, even for the far LOD.
export function dancePose(bones, t, index) {
  const [hips, chest, head] = bones;
  const style = index % 5, a = t * 2 * Math.PI;
  const side = Math.cos(a), turn = Math.sin(a);
  const low = (.5 + .5 * Math.cos(2 * a)) ** 2;
  const pump = 1 - low;
  const shift = side * (style === 3 ? .079 : .052);
  const bend = .42 + low * (style === 1 ? .56 : .39);
  // Split the knee angle according to thigh/shin lengths, keeping the
  // supporting sole level and undoing lateral hip movement at the ankle.
  const thigh = -Math.atan2(.399 * Math.sin(bend), .314 + .399 * Math.cos(bend));
  const leg = .314 * Math.cos(thigh) + .399 * Math.cos(thigh + bend);
  const lean = -Math.asin(shift / leg);
  hips.position.set(shift, .107 + leg * Math.cos(lean), 0);
  hips.rotation.set(0, .09 * turn, 0);
  chest.rotation.set(.02 + low * .16, -.34 * turn, -.14 * side);
  head.rotation.set(.14 * low - .12, .18 * turn, .08 * side);
  for (let j = 3; j <= 8; j += 5) {
    const sign = j === 3 ? -1 : 1;
    const tap = Math.max(0, -sign * side);
    bones[j+2].rotation.set(thigh - tap * .32, 0, lean);
    bones[j+3].rotation.set(bend + tap * .38, 0, 0);
    bones[j+4].rotation.set(-thigh - bend + .1 * tap, 0, -lean);
    const arm = bones[j], elbow = bones[j+1];
    const reach = sign * side;
    // Alternating fist pumps, low skank, one hand high, shoulder rolls,
    // then both hands over the head. Elbows stay bent through reversals.
    let up, out, fold;
    if (style === 0) {
      up = 1.51 + reach * .84; out = .28; fold = .93 - reach * .44;
    } else if (style === 1) {
      up = .36 + sign * turn * .51; out = .06; fold = 1.12 + .32 * reach;
    } else if (style === 2) {
      up = sign < 0 ? 2.41 + pump * .35 : .46 + .36 * turn;
      out = sign < 0 ? .15 + .37 * side : .03; fold = sign < 0 ? .42 : 1.25;
    } else if (style === 3) {
      up = .72 + reach * .39; out = .52 + .24 * pump; fold = .95 - .31 * reach;
    } else {
      up = 2.23 + .4 * pump; out = .1 + .24 * sign * turn; fold = .69 - .34 * pump;
    }
    arm.rotation.set(-up, 0, sign * out);
    elbow.rotation.set(-fold, 0, -sign * .16);
  }
}

// No frame counters, random draws or per-dancer allocations. The seed and
// the music clock are enough to reconstruct a step after joining mid-bar.
export function groove(c, beat, still, power) {
  const front = c.mode === 'front', edge = c.mode === 'idle';
  const local = beat - c.ph * (front ? .13 : .27);
  const step = Math.floor(local), fraction = local - step;
  const drop = (step & 31) >= 28;
  const rest = edge && !drop && ((step + c.off * 4) & 15) >= 4;
  c.phase = (local + (c.off & 1)) * .5;
  c.rest = still || rest;
  // One wave across the front, then alternating groups answer each other.
  const hop = !still && drop && !edge &&
    (front && (step & 3) === 0 || ((step + c.off) & 3) === 2);
  const air = hop ? Math.max(0, 1 - ((fraction - .46) / .39) ** 2) : 0;
  c.lift = air * power * (front ? .21 + .10 * c.ph : .13);
}
