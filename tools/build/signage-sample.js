// Browser function body for enginebench.mjs eval. Sample normal gameplay and
// the resources actually submitted to the renderer from a fixed scene.
const g = window.game;
const frames = [], tasks = [];
const observer = new PerformanceObserver(list => {
  for (const entry of list.getEntries()) tasks.push(entry.duration);
});
if (PerformanceObserver.supportedEntryTypes.includes('longtask')) observer.observe({ type: 'longtask' });
await new Promise(resolve => {
  let previous;
  const sample = now => {
    if (previous !== undefined) frames.push(now - previous);
    previous = now;
    if (frames.length < 180) requestAnimationFrame(sample);
    else resolve();
  };
  requestAnimationFrame(sample);
});
observer.disconnect();
const elapsed = frames.reduce((sum, duration) => sum + duration, 0);
frames.sort((a, b) => a - b);
const percentile = value => +frames[Math.ceil(frames.length * value) - 1].toFixed(2);
const materials = new Set();
let meshes = 0, parkingMeshes = 0;
g.scene.traverseVisible(node => {
  if (!node.isMesh) return;
  meshes++;
  if (node.name.startsWith('signage-parking-')) parkingMeshes++;
  for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
});
const { render, memory } = g.renderer.info;
return {
  fps: +(frames.length * 1000 / elapsed).toFixed(1), frameMs: [percentile(0.5), percentile(0.95), percentile(0.99)],
  calls: render.calls, triangles: render.triangles, meshes, materials: materials.size,
  geometries: memory.geometries, textures: memory.textures, parkingMeshes,
  jsHeapMiB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576),
  parkedInBays: [...(window.__props?.jobs.values() || [])]
    .reduce((sum, job) => sum + (job.stats?.cars_signage_bays || 0), 0),
  longTasks: tasks.length, longestTaskMs: Math.max(0, ...tasks),
  tile: g.world.stats(), signs: g.signage?.stats() ?? null,
};
