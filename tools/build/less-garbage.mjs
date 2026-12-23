// Three r187 makes a lot of short-lived memory while the city loads; the same results without it.

// Every program's text went through sixteen replaces, and each that finds something makes another copy of some 100 KB: 280 programs, over 100 MB. One pass does it.
export function oneShaderPass(source) {
  const lights = /function replaceLightNums\( string, parameters \) \{[\s\S]*?return string([\s\S]*?);\s*\}/, planes = /function replaceClippingPlaneNums\( string, parameters \) \{[\s\S]*?return string([\s\S]*?);\s*\}/;
  const list = m => [...(m?.[1] || '').matchAll(/\.replace\( \/(\w+)\/g, (.+) \)\s*(?=\.replace|$)/g)].map(x => [x[1], x[2]]);
  const A = list(source.match(lights)), B = list(source.match(planes));
  if (A.length !== 14 || B.length !== 2 || source.split('replaceClippingPlaneNums(').length !== 4) { console.warn('Unknown Three shader constants, retaining upstream passes'); return source; }
  const names = [...A, ...B].map(x => x[0]).sort((a, b) => b.length - a.length);   // the longest first: NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS begins with another one
  return source.replace(lights, `const shaderNums = /${names.join('|')}/g;
function replaceLightNums( string, parameters ) {
  const numSpotLightCoords = parameters.numSpotLightShadows + parameters.numSpotLightMaps - parameters.numSpotLightShadowsWithMaps;
  const nums = { ${[...A, ...B].map(([k, v]) => `${k}: ${v}`).join(', ')} };
  return string.replace( shaderNums, k => nums[ k ] );
}`).replace(planes, 'function replaceClippingPlaneNums( string ) { return string; }   // done above');
}

// The box and the sphere around a geometry read every vertex through getX, getY and getZ, and each answer is a number on the heap. Straight from the array, in the same order.
export function boundsFromArrays(source) {
  const box = /(setFromBufferAttribute\( attribute \) \{\s+this\.makeEmpty\(\);\s+)(for \( let i = 0, il = attribute\.count; i < il; i \+\+ \) \{\s+this\.expandByPoint\( _vector\$\w+\.fromBufferAttribute\( attribute, i \) \);\s+\})/;
  const sphere = /for \( let i = 0, il = position\.count; i < il; i \+\+ \) \{\s+(_vector\$\w+)\.fromBufferAttribute\( position, i \);\s+maxRadiusSq = Math\.max\( maxRadiusSq, center\.distanceToSquared\( \1 \) \);\s+\}/;
  if (!box.test(source) || !sphere.test(source) || !/class BufferAttribute extends EventDispatcher \{/.test(source)) { console.warn('Unknown Three bounds, retaining upstream reads'); return source; }
  return source.replace(box, `$1if ( plainVectors( attribute ) ) {
      const a = attribute.array, s = attribute.itemSize, lo = this.min, hi = this.max;
      let x0 = lo.x, y0 = lo.y, z0 = lo.z, x1 = hi.x, y1 = hi.y, z1 = hi.z;
      for ( let i = 0, o = 0, il = attribute.count; i < il; i ++, o += s ) {
        const x = a[ o ], y = a[ o + 1 ], z = a[ o + 2 ];
        x0 = Math.min( x0, x ); y0 = Math.min( y0, y ); z0 = Math.min( z0, z );
        x1 = Math.max( x1, x ); y1 = Math.max( y1, y ); z1 = Math.max( z1, z );
      }
      lo.x = x0; lo.y = y0; lo.z = z0; hi.x = x1; hi.y = y1; hi.z = z1;
    } else $2`).replace(sphere, `if ( plainVectors( position ) ) {
      const a = position.array, s = position.itemSize, cx = center.x, cy = center.y, cz = center.z;
      for ( let i = 0, o = 0, il = position.count; i < il; i ++, o += s ) {
        const dx = cx - a[ o ], dy = cy - a[ o + 1 ], dz = cz - a[ o + 2 ];
        maxRadiusSq = Math.max( maxRadiusSq, dx * dx + dy * dy + dz * dz );
      }
    } else $&`).replace('class BufferAttribute extends EventDispatcher {', `function plainVectors( a ) { return a.itemSize >= 3 && a.normalized === false && a.getX === BufferAttribute.prototype.getX && a.getZ === BufferAttribute.prototype.getZ; }
class BufferAttribute extends EventDispatcher {`);
}
