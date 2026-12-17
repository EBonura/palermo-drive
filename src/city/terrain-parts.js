// Dense 500 m grids use 50 m cells. Other grids use five 100 m cells per
// axis. The two outer skirts at +500 belong to extra cells. As in
// engine-lean's subBoxes, use the centroid and keep source order per cell.
const layouts = new Map();
function layout(n, pos, idx) {
  const side = n === 201 ? 11 : 6; // include the two outer skirts
  const divisor = 3 * 500 / (side - 1);
  const ids = new Uint8Array(side * side), sizes = new Int32Array(side * side);
  const parts = new Uint8Array(idx.length / 3);
  let used = 0;
  // Keep each eight-box rejection group local. Walk two rows at a
  // time, reversing every second pair so a run can cross the seam.
  // Edge skirts are still appended in source order.
  if (n === 201) {
    for (let z = 0; z < 10; z += 2) for (let i = 0; i < 10; i++) {
      const x = z & 2 ? 9 - i : i;
      const key = x * side + z;
      ids[key + (i & 1)] = ++used;
      ids[key + 1 - (i & 1)] = ++used;
    }
  }
  const x0 = pos[0], z0 = pos[2];
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i]*3, b = idx[i+1]*3, c = idx[i+2]*3;
    const x = Math.floor((pos[a] + pos[b] + pos[c] - 3*x0) / divisor);
    const z = Math.floor((pos[a+2] + pos[b+2] + pos[c+2] - 3*z0) / divisor);
    const key = x * side + z;
    if (!ids[key]) ids[key] = ++used;
    const part = ids[key] - 1;
    parts[i/3] = part;
    sizes[part] += 3;
  }
  const start = new Int32Array(used), count = sizes.slice(0, used);
  for (let i = 1; i < used; i++) start[i] = start[i-1] + count[i-1];
  const put = start.slice(), sorted = new idx.constructor(idx.length);
  for (let i = 0; i < idx.length; i += 3) {
    const part = parts[i/3], j = put[part];
    sorted[j] = idx[i]; sorted[j+1] = idx[i+1]; sorted[j+2] = idx[i+2];
    put[part] += 3;
  }
  // A grid vertex occurs in up to six triangle corners. Build one
  // compact list per cell, keeping shared edges in both neighbours.
  // Reuse the temporary input index and the write cursors as scratch.
  const seen = new Uint8Array(pos.length / 3);
  let next = 0;
  for (let i = 0; i < used; i++) {
    for (let j = start[i]; j < put[i]; j++) {
      const vertex = sorted[j];
      if (seen[vertex] === i + 1) continue;
      seen[vertex] = i + 1;
      idx[next++] = vertex;
    }
    put[i] = next;
  }
  return { start, count, idx: sorted, vertices: idx.slice(0, next), ends: put };
}

export function gridParts(n, pos, makeIndex) {
  let template = layouts.get(n);
  if (!template) layouts.set(n, template = layout(n, pos, makeIndex()));
  // Transfer only independent buffers. Heights and origins vary by tile.
  const start = template.start.slice(), count = template.count.slice(), idx = template.idx.slice();
  const boxes = new Float32Array(start.length * 6);
  const { vertices, ends } = template;
  let j = 0;
  for (let i = 0; i < start.length; i++) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, top = -Infinity, bottom = Infinity;
    const end = ends[i];
    for (; j < end; j++) {
      const k = vertices[j] * 3, x = pos[k], y = pos[k+1], z = pos[k+2];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
      if (y > top) top = y;
      if (y < bottom) bottom = y;
    }
    const k = i * 6;
    boxes[k] = x0; boxes[k+1] = z0; boxes[k+2] = x1;
    boxes[k+3] = z1; boxes[k+4] = top; boxes[k+5] = bottom;
  }
  return { idx, start, count, boxes };
}
