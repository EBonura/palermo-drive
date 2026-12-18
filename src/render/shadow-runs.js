// Depth draws consume these ranges immediately. Keep the main camera's
// selection intact, even for a caster that is completely behind the player.
const scratch = { n: 0, firsts: new Int32Array(0), counts: new Int32Array(0) };

export function shadowRuns(boxes, runs, planes) {
  const parts = boxes.length / 6;
  if (scratch.firsts.length < parts) {
    scratch.firsts = new Int32Array(parts);
    scratch.counts = new Int32Array(parts);
    scratch.byteOffsets = null;
  }
  const { firsts, counts } = scratch;
  let n = 0, end = 0;
  partsLoop: for (let p = 0, q = 0; p < parts; p++, q += 6) {
    // Reject only if even the most inward corner is outside one plane.
    // Allow for float rounding in the world bounds and the GPU transform.
    for (let i = 0; i < 6; i++) {
      const plane = planes[i], v = plane.normal;
      const x = boxes[q + (v.x < 0 ? 0 : 2)];
      const y = boxes[q + (v.y < 0 ? 5 : 4)];
      const z = boxes[q + (v.z < 0 ? 1 : 3)];
      if (v.x*x + v.y*y + v.z*z + plane.constant < -.05) continue partsLoop;
    }
    const start = runs.start[p];
    // Bridge small gaps to avoid paying for another draw on 16-bit meshes.
    if (!n || start - end > 900) firsts[n++] = start;
    end = start + runs.count[p];
    counts[n - 1] = end - firsts[n - 1];
  }
  scratch.n = n;
  return scratch;
}
