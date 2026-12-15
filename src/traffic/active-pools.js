// Many model / LOD combinations, at most one batch per visible vehicle.
// Reset only last frame's occupied pools. Keep the list storage through
// empty frames, shared levels and camera cuts. The scene owns the meshes.
export function activePools() {
  const active = [];
  let used = 0;
  function begin() {
    for (let i = 0; i < used; i++) active[i].count = 0;
    used = 0;
  }
  function reserve(mesh) {
    const slot = mesh.count++;
    if (slot === 0) active[used++] = mesh;
    return slot;
  }
  // Three empties updateRanges after upload. Each dynamic attribute
  // owns one reusable range. Every active slot is rewritten each frame,
  // including after a skipped draw, so the current prefix supersedes it.
  function prefix(attr, count) {
    const range = attr.trafficRange || (attr.trafficRange = { start: 0, count: 0 });
    range.count = count * attr.itemSize;
    attr.updateRanges[0] = range;
    if (attr.updateRanges.length > 1) attr.updateRanges.length = 1;
    attr.needsUpdate = true;
  }
  function upload() {
    for (let i = 0; i < used; i++) {
      const m = active[i], motion = m.geometry.attributes.wheelMotion;
      prefix(m.instanceMatrix, m.count);
      if (motion) prefix(motion, m.count);
    }
  }
  return { begin, reserve, upload };
}
