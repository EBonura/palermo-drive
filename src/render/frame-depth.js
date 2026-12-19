// The next game frame clears depth. Let tile GPUs skip writing this attachment
// back to memory after the final display pass. Colour may still be captured.
// Use Three's cached target state, never a synchronous GL binding query.
export function transientDepth(renderer, enabled) {
  if (!enabled) return null;
  const gl = renderer.getContext();
  if (typeof gl.invalidateFramebuffer !== 'function') return null;
  const attachments = [gl.DEPTH]; // default framebuffer, never DEPTH_ATTACHMENT
  return function discardDepth() {
    if (renderer.autoClear && renderer.autoClearDepth && renderer.getRenderTarget() === null &&
        !renderer.xr?.isPresenting) {
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, attachments);
    }
  };
}
