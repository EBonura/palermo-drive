import assert from 'node:assert/strict';
import { transientDepth } from '../../src/render/frame-depth.js';

const calls = [];
const gl = {
  FRAMEBUFFER: 0x8d40, DEPTH: 0x1801,
  invalidateFramebuffer(target, attachments) { calls.push([target, attachments]); },
};
let target = null;
const renderer = {
  getContext: () => gl, getRenderTarget: () => target,
  autoClear: true, autoClearDepth: true, xr: {isPresenting: false},
};
assert.equal(transientDepth({}, false), null);
assert.equal(transientDepth({getContext: () => ({})}, true), null);
const discard = transientDepth(renderer, true);
discard();
target = {};
discard();
target = null;
renderer.xr.isPresenting = true;
discard();
renderer.xr.isPresenting = false;
for (const key of ['autoClear','autoClearDepth']) {
  renderer[key] = false;
  discard();
  renderer[key] = true;
}
discard();
assert.deepEqual(calls, [[gl.FRAMEBUFFER,[gl.DEPTH]], [gl.FRAMEBUFFER,[gl.DEPTH]]]);
assert.equal(calls[0][1], calls[1][1]);
