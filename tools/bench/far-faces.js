// Page body for tools/build/enginebench.mjs eval --file tools/bench/far-faces.js
// Compare the same instant and camera, including a high view and a return to street level.
const { renderer, camera, scene, world } = game;
const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
const a = new Uint8Array(w * h * 4), b = a.slice(), results = [];
// The shadow cache advances a slice and the prop LOD scheduler advances
// a quarter on each render. Isolate the distant buildings to avoid both.
const original = renderer.renderBufferDirect;
let indices = 0;
function farOnly(cam, sc, geo, mat, object, group) {
  if (cam !== camera || !object.name.startsWith('farcity_')) return;
  const runs = object.userData.leanRuns;
  if (runs?.frame >= 0 && !game.lean.wholeParts) {
    for (let i = 0; i < runs.n; i++) indices += runs.counts[i];
  } else indices += geo.drawRange.count;
  original.call(this, cam, sc, geo, mat, object, group);
}
function draw(buffer, whole) {
  indices = 0;
  world.wholeFarCity = whole;
  renderer.render(scene, camera);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
  return indices / 3;
}
for (let i = 0; i < 16; i++) {
  await new Promise(requestAnimationFrame);
  const pos = camera.position.clone(), rotation = camera.quaternion.clone(), stamp = performance.now();
  performance.now = () => stamp;
  const shadows = renderer.shadowMap.autoUpdate;
  try {
    renderer.shadowMap.autoUpdate = false;
    renderer.renderBufferDirect = farOnly;
    camera.rotateOnWorldAxis(camera.up, i * Math.PI / 4);
    if (i >= 8) { camera.position.y += 130; camera.rotateX(-0.25); }
    camera.updateMatrixWorld();
    draw(a, false);
    const reduced = draw(a, false), full = draw(b, true);
    let changed = 0, max = 0;
    for (let j = 0; j < a.length; j++) {
      const difference = Math.abs(a[j] - b[j]);
      if (difference) { changed++; max = Math.max(max, difference); }
    }
    results.push([full - reduced, changed, max]);
  } finally {
    renderer.renderBufferDirect = original;
    renderer.shadowMap.autoUpdate = shadows;
    delete performance.now;
    world.wholeFarCity = false;
    camera.position.copy(pos); camera.quaternion.copy(rotation); camera.updateMatrixWorld();
  }
}
const error = gl.getError();
if (error || results.some(([saved, diff]) => saved < 0 || diff)) throw Error(JSON.stringify({ error, results }));
return { views: results.length, saved: results.map(r => r[0]) };
