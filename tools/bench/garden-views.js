// node tools/perf/gpucost.mjs eval --js tools/bench/garden-views.js --spots foroBack,qc,mondello
// Restore the shared garden material on every streamed pavement for comparison.
const { raisedMaterial } = await import(location.origin + '/src/roads/streets.js');
const { gardenDraw } = await import(location.origin + '/src/city/gardens.js');
const garden = raisedMaterial(true), plain = raisedMaterial(false), swap = [];
gardenDraw({}, R);
S.traverse(o => { if (o.name === 'street_raised' && o.material === plain) swap.push(o); });
const camera = G.camera, original = camera.quaternion.clone();
const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
const before = new Uint8Array(w*h*4), after = new Uint8Array(before.length);
const clock = performance.now, t = clock.call(performance), draw = R.renderBufferDirect;
let changed = 0, max = 0, plainDraws = 0, gardenDraws = 0, checking = false;
try {
  performance.now = () => t;
  R.renderBufferDirect = function (cam, scene, geo, mat) {
    if (checking && cam === camera) {
      if (mat === plain) plainDraws++;
      if (mat === garden) gardenDraws++;
    }
    return draw.apply(this, arguments);
  };
  for (let i = 0; i < 8; i++) {
    camera.rotateY(Math.PI/4);
    for (let j = 0; j < 10; j++) R.render(S, camera);
    checking = true;
    R.render(S, camera);
    checking = false;
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, after);
    for (const o of swap) o.material = garden;
    R.render(S, camera);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, before);
    for (const o of swap) o.material = plain;
    for (let j = 0; j < after.length; j += 4) {
      const d = Math.max(Math.abs(before[j]-after[j]), Math.abs(before[j+1]-after[j+1]), Math.abs(before[j+2]-after[j+2]));
      if (d) changed++;
      max = Math.max(max, d);
    }
  }
  if (!plainDraws && !gardenDraws) throw Error('No pavement drawn');
  return { views: 8, plainDraws, gardenDraws, changed, max };
} finally {
  R.renderBufferDirect = draw;
  camera.quaternion.copy(original);
  for (const o of swap) o.material = plain;
  performance.now = clock;
}
