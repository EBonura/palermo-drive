// Keep recently unloaded landmarks warm for a U-turn. Visible tiles, both
// sides of a fade and unfinished paint jobs never compete for this budget.
export function landmarkMapCache(limit, evict, dormant = () => false) {
  const records = new Map(), idle = new Map();
  let bytes = 0;
  function retire(key, entry) {
    if (entry.users || idle.has(key)) return;
    if (!entry.ready) {
      // An unstarted map has no queued work and no useful pixels to cache.
      if (dormant(key)) {
        records.delete(key);
        evict(key);
      }
      return;
    }
    idle.set(key, entry);
    bytes += entry.bytes;
    while (bytes > limit && idle.size) {
      const [oldest, old] = idle.entries().next().value;
      idle.delete(oldest);
      records.delete(oldest);
      bytes -= old.bytes;
      evict(oldest);
    }
  }
  return {
    retain(key, geometry, width, height) {
      let entry = records.get(key);
      if (!entry) {
        // RGBA8 plus the mip chain. Used only to size the idle cache.
        entry = { bytes: Math.ceil(width * height * 4 * 4 / 3), users: 0, ready: false };
        records.set(key, entry);
      }
      if (idle.delete(key)) bytes -= entry.bytes;
      entry.users++;
      function release() {
        geometry.removeEventListener('dispose', release);
        entry.users--;
        retire(key, entry);
      }
      geometry.addEventListener('dispose', release);
    },
    painted(key) {
      const entry = records.get(key);
      entry.ready = true;
      retire(key, entry);
    },
  };
}
