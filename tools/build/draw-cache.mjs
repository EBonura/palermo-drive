// r187 refreshes the entire structured light list on every program switch.
// The same program can serve many separated materials within a single view.
// Give each light setup its own generation, including nested/mirror views.
// Never skip texture unit allocation or any material-specific uniform.
export function cacheViewLights(source) {
  const state = 'let currentRenderState = null;';
  const setup = /currentRenderState\.setupLights(?:View)?\(.*?\);/g;
  const mark = 'markUniformsLightsNeedsUpdate( m_uniforms, refreshLights );';
  const matrix = 'if ( a.length !== b.length ) return false;';
  if (source.split(state).length !== 2 || source.match(setup)?.length !== 4 ||
      source.split(mark).length !== 2 || source.split(matrix).length !== 2) {
    console.warn('Unknown Three view layout, retaining original uniform updates');
    return source;
  }
  // The cache belongs to the linked GL program. A shader material can own
  // its light values, so leave it alone and invalidate that program's reuse.
  // The common case on the streets is a long run of world-space geometry.
  // Compare all entries exactly, without reinterpreting doubles as floats.
  const equal = n => Array.from({length:n}, (_,i)=>`a[${i}] === b[${i}]`).join(' && ');
  return source.replace(matrix, matrix + `
    if (a.length === 16) return ${equal(16)};
    if (a.length === 9) return ${equal(9)};`)
    .replace(state, state + ' let lightView = 0;')
    .replace(setup, '$& ++lightView;')
    .replace(mark, `const sharedLights = !material.isShaderMaterial && !material.isNodeMaterial;
      markUniformsLightsNeedsUpdate( m_uniforms, refreshLights &&
        (!sharedLights || p_uniforms.pdLightView !== lightView) );
      if (refreshLights) p_uniforms.pdLightView = sharedLights ? lightView : -1;`);
}

// The WebGLAttributes WeakMap remains authoritative. For a previously
// uploaded, unchanged attribute, avoid looking up its GL buffer again.
// No renderer or GPU resource is retained by the attribute. Disposal,
// version changes and context restoration all force the original path.
export function cacheAttributeVersions(source) {
  const entry = 'function WebGLAttributes( gl ) {';
  const init = 'const buffers = new WeakMap();';
  const drop = 'buffers.delete( attribute );';
  const check = 'if ( attribute.isGLBufferAttribute ) {';
  const end = /data\.version = attribute\.version;\s+\}\s+\}\s+return \{\s+get: get,/;
  if ([entry,init,drop,check].some(s=>source.split(s).length!==2) || !end.test(source)) {
    console.warn('Unknown Three attribute layout, retaining original updates');
    return source;
  }
  return source.replace(entry,
      'const pdOwner = Symbol(), pdVersion = Symbol(); function WebGLAttributes( gl ) {')
    .replace(init, init + ' let owner = {};')
    .replace(drop, drop + ' owner = {};')
    .replace(check, `if (attribute[pdOwner] === owner && attribute[pdVersion] === attribute.version) return;
      ${check}`)
    .replace(end, `data.version = attribute.version;
        }
        if (Object.isExtensible(attribute)) {
          attribute[pdOwner] = owner;
          attribute[pdVersion] = data === undefined ? buffers.get(attribute).version : data.version;
        }
      }
      return { get: get,`);
}

// Static tiles already store world coordinates. For identity transforms the
// model-view and normal matrices are identical across draws. Compare the
// actual camera matrix (mirrors, shadow passes, camera changes) and keep
// independent copies on each object for callbacks and later consumers.
export function staticWorldMatrices(source) {
  const fn = 'function renderObject( object, scene, camera, geometry, material, group ) {';
  const pair = /object\.modelViewMatrix\.multiplyMatrices\( camera\.matrixWorldInverse, object\.matrixWorld \);\s+object\.normalMatrix\.getNormalMatrix\( object\.modelViewMatrix \);/;
  if (!source.includes(fn) || !pair.test(source)) {
    console.warn('Unknown Three matrix layout, retaining original transforms');
    return source;
  }
  return source.replace(fn, `const pdIdentity = new Matrix4(), pdEye = new Matrix4(), pdNormal = new Matrix3();
    ${fn}`).replace(pair, `if (!object.matrixAutoUpdate && object.matrixWorld.equals(pdIdentity)) {
      if (!pdEye.equals(camera.matrixWorldInverse)) {
        pdEye.copy(camera.matrixWorldInverse);
        pdNormal.getNormalMatrix(pdEye);
      }
      object.modelViewMatrix.copy(pdEye);
      object.normalMatrix.copy(pdNormal);
    } else {
      $&
    }`);
}
