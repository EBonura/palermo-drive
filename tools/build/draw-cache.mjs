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
    // A tile unload must not invalidate every other buffer on the GPU.
    // If a previously tagged attribute was frozen, fall back to retiring
    // the generation instead. Other renderers have independent tags.
    .replace(drop, drop + `
      if (attribute[pdOwner] === owner) {
        if (Object.isFrozen(attribute)) owner = {};
        else attribute[pdOwner] = null;
      }`)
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
  const draw = '_this.renderBufferDirect( camera, scene, geometry, material, object, group );';
  if (!source.includes(fn) || !pair.test(source) || source.split(draw).length !== 4) {
    console.warn('Unknown Three matrix layout, retaining original transforms');
    return source;
  }
  // Pass a renderer-local stamp only through these direct calls. Raw,
  // nested custom and shadow draws that lack a stamp use normal uniforms.
  return source.replaceAll(draw, '_this.renderBufferDirect( camera, scene, geometry, material, object, group, pdStamp );')
    .replace(fn, `const pdIdentity = new Matrix4(), pdEye = new Matrix4(), pdNormal = new Matrix3();
    let pdView = 1;
    ${fn}
    let pdStamp = 0;`).replace(pair, `if (!object.matrixAutoUpdate && object.matrixWorld.equals(pdIdentity)) {
      if (!pdEye.equals(camera.matrixWorldInverse)) {
        pdEye.copy(camera.matrixWorldInverse);
        pdNormal.getNormalMatrix(pdEye);
        ++pdView;
      }
      pdStamp = pdView;
      object.modelViewMatrix.copy(pdEye);
      object.normalMatrix.copy(pdNormal);
    } else {
      $&
    }`);
}

// The sort only consumes clip-space Z. Keep Three's full world transform
// (including W) but avoid calculating unused projected X, Y and W.
export function projectDepth(source) {
  const project = /_vector4\s+\.applyMatrix4\( object.matrixWorld \)\s+\.applyMatrix4\( _projScreenMatrix \);/g;
  const update = 'const buffergeometry = geometries.get( object, geometry );';
  if (source.match(project)?.length !== 1 || source.split(update).length !== 2) {
    console.warn('Unknown Three projection layout, retaining normal projection');
    return source;
  }
  return source.replace(project, `_vector4.applyMatrix4( object.matrixWorld );
    const pdZ = _projScreenMatrix.elements;
    _vector4.z = pdZ[2]*_vector4.x + pdZ[6]*_vector4.y + pdZ[10]*_vector4.z + pdZ[14]*_vector4.w;`)
    // A released tile has no more vertex data to upload. The mutable
    // index still goes through WebGLBindingStates, as before.
    .replace(update, update + `
      if (object._pdReleased === geometry && !object.isInstancedMesh && !object.isSkinnedMesh) return buffergeometry;`);
}

// Most city geometry already contains world coordinates. A frozen mesh can
// still be moved by its parent, so check the live matrix on every query.
export function worldSpaceCulling(source) {
  const equalLoop = /for \( let i = 0; i < 16; i \+\+ \) \{\s+if \( te\[ i \] !== me\[ i \] \) return false;\s+\}\s+return true;/g;
  const sphere = /_sphere\$\d+\.copy\( (geometry|object)\.boundingSphere \)\.applyMatrix4\( object\.matrixWorld \);/g;
  if (source.match(equalLoop)?.length !== 1 || source.match(sphere)?.length !== 2) {
    console.warn('Unknown Three core layout, retaining standard frustum tests');
    return source;
  }
  // Translation normally rules out a match first, followed by rotation.
  const order = [12,13,14,0,5,10,1,2,4,6,8,9,3,7,11,15];
  const same = order.map(i => 'te['+i+'] === me['+i+']').join(' && ');
  const identity = order.map(i => 'm['+i+'] === '+(i % 5 ? 0 : 1)).join(' && ');
  return source.replace(equalLoop, 'return '+same+';')
    .replace(sphere, (original, owner) => `
      const m = object.matrixWorld.elements;
      if (!object.matrixAutoUpdate && ${identity}) return this.intersectsSphere(${owner}.boundingSphere);
      ${original}`);
}

// r187 marks the geometry and both instanced streams on every render.
// Keep the frame number in a stable record. Each subsequent visit only
// reads the weak map, avoiding writes for hundreds of objects per view.
// The map still belongs to one renderer and dispose still discards it.
export function cacheFrameMarks(source) {
  const start = source.indexOf('function WebGLObjects( ');
  const end = source.indexOf('\n}', start);
  if (start < 0 || end < 0) return source;
  let objects = source.slice(start, end);
  for (const name of ['buffergeometry', 'object']) {
    const test = 'if ( updateMap.get( '+name+' ) !== frame ) {';
    const set = 'updateMap.set( '+name+', frame );';
    if (objects.split(test).length !== 2 || objects.split(set).length !== 2) return source;
    const mark = name+'Frame';
    objects = objects.replace(test, `const ${mark} = updateMap.get( ${name} );
      if ( ${mark} === undefined || ${mark}.last !== frame ) {`)
      .replace(set, `if ( ${mark} === undefined ) updateMap.set( ${name}, { last: frame } );
      else ${mark}.last = frame;`);
  }
  return source.slice(0,start)+objects+source.slice(end);
}

// One program for a material no light falls on, whatever scene it stands in. Three.js puts the number of lights and shadow maps in the key of every program, so a flat colour (MeshBasicMaterial, points,
// lines, sprites, a ShaderMaterial without lights) was linked again for the Garage's lamps, for the cockpit and behind every change of the street's own. Such a shader reads none of them: they only made the
// vertex shader work out a world position nobody uses. docs/PERF.md, "One program for what no light falls on".
export function unlitPrograms(source) {
  const at = 'parameters.vertexUv1s = _activeChannels.has( 1 );';
  if (source.split(at).length !== 2) throw new Error('three.js changed: unlitPrograms (tools/build/draw-cache.mjs) finds no place for itself');
  return source.replace(at, `if ( ! ( material.isMeshLambertMaterial || material.isMeshToonMaterial || material.isMeshPhongMaterial || material.isMeshStandardMaterial || material.isShadowMaterial || ( material.isShaderMaterial && material.lights === true ) ) ) {
			for ( const k of [ 'numSunLights', 'numDirLights', 'numPointLights', 'numSpotLights', 'numSpotLightMaps', 'numRectAreaLights', 'numHemiLights', 'numSunLightShadows', 'numDirLightShadows', 'numPointLightShadows', 'numSpotLightShadows', 'numSpotLightShadowsWithMaps', 'numLightProbes', 'numLightProbeGrids' ] ) parameters[ k ] = 0;
			parameters.shadowMapEnabled = false;
		}
		${at}`);
}
