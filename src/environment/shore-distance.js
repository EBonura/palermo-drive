// Distances in the mask are in cells. Only the nearest pixel of the
// opposite colour matters, so both colours can share one vertical pass.
export function scratchFor(w, h) {
  return { uniform: 0, vertical: new Float32Array(w * h), sites: new Int32Array(w),
    costs: new Float64Array(w), starts: new Float64Array(w) };
}

// Lower envelope of squared distance parabolas for one colour in one row.
// A solid run has zero cost along its whole length. Only its two ends
// can be nearest to a pixel outside it, and we only query outside it.
function row(land, base, w, colour, maxD, scale, radius2, out, scratch) {
  const { vertical, sites, costs, starts } = scratch;
  let last = -1;
  for (let x = 0; x < w; x++) {
    const i = base + x;
    let cost = 0;
    if (land[i] === colour) {
      if (x && x + 1 < w && land[i - 1] === colour && land[i + 1] === colour) continue;
    } else {
      cost = vertical[i];
      if (cost > radius2) continue;
    }
    const intercept = cost + x * x;
    let start = -Infinity;
    while (last >= 0) {
      const p = sites[last];
      start = (intercept - (costs[last] + p * p)) / (2 * (x - p));
      if (start > starts[last]) break;
      last--;
    }
    last++;
    sites[last] = x; costs[last] = cost; starts[last] = start;
  }
  const sign = colour ? 1 : -1;
  let k = 0;
  for (let x = 0; x < w; x++) {
    if (land[base + x] === colour) continue;
    if (last < 0) { out[base + x] = sign * maxD; continue; }
    while (k < last && starts[k + 1] < x) k++;
    const dx = x - sites[k];
    // Keep the original Float32 rounding before converting to metres.
    const distance = Math.fround(Math.sqrt(dx * dx + costs[k]));
    out[base + x] = sign * Math.min(maxD, (distance - 0.5) * scale);
  }
}

// Signed metres from the shoreline, positive over water. Yield between
// strips so the previous field stays usable throughout a moving rebuild.
export function* signedDistanceGen({ w, h, land, k }, maxD, out, scratch) {
  const n = w * h, scale = 1 / k, radius2 = Math.ceil(maxD * k + 0.5) ** 2;
  const vertical = scratch.vertical;
  scratch.uniform = 0;
  if (land.subarray(0, n).indexOf(1 - land[0]) < 0) {
    scratch.uniform = land[0] ? -maxD : maxD;
    out.fill(scratch.uniform, 0, n);
    return out;
  }
  for (let x = 0; x < w; x++) {
    let start = 0;
    while (start < h) {
      const colour = land[start * w + x];
      let end = start + 1;
      while (end < h && land[end * w + x] === colour) end++;
      // The first opposite pixel above or below this run, if present.
      for (let y = start; y < end; y++) {
        const d = Math.min(start ? y - start + 1 : Infinity, end < h ? end - y : Infinity);
        vertical[y * w + x] = d * d;
      }
      start = end;
    }
    if ((x & 31) === 31) yield;
  }
  for (let y = 0; y < h; y++) {
    row(land, y * w, w, 0, maxD, scale, radius2, out, scratch);
    row(land, y * w, w, 1, maxD, scale, radius2, out, scratch);
    if ((y & 15) === 15) yield;
  }
  return out;
}
