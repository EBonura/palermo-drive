// Three r187 recreates these three managers on restore, but their old
// dispose listeners survive on cached objects. A later tile unload then
// tries to delete GL objects from the previous context. Drop only the old
// managers' subscriptions. The browser already destroyed their GL handles.
// Keep game-owned dispose listeners and cached geometry/materials intact.
export function detachLostContext(source) {
  function replace(find, value) {
    if (source.split(find).length !== 2) throw new Error('Review Three context recovery hook: ' + find);
    source = source.replace(find, value);
  }

  // Geometries and textures already have an iterable registry of weak
  // references. Walk it only on context loss, never in a render pass.
  const geometry = 'getWireframeAttribute: getWireframeAttribute,';
  replace(geometry, geometry + `
    abandon() {
      for (const id in geometries) {
        geometries[id].deref()?.removeEventListener('dispose', onGeometryDispose);
      }
    },`);

  const textures = 'this.useMultisampledRTT = useMultisampledRTT;';
  replace(textures, textures + `
    this.abandon = function () {
      for (const ref of _tracked) {
        const object = ref.deref();
        if (!object) continue;
        if (object.isRenderTarget) {
          properties.get(object).__depthDisposeCallback?.();
          object.removeEventListener('dispose', onRenderTargetDispose);
        } else {
          object.removeEventListener('dispose', onTextureDispose);
        }
      }
    };`);

  // Instanced meshes have separate per-instance buffers. Keep weak
  // references only between the initial upload and normal disposal.
  const objects = 'function WebGLObjects( gl, geometries, attributes, bindingStates, info ) {';
  replace(objects, objects + `
    const instances = new Map();
    const registry = new FinalizationRegistry(id => instances.delete(id));`);
  const attach = "object.addEventListener( 'dispose', onInstancedMeshDispose );";
  replace(attach, attach + `
    instances.set(object.id, new WeakRef(object));
    registry.register(object, object.id, object);`);
  const remove = "instancedMesh.removeEventListener( 'dispose', onInstancedMeshDispose );";
  replace(remove, remove + `
    instances.delete(instancedMesh.id);
    registry.unregister(instancedMesh);`);
  const api = source.match(/function onInstancedMeshDispose\( event \) \{[\s\S]*?\n\treturn \{/)?.[0];
  if (!api) throw new Error('Review Three instance disposal hook');
  replace(api, api + `
    abandon() {
      for (const ref of instances.values()) {
        ref.deref()?.removeEventListener('dispose', onInstancedMeshDispose);
      }
    },`);
  const lost = '_isContextLost = true;';
  replace(lost, lost + `
    geometries?.abandon();
    objects?.abandon();
    textures?.abandon();`);
  return source;
}
