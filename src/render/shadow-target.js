import * as THREE from 'three';

// PCF reads only depth. The five cached maps otherwise each get an unused
// 1024² R8 attachment. Keep Three in charge of the depth texture (including
// its compare mode and disposal) and give it a depth-only WebGL2 framebuffer.
export function shadowTarget(renderer, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    format: THREE.RedFormat, type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    generateMipmaps: false, depthBuffer: true,
  });
  const depth = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
  depth.compareFunction = THREE.LessEqualCompare;
  depth.minFilter = depth.magFilter = THREE.LinearFilter;
  rt.depthTexture = depth;

  const gl = renderer.getContext(), properties = renderer.properties;
  const fb = gl.createFramebuffer();
  depth.needsUpdate = true;
  renderer.initTexture(depth);
  renderer.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, properties.get(depth).__webglTexture, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  renderer.setRenderTargetFramebuffer(rt, fb);
  renderer.setRenderTarget(renderer.getRenderTarget(), renderer.getActiveCubeFace(), renderer.getActiveMipmapLevel());

  rt.addEventListener('dispose', function release() {
    rt.removeEventListener('dispose', release);
    // A restored renderer has a new registry. The old GL handles died with
    // the context, and deleting them again on the new context is invalid.
    if (renderer.properties !== properties) return;
    gl.deleteFramebuffer(fb);
    properties.remove(rt);
    depth.dispose();
  });
  return rt;
}
