// Each ring carries count, roof, linear colour, hall flag, then x/z/ground
// triples in doubles. Preserve the order and precision of the live terrain
// samples until the final Float32 attribute writes.
export function* extrudeWalls({data, corners}, sliceOver) {
  const wp = new Float32Array(corners * 12), wn = new Float32Array(corners * 12);
  const wc = new Float32Array(corners * 12), wu = new Float32Array(corners * 8);
  const wi = new (corners * 4 < 65536 ? Uint16Array : Uint32Array)(corners * 6);
  let wv = 0, nwi = 0;
  for (let k = 0; k < data.length;) {
    const count = data[k++], roof = data[k++], cr = data[k++], cg = data[k++], cb = data[k++], hall = data[k++];
    let acc = 0;
    for (let i = 0; i < count; i++) {
      if (!(i & 255) && sliceOver()) yield;
      const a = k + i * 3, b = i + 1 === count ? k : a + 3;
      const dx = data[b] - data[a], dz = data[b+1] - data[a+1], len = Math.hypot(dx, dz);
      if (len < 0.3) continue;
      const nx = dz / len, nz = -dx / len, ya = data[a+2] - 0.6, yb = data[b+2] - 0.6, base = Math.min(ya, yb);
      const u0 = acc / 7.2, u1 = (acc + len) / 7.2, v0a = (ya - base) / 6.6, v0b = (yb - base) / 6.6, vt = (roof - base) / 6.6;
      const o3 = wv * 3, o2 = wv * 2;
      wp[o3] = data[a]; wp[o3 + 1] = ya; wp[o3 + 2] = data[a+1]; wp[o3 + 3] = data[b]; wp[o3 + 4] = yb; wp[o3 + 5] = data[b+1]; wp[o3 + 6] = data[b]; wp[o3 + 7] = roof; wp[o3 + 8] = data[b+1]; wp[o3 + 9] = data[a]; wp[o3 + 10] = roof; wp[o3 + 11] = data[a+1];
      for (let q = 0; q < 4; q++) { const o = o3 + q * 3; wn[o] = nx; wn[o + 1] = 0; wn[o + 2] = nz; wc[o] = cr; wc[o + 1] = cg; wc[o + 2] = cb; }
      wu[o2] = u0; wu[o2 + 1] = v0a; wu[o2 + 2] = u1; wu[o2 + 3] = v0b; wu[o2 + 4] = u1; wu[o2 + 5] = vt; wu[o2 + 6] = u0; wu[o2 + 7] = vt;
      if (hall) industrialUV(wu, o2, len);
      wi[nwi++] = wv; wi[nwi++] = wv + 2; wi[nwi++] = wv + 1; wi[nwi++] = wv; wi[nwi++] = wv + 3; wi[nwi++] = wv + 2; wv += 4;
      acc += len;
    }
    k += count * 3;
  }
  yield* hideCoveredWalls(wp, wi, wv, wu, sliceOver);
  const index = wi.BYTES_PER_ELEMENT === 4 && wv < 65536 ? new Uint16Array(wi.subarray(0, nwi)) : wi.subarray(0, nwi);
  return {position: wp.subarray(0, wv * 3), normal: wn.subarray(0, wv * 3),
    color: wc.subarray(0, wv * 3), uv: wu.subarray(0, wv * 2), index};
}

export function lowWallsTask(payload) {
  const value = extrudeWalls(payload, () => false).next().value;
  return { value, transfer: Object.values(value).map(a => a.buffer) };
}

// Crop the existing repeating 128 px distant wall across its wrap seam.
// At the bottom we see the head of one group of windows as loading doors,
// in the middle the plain spandrel and at the eaves a thin strip of glass.
// No new texture, program, vertices or changes to residential sampling.
export function industrialUV(uv, i, length) {
  const u = Math.max(1, Math.round(length / 9)) * .5;
  uv[i] = uv[i+6] = 0;
  uv[i+2] = uv[i+4] = u;
  uv[i+1] = uv[i+3] = .81;
  uv[i+5] = uv[i+7] = 1.135;
}

