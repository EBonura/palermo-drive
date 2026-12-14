// Three r187 scans every resident geometry for each disposed InstancedMesh.
// A block can retire hundreds at once. Index on first binding, keeping every
// geometry used by a mesh (including earlier LODs). Geometry/program disposal
// may already have removed the entry by the time the object goes away.
export function indexInstanceBindings(source) {
  const init = 'const bindingStates = {};';
  const add = 'objectMap[ objectId ] = programMap;';
  const release = /function releaseStatesOfObject\( object \) \{\s+for \( const geometryId in bindingStates \) \{\s+const objectMap = bindingStates\[ geometryId \];/;
  if (source.split(init).length !== 2 || source.split(add).length !== 2 || !release.test(source)) {
    console.warn('Unknown Three binding layout, retaining upstream disposal');
    return source;
  }
  return source.replace(init, init + ' const instanceBindings = new WeakMap();')
    .replace(add, add + `
      if (object.isInstancedMesh === true) {
        let ids = instanceBindings.get(object);
        if (!ids) instanceBindings.set(object, ids = new Set());
        ids.add(geometry.id);
      }`)
    .replace(release, `function releaseStatesOfObject(object) {
      const ids = object.isInstancedMesh === true ? instanceBindings.get(object) : Object.keys(bindingStates);
      if (!ids) return;
      instanceBindings.delete(object);
      for (const geometryId of ids) {
        const objectMap = bindingStates[geometryId];
        if (!objectMap) continue;`);
}
