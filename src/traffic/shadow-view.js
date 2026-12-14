// Project the shadow sweep onto each inward-facing plane normal once per
// camera. The maximum signed distance along a segment is at an endpoint.
export function shadowReach(planes, light, reach) {
  for (let i = 0; i < 6; i++) reach[i] = Math.max(0, -planes[i].normal.dot(light));
}

// 0 outside, 1 shadow only, 2 body. Keep the full sphere radius at both
// ends, including for an airborne vehicle. Mirrors bypass this test.
export function trafficView(planes, reach, x, y, z, radius, length) {
  let view = 2;
  for (let i = 0; i < 6; i++) {
    const p = planes[i], n = p.normal;
    const d = n.x * x + n.y * y + n.z * z + p.constant;
    if (d < -radius) {
      if (d + reach[i] * length < -radius - 1e-6) return 0;
      view = 1;
    }
  }
  return view;
}