// Overlapping footprints in the map data put two walls in the same plane facing the same way, and the pair flickers. A wall that lies wholly
// inside another one of the same plane (along it and in height) can never be seen: its two triangles are folded away. Partial overlaps stay.
function* hideCoveredWalls(wp, wi, nv, wu, sliceOver) {
  const planes = new Map();
  for (let v = 0; v < nv; v += 4) {
    if ((v & 1023) === 0 && sliceOver()) yield;   // every 256 quads on a dense tile
    const o = v * 3, ax = wp[o], az = wp[o + 2], bx = wp[o + 3], bz = wp[o + 5], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    const nx = dz / len, nz = -dx / len, u0 = -nz * ax + nx * az, u1 = -nz * bx + nx * bz;
    const k = Math.round(Math.atan2(nz, nx) * 200) * 1e7 + Math.round((nx * ax + nz * az) * 20);   // ~0.3 degrees, 5 cm (a number: no string per wall)
    const w = [Math.min(u0, u1), Math.max(u0, u1), Math.min(wp[o + 1], wp[o + 4]), wp[o + 7], v];
    const L = planes.get(k); if (L) L.push(w); else planes.set(k, [w]);
  }
  const e = 0.05, eb = 0.7;   // eb: the foot of a wall is 0.6 m under the ground, a lower foot is never seen
  let groups = 0;
  for (const L of planes.values()) {
    if ((++groups & 255) === 0 && sliceOver()) yield;
    if (L.length < 2) continue;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (a[4] < 0) continue;
      for (let j = 0; j < L.length; j++) { const b = L[j]; if (i === j || b[4] < 0) continue;
        if (a[0] >= b[0] - e && a[1] <= b[1] + e && a[2] >= b[2] - eb && a[3] <= b[3] + e && (j > i || a[0] > b[0] + e || a[1] < b[1] - e || a[2] > b[2] + e || a[3] < b[3] - e)) {   // a inside b (of two equal ones, the later goes)
          const t = (a[4] / 4) * 6; for (let q = 0; q < 6; q++) wi[t + q] = a[4];   // every wall writes 4 corners and 6 indices, in step
          a[4] = -1; break;
        }
        // b covers one end of a, over a's whole height: a is cut back to where b ends
        if (a[2] >= b[2] - eb && a[3] <= b[3] + e && b[0] < a[1] - e && b[1] > a[0] + e && (b[0] <= a[0] + e) !== (b[1] >= a[1] - e)) {
          const cut = b[0] <= a[0] + e ? b[1] : b[0];
          trimWall(wp, wu, a[4], cut, b[0] <= a[0] + e);
          if (b[0] <= a[0] + e) a[0] = cut; else a[1] = cut;
        } } }
  }
}
// Moves one end of wall v (4 corners: a low, b low, b top, a top) to the point `cut` along its line; `low`: the end with the smaller coordinate.
function trimWall(wp, wu, v, cut, low) {
  const o = v * 3, ax = wp[o], az = wp[o + 2], bx = wp[o + 3], bz = wp[o + 5], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  const nx = dz / len, nz = -dx / len, ua = -nz * ax + nx * az, ub = -nz * bx + nx * bz, t = (cut - ua) / (ub - ua);
  const moveA = (ua < ub) === low;   // the end to move is a when a is on the cut side
  const px = ax + dx * t, pz = az + dz * t, py = wp[o + 1] + (wp[o + 4] - wp[o + 1]) * t, uu = wu[v * 2] + (wu[v * 2 + 2] - wu[v * 2]) * t, vv = wu[v * 2 + 1] + (wu[v * 2 + 3] - wu[v * 2 + 1]) * t;
  const [lo, hi] = moveA ? [0, 3] : [1, 2];   // the low and top corners of that end
  wp[o + lo * 3] = px; wp[o + lo * 3 + 1] = py; wp[o + lo * 3 + 2] = pz; wp[o + hi * 3] = px; wp[o + hi * 3 + 2] = pz;
  wu[v * 2 + lo * 2] = uu; wu[v * 2 + lo * 2 + 1] = vv; wu[v * 2 + hi * 2] = uu;
}
