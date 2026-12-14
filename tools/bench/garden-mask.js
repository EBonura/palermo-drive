// node tools/perf/gpucost.mjs eval --js tools/bench/garden-mask.js --spots qc
// Separate module state keeps the test mask independent of the live tiles.
const { gardenDraw, gardenPatch, gardenTile } = await import(location.origin + '/src/city/gardens.js?test');
const manifest = await (await fetch('/world/manifest.json')).json();
const ids = Object.keys(manifest.tiles).filter(id => {
  const [i, j] = id.split('_').map(Number);
  return gardenTile(i, j, manifest.T);
});
const data = await Promise.all(ids.map(async id => (await (await fetch('/world/tiles/' + id + '.json')).json()).streets));
const mat = new THREE.MeshStandardMaterial(), sh = { uniforms: {}, vertexShader: '', fragmentShader: '' };
gardenPatch(mat, null);
mat.onBeforeCompile(sh);
if (sh.uniforms.gMask.value) throw Error('Unexpected texture before first garden tile');
gardenDraw({}, R);
const tex = sh.uniforms.gMask.value, { width, height } = tex.image;
R.initTexture(tex);
const fb = gl.createFramebuffer(), saved = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
const full = new Uint8Array(width * height * 4), part = new Uint8Array(full.length);
function read(pixels) {
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.properties.get(tex).__webglTexture, 0);
  if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incomplete garden target');
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, saved);
  if (gl.getError() !== gl.NO_ERROR) throw Error('Garden mask GL error');
}
const copy = R.copyTextureToTexture;
let updates = 0, bytes = 0, max = 0, changed = 0;
R.copyTextureToTexture = function (src, dst, box, ...args) {
  if (dst === tex) {
    const area = (box.max.x - box.min.x) * (box.max.y - box.min.y);
    updates++; bytes += area; max = Math.max(max, area);
  }
  return copy.call(this, src, dst, box, ...args);
};
try {
  for (const streets of data) {
    if (!streets) continue;
    gardenDraw(streets, R);
    read(part);
    tex.needsUpdate = true;
    R.initTexture(tex);
    read(full);
    for (let i = 0; i < full.length; i += 4) if (part[i] !== full[i]) changed++;
  }
  if (!updates || max >= width*height || changed) throw Error('Garden upload mismatch ' + JSON.stringify({ updates, max, changed }));
  return { tiles: ids.length, updates, bytes, max, original: updates * width * height, changed };
} finally {
  R.copyTextureToTexture = copy;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, saved);
  gl.deleteFramebuffer(fb);
  tex.dispose();
  mat.dispose();
}
