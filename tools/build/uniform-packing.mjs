// Three r187 tests whether the first item is numeric with <= and >.
// For each light probe or shadow matrix that coerces an object twice
// (valueOf and toString). Recognise the objects the packer actually uses.
export function packUniforms(source) {
  const test = 'if ( firstElem <= 0 || firstElem > 0 ) return array;';
  if (source.split(test).length !== 2) {
    console.warn('Unknown Three uniform layout, retaining upstream packing');
    return source;
  }
  source = source.replace(test, 'if (typeof firstElem?.toArray !== "function") return array;');

  // Three r187 allocates texture units in upload order, after reserving
  // shadow samplers. Put the shared sky and BRDF lookup ahead of each
  // material's maps. Compute this once when Three builds the active list.
  const append = 'if ( u.id in values ) r.push( u );';
  if (source.split(append).length !== 2) {
    console.warn('Unknown Three sampler layout, retaining upstream order');
    return source;
  }
  return source.replace(append, `if ( u.id in values ) {
      if ( u.id === 'envMap' ) r.unshift( u );
      else if ( u.id === 'dfgLUT' ) r.splice( r[0]?.id === 'envMap' ? 1 : 0, 0, u );
      else r.push( u );
    }`);
}

// Three builds a per-material list when a program gets linked or switches
// variants. Keep parallel references to its uniform wrappers, never their
// values. Clipping is rewired before the list is rebuilt. Custom materials
// and compile hooks can replace wrappers directly and retain normal lookup.
export function bindBuiltinUniforms(source) {
  const compiled = 'materialProperties.uniforms = parameters.uniforms;';
  const list = 'materialProperties.uniformsList = WebGLUniforms.seqWithValue( progUniforms.seq, materialProperties.uniforms );';
  const upload = 'static upload( gl, seq, values, textures ) {';
  const lookup = 'v = values[ u.id ];';
  if ([compiled,list,upload,lookup].some(item => source.split(item).length !== 2) ||
      !source.includes('MeshDepthMaterial,')) {
    console.warn('Unknown Three upload layout, retaining normal lookup');
    return source;
  }
  return source.replace(compiled, compiled + `
    materialProperties.pdBind = !material.isShaderMaterial && !material.isNodeMaterial &&
      !_nodesHandler && material.onBeforeCompile === MeshDepthMaterial.prototype.onBeforeCompile;`)
    .replace(list, list + `
      if (materialProperties.pdBind) {
        const seq = materialProperties.uniformsList;
        seq.pdRefs = seq.map(u => materialProperties.uniforms[u.id]);
      }`)
    .replace(upload, upload + ' const refs = seq.pdRefs;')
    .replace(lookup, 'v = refs ? refs[i] : values[ u.id ];');
}
