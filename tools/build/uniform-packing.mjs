// Three r187 tests whether the first item is numeric with <= and >.
// For each light probe or shadow matrix that coerces an object twice
// (valueOf and toString). Recognise the objects the packer actually uses.
export function packUniforms(source) {
  const test = 'if ( firstElem <= 0 || firstElem > 0 ) return array;';
  if (source.split(test).length !== 2) {
    console.warn('Unknown Three uniform layout, retaining upstream packing');
    return source;
  }
  return source.replace(test, 'if (typeof firstElem?.toArray !== "function") return array;');
}
