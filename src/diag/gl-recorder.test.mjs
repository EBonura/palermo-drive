import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

test('late disposal after WebGL recovery cannot subtract the old world twice', () => {
  class Context {
    canvas = new EventTarget();
    getExtension() {}
    createTexture() { return {}; }
    createBuffer() { return {}; }
    createRenderbuffer() { return {}; }
    bindTexture() {}
    bindBuffer() {}
    bindRenderbuffer() {}
    texImage2D() {}
    bufferData() {}
    renderbufferStorage() {}
    deleteTexture() {}
    deleteBuffer() {}
    deleteRenderbuffer() {}
  }
  const window = {};
  runInNewContext(readFileSync(new URL('./gl-recorder.js', import.meta.url), 'utf8'), {
    WebGL2RenderingContext: Context, window, navigator: {}, document: {}, performance,
    location: { search: '?glrec' }, URLSearchParams, setInterval() {},
  });
  const gl = new Context();
  gl.getExtension('WEBGL_lose_context');
  function load() {
    const t = gl.createTexture(), b = gl.createBuffer(), r = gl.createRenderbuffer();
    gl.bindTexture(3553, t);
    gl.texImage2D(3553, 0, 6408, 512, 512, 0, 6408, 5121, null);
    gl.bindBuffer(34962, b);
    gl.bufferData(34962, 2 ** 20);
    gl.bindRenderbuffer(36161, r);
    gl.renderbufferStorage(36161, 32856, 512, 512);
    return () => { gl.deleteTexture(t); gl.deleteBuffer(b); gl.deleteRenderbuffer(r); };
  }
  const old = load();
  gl.canvas.dispatchEvent(new Event('webglcontextlost'));
  gl.canvas.dispatchEvent(new Event('webglcontextrestored'));
  const current = load();
  old();
  function expectEach(value) {
    const summary = window.__glrec.summary();
    for (const key of ['texMB', 'bufMB', 'rbMB', 'texN', 'bufN', 'rbN']) assert.equal(summary[key], value, key);
  }
  expectEach(1);
  current();
  current();
  expectEach(0);
});
