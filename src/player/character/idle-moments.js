// Nobody stands to attention on a street corner. After a few seconds on the spot
// the driver looks about, stretches, puts his hands on his hips, checks the time
// or asks the world what it wants. Laid over the breathing loop, legs untouched.
const { sin, max, min, PI } = Math;
const ease = x => { x = max(0, min(1, x)); return x * x * (3 - 2 * x); };
const WAIT = 5, GAP = 4.5;
// seconds, then the pose over u 0..1: [chest xyz, head xyz, right arm xyz, right elbow xyz, left arm xyz, left elbow xyz]
const moments = [
  [4.2, u => { const s = sin(u * 2 * PI); return [[.02, .2 * s, 0], [-.03, .62 * s, 0]]; }],
  [4.6, u => [[.03, .05 * sin(u * 9), .03], [.02, .16 * sin(u * 5), 0], [.32, 0, -.72], [-1.35, 0, 1.3], [.32, 0, .72], [-1.35, 0, -1.3]]],
  [3.4, () => [[.04, .1, 0], [.32, .22, 0], [-.06, 0, -.17], [-.13, 0, 0], [-.55, 0, -.12], [-1.25, 0, -.85]]],
  [3.2, u => { const k = sin(u * PI); return [[-.13 * k, 0, 0], [-.3 * k, 0, 0], [-2.5 * k, 0, -.35], [-.5, 0, .3], [-2.5 * k, 0, .35], [-.5, 0, -.3]]; }],
  [2.8, u => { const k = .32 * sin(u * 18); return [[.05, 0, 0], [.06 * sin(u * 18), .06, .05], [-.62, 0, .18], [-1.35 + k, 0, .35], [-.06, 0, .17], [-.13, 0, 0]]; }],
];
const JOINTS = [1, 2, 3, 4, 8, 9];
export const IDLE_CYCLE = moments.length;
// Which moment is on after `still` seconds on the spot, or null between two of them.
export function momentAt(still) {
  let t = still - WAIT;
  if (!(t >= 0)) return null;
  const lap = moments.reduce((sum, m) => sum + m[0] + GAP, 0);
  t %= lap;
  for (let i = 0; i < moments.length; i++) {
    if (t < moments[i][0]) return { index: i, u: t / moments[i][0], weight: ease(min(t, moments[i][0] - t) / .45) };
    t -= moments[i][0] + GAP;
    if (t < 0) return null;
  }
  return null;
}
export function poseIdle(bones, still, target) {
  const now = momentAt(still);
  if (!now) return false;
  const pose = moments[now.index][1](now.u);
  for (let i = 0; i < pose.length; i++) {
    target.rotation.set(...pose[i], 'YXZ');
    bones[JOINTS[i]].quaternion.slerp(target.quaternion, now.weight);
  }
  return true;
}
