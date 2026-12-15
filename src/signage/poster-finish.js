// A 6×3 pasted in twelve sheets, lit by the two existing heads above the frame.
// The one-column atlas already passes through the horizontal poster coordinate.
// Keep ad copy, night switch and lazily allocated texture in posterMaterial.
export function finishPoster(material) {
  const setup = material.onBeforeCompile;
  material.onBeforeCompile = function (sh, renderer) {
    setup.call(this, sh, renderer);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
if (vPart == -1.) {
  vColor.rgb *= mix(vec3(.48,.41,.34), vec3(1.), smoothstep(0.,1.5,position.y));
  vColor.rgb *= 1. + .18 * normal.y;
}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
if (vPart >= 0.) {
  vec2 panel = vec2((vMapUv.x - .002) / .996, vPart);
  vec2 edge = min(panel, 1.-panel) * vec2(2.,1.);
  float shade = smoothstep(0.,.048,min(edge.x,edge.y));
  float exposure = 1. - smoothstep(.78,1.,panel.y);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.57,.50,.39),.012 * exposure) * mix(.72,1.,shade);
  // Fade seams before a sheet is too small to resolve the glued overlap.
  vec2 sheets = panel * vec2(6.,2.);
  vec2 px = fwidth(sheets);
  float detail = 1. - smoothstep(.011,.033,max(px.x,px.y));
  if (detail > 0.) {
    vec2 join = fract(sheets);
    vec2 overlap = smoothstep(vec2(0.),vec2(.026),join) - smoothstep(vec2(.97),vec2(1.),join);
    diffuseColor.rgb *= 1. - detail * (.19 * (1.-min(overlap.x,overlap.y)) - .08 * smoothstep(.98,1.,join.x));
  }
}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
if (vPart >= 0. && uWin > 0.) {
  float depth = 1. - vPart;
  float dx = abs(vMapUv.x-.5) - .266;
  float pool = 1. - smoothstep(.0,.16+.35*depth,abs(dx));
  totalEmissiveRadiance *= .66 + pool * (1.06-.51*depth);
  totalEmissiveRadiance *= vec3(1.,.955,.88);
}`);
  };
  material.customProgramCacheKey = () => 'billboard-poster-v2';
  return material;
}
