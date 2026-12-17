// Absolute crest at the point of contact, before camera or vehicle margins.
// A retaining wall may be low on one side and several metres high on the other.
export function setCrest(s, a, b, posts) {
  s.crest = a;
  s.rise = b - a;
  if (posts) s.posts = posts;
  // The chase camera and older queries expect a conservative upper bound.
  s.top = Math.max(a, b, posts?.a ?? -Infinity, posts?.b ?? -Infinity) + 1.5;
}

// Constant sections cost one number. Variable sections store a maximum for
// the broad phase followed by equal-width samples, in centimetres above
// the terrain chord. No mesh reads, profile scans or allocations at load.
export function setLandmarkCrest(s, profile, a, b) {
  if (typeof profile === 'number') {
    setCrest(s,a + profile*.01,b + profile*.01);
  } else {
    setCrest(s,a,b);
    s.profile = profile;
    s.top += profile[0]*.01;
  }
}

export function crestAt(s, x, z) {
  const dx = s[2] - s[0], dz = s[3] - s[1];
  const t = Math.max(0, Math.min(1, ((x-s[0])*dx + (z-s[1])*dz) / (dx*dx + dz*dz || 1)));
  let y = s.crest + t * s.rise;
  const heights = s.profile;
  if (heights) {
    const n = heights.length-1;
    return y + heights[Math.min(n,1+Math.floor(t*n))]*.01;
  }
  const p = s.posts;
  if (p) {
    if (t <= p.span) y = Math.max(y, p.a);
    if (1-t <= p.span) y = Math.max(y, p.b);
  }
  return y;
}

export function clearsOnFoot(s, x, z, floor, jump) {
  if (s.crest === undefined) return !!s.h && jump > s.h + .03;
  return floor + jump > crestAt(s,x,z) + .03;
}

export function clearsVehicle(s, x, z, y, groundY) {
  if (s.crest !== undefined) return y > crestAt(s,x,z) + .03;
  // Keep the original landing allowance for roofs and untagged structures.
  return y > (s.top ?? groundY((s[0]+s[2])*.5, (s[1]+s[3])*.5) + 4) - 1.2;
}

// Sample at tile activation, once the terrain used by the model is available.
// School bays sit at the mean elevation. Villa bays use the lower footing.
export function setRailCrest(s, groundY) {
  const p = s.railFoot || s;
  const a = groundY(p[0], p[1]), b = groundY(p[2], p[3]);
  const y = (s.railFoot ? Math.min(a, b) : (a + b) / 2) + s.railHeight;
  const post = y + (s.endRise || 0);
  setCrest(s, y, y, s.endRise ? { span: .08, a: post, b: post } : undefined);
}
