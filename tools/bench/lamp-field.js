// node tools/perf/gpucost.mjs eval --time 22 --js tools/bench/lamp-field.js --spots qc
// Inject fresh lamp groups into a disposable scene. Compare the resulting
// GPU texture byte-for-byte with a complete upload of the backing canvas.
const copy = R.copyTextureToTexture, old = S.userData.lampPts;
let field, region;
R.copyTextureToTexture = function (src, dst, box, ...rest) {
  if (dst.isCanvasTexture && box) {
    field = dst;
    const { x, y } = rest[0];
    region = [x, y, x + box.max.x - box.min.x, y + box.max.y - box.min.y];
  }
  return copy.call(this, src, dst, box, ...rest);
};
function read() {
  const { width, height } = field.image;
  const prev = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
  const fb = gl.createFramebuffer(), out = new Uint8Array(width * height * 4);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
  try {
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, R.properties.get(field).__webglTexture, 0);
    if (gl.checkFramebufferStatus(gl.READ_FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Missing lamp texture');
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
    if (gl.getError() !== gl.NO_ERROR) throw Error('Lamp texture GL error');
    return out;
  } finally {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, prev);
    gl.deleteFramebuffer(fb);
  }
}
try {
  const result = [];
  for (const coords of [[31.37, 0, 41.28, 5], [-102.17, 0, 56.75, 5, 3.51, 0, 63.37, 6], [-533.3, 0, -270.5, 5, 580.8, 0, 325.7, 6], [207.43, 0, -183.16, 5]]) {
    region = null;
    S.userData.lampPts = Float32Array.from(coords);
    dispatchEvent(new Event('pd-lamps-changed'));
    G.dayNight.update(1.6);
    if (!region) throw Error('Expected incremental lighting update');
    const partial = read();
    field.needsUpdate = true;
    R.initTexture(field);
    const full = read();
    let changed = 0;
    for (let i = 0; i < full.length; i++) if (partial[i] !== full[i]) changed++;
    if (changed) throw Error('Lamp upload changed ' + changed + ' channels');
    result.push({ region, changed, bytes: 4 * (region[2]-region[0]) * (region[3]-region[1]), full: full.length });
  }
  if (result[2].region[2] - result[2].region[0] <= 288) throw Error('Missing multi-block upload');
  return result;
} finally {
  R.copyTextureToTexture = copy;
  S.userData.lampPts = old;
}
